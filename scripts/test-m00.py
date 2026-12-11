"""Replay the M00 Git candidate and test it in a disposable Supabase Postgres."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import secrets
import subprocess
import sys
import time

REF = "d9d6f3dcb0835f7fef09fff87fea5fc820f2da16"
IMAGE = "public.ecr.aws/supabase/postgres:17.12.0.002"
DB = "rwflow_audit"
ROOT = Path(__file__).resolve().parents[1]
NAME = "rwc2-m00-" + secrets.token_hex(6)


def run(*args, data=None, check=True):
    return subprocess.run(
        args, input=data, capture_output=True, cwd=ROOT, check=check
    )


def sql(*args, user="postgres", data=None, check=True):
    return run(
        "docker", "exec", "-i", "-e", "PGOPTIONS=-c rwflow.isolated_test=yes",
        NAME, "psql", "-X", "-v", "ON_ERROR_STOP=1", "-U", user, "-d", DB,
        *args, data=data, check=check,
    )


def concurrency():
    actor = "c048d048-0ee7-4e50-a53d-b2557dd850bf"
    service = "b048d048-0ee7-4e50-a53d-b2557dd850bf"
    sql("-c", f"""
        insert into auth.users(id,raw_app_meta_data) values('{actor}','{{"app_role":"admin"}}');
        insert into public.services(id,name,price_cents,duration_minutes,buffer_minutes,deposit_type,deposit_value,is_active)
        values('{service}','Concurrent test',2500,30,10,'fixed',500,true);
        insert into public.day_overrides(override_date,is_closed,opens_at,closes_at)
        select d::date,false,'09:00','17:00' from generate_series(timestamp '2040-04-03',timestamp '2040-04-06',interval '1 day') d;
    """)

    def book(day, minute):
        result = sql("-Atc", f"""
            select public.wp3_admin_manual_booking(
                '{actor}','{service}',timestamp '2040-04-{day:02d} {minute}:00'
                at time zone 'Europe/Amsterdam','Concurrent fixture',null,null)->>'status'
        """)
        return int(result.stdout)

    held = 0
    for day, size in enumerate((2, 10, 25, 50), 3):
        slots = ["10:00", "10:00", "10:15", "10:35"]
        with ThreadPoolExecutor(max_workers=size) as pool:
            results = list(pool.map(lambda i: book(day, slots[i % len(slots)]), range(size)))
        assert all(status in (201, 409) for status in results) and results.count(201) == 1, results
        assert book(day, "11:30") == 201
        held += 2
        print(f"CONCURRENCY_REQUESTS={size} confirmed_overlap_group=1 nonconflicting=1", flush=True)

    result = sql("-Atc", f"""
        select count(*) from public.bookings b join public.bookings other
          on b.id < other.id and other.service_id=b.service_id and other.status='confirmed'
          and b.starts_at < other.ends_at + interval '10 minutes'
          and b.ends_at + interval '10 minutes' > other.starts_at
          where b.service_id='{service}' and b.status='confirmed'
    """)
    assert result.stdout.strip() == b"0", result.stdout
    assert int(sql("-Atc", f"select count(*) from public.bookings where service_id='{service}' and status='confirmed'").stdout) == held
    print("DUPLICATE_CONFIRMED_BOOKINGS=0", flush=True)

    tactical = sql("-Atc", "select to_regprocedure('public.rwcutzz_planning_bounds(jsonb)') is not null")
    if tactical.stdout.strip() != b"t":
        return

    token = "b" * 64
    day = "((now() at time zone 'Europe/Amsterdam')::date + 8)"
    preview_ids = [
        sql("-Atc", f"""
            select public.rwcutzz_preview_tactical_planning('{actor}',
                jsonb_build_object('action','set_override','date',{day},'intervals','[]'::jsonb,
                    'note','Concurrent candidate {index}'),'{token}')->>'preview_id'
        """).stdout.decode().strip()
        for index in range(2)
    ]
    assert len(set(preview_ids)) == 2 and all(preview_ids), preview_ids

    def apply_plan(index):
        return sql("-Atc", f"""
            select public.rwcutzz_apply_tactical_planning('{actor}','{preview_ids[index]}','{token}',
                'concurrent-planning-fixture-{index}')->>'code'
        """).stdout.decode().strip()

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = sorted(pool.map(apply_plan, range(2)))
    assert results == ["APPLIED", "STALE_PREVIEW"], results
    print("CONCURRENT_PLANNING_CONFIRMATIONS_APPLIED=1 STALE=1", flush=True)


def main(output, booking_start_patch, current=False, image=IMAGE, run_concurrency=False):
    run(
        "docker", "run", "--pull=never", "-d", "--network", "none", "--name", NAME,
        "-e", "POSTGRES_PASSWORD=" + secrets.token_hex(24), "-e", "POSTGRES_DB=" + DB,
        image, "-c", "shared_preload_libraries=pg_cron,pg_net",
        "-c", "cron.launch_active_jobs=off", "-c", "cron.database_name=" + DB,
    )
    try:
        # Wait for the final postmaster over the container's loopback interface.
        for _ in range(60):
            ready = run(
                "docker", "exec", NAME, "pg_isready", "-h", "127.0.0.1",
                "-U", "postgres", "-d", DB, check=False,
            )
            if ready.returncode == 0:
                break
            time.sleep(1)
        guard = sql(
            "-Atc", "select current_database(), current_setting('cron.launch_active_jobs'), "
            "to_regclass('auth.users'), to_regclass('public.bookings')"
        )
        network = run("docker", "inspect", "--format", "{{.HostConfig.NetworkMode}}", NAME)
        if guard.stdout.strip() != b"rwflow_audit|off|auth.users|" or network.stdout.strip() != b"none":
            raise RuntimeError("Expected an empty, isolated Supabase database with cron disabled")
        sql("-f", "-", user="supabase_admin", data=b"""
            create or replace function auth.jwt() returns jsonb language sql stable as $$
              select nullif(current_setting('request.jwt.claims', true), '')::jsonb
            $$;
            alter table auth.users add column if not exists email_confirmed_at timestamptz;
            create extension if not exists pg_cron;
            create extension if not exists pg_net with schema extensions;
            create extension if not exists pgtap with schema extensions;
            alter database rwflow_audit owner to postgres;
            grant usage on schema cron, net to postgres;
            grant execute on all functions in schema cron, net to postgres;
        """)
        migrations = []
        if current:
            paths = [p.relative_to(ROOT).as_posix() for p in sorted((ROOT / "supabase/migrations").glob("*.sql"))]
        else:
            paths = run("git", "ls-tree", "-r", "--name-only", REF, "supabase/migrations").stdout.decode().splitlines()
        for path in paths:
            data = (ROOT / path).read_bytes() if current else run("git", "show", f"{REF}:{path}").stdout
            sql("--single-transaction", "-f", "-", data=data)
            migrations.append({"path": path, "sha256": hashlib.sha256(data).hexdigest()})
        print(f"{len(migrations)} migrations applied", flush=True)

        patch = None
        if booking_start_patch:
            path = ROOT / "supabase/migrations/20261209000000_reject_nonfuture_online_starts.sql"
            data = path.read_bytes()
            sql("--single-transaction", "-f", "-", data=data)
            patch = {"path": path.relative_to(ROOT).as_posix(), "sha256": hashlib.sha256(data).hexdigest()}

        suites = []
        test_dir = ROOT / "supabase/tests/database"
        paths = sorted(test_dir.glob("*_acceptance.sql"))
        if booking_start_patch or current:
            paths.append(test_dir / "booking_start_regression.sql")
        for path in paths:
            result = sql("-Atf", "-", data=path.read_bytes(), check=False)
            lines = result.stdout.decode("utf-8", "replace").splitlines()
            failed = [line for line in lines if re.match(r"^(not ok\b|# Looks like)", line)]
            errors = [
                line for line in result.stderr.decode("utf-8", "replace").splitlines()
                if "ERROR:" in line
            ]
            if result.returncode and not errors:
                errors.append(f"psql exit {result.returncode}")
            row = {
                "file": path.relative_to(ROOT).as_posix(), "passed": not (failed or errors),
                "failed_assertions": failed, "errors": errors,
                "assertions_passed": sum(line.startswith("ok ") for line in lines),
            }
            suites.append(row)
            print(json.dumps(row), flush=True)
        if run_concurrency:
            concurrency()
        output.write_text(json.dumps({
            "candidate": "working-tree" if current else REF, "image": image, "migrations": migrations, "patch": patch, "suites": suites,
        }, indent=2) + "\n", encoding="utf-8")
        return 0 if all(row["passed"] for row in suites) else 1
    finally:
        run("docker", "rm", "-f", "-v", NAME)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--booking-start-patch", action="store_true")
    parser.add_argument("--current", action="store_true")
    parser.add_argument("--image", default=IMAGE)
    parser.add_argument("--concurrency", action="store_true")
    args = parser.parse_args()
    if args.current and args.booking_start_patch:
        parser.error("--current already includes the booking start migration")
    try:
        sys.exit(main(args.output, args.booking_start_patch, args.current, args.image, args.concurrency))
    except subprocess.CalledProcessError as error:
        print(error.stderr.decode("utf-8", "replace"), file=sys.stderr)
        sys.exit(error.returncode)
