"""Replay the M00 Git candidate and test it in a disposable Supabase Postgres."""
import argparse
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


def main(output, booking_start_patch):
    run(
        "docker", "run", "--pull=never", "-d", "--network", "none", "--name", NAME,
        "-e", "POSTGRES_PASSWORD=" + secrets.token_hex(24), "-e", "POSTGRES_DB=" + DB,
        IMAGE, "-c", "shared_preload_libraries=pg_cron,pg_net",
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
        paths = run("git", "ls-tree", "-r", "--name-only", REF, "supabase/migrations")
        for path in paths.stdout.decode().splitlines():
            data = run("git", "show", f"{REF}:{path}").stdout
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
        if booking_start_patch:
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
        output.write_text(json.dumps({
            "candidate": REF, "image": IMAGE, "migrations": migrations, "patch": patch, "suites": suites,
        }, indent=2) + "\n", encoding="utf-8")
        return 0 if all(row["passed"] for row in suites) else 1
    finally:
        run("docker", "rm", "-f", "-v", NAME)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--booking-start-patch", action="store_true")
    args = parser.parse_args()
    try:
        sys.exit(main(args.output, args.booking_start_patch))
    except subprocess.CalledProcessError as error:
        print(error.stderr.decode("utf-8", "replace"), file=sys.stderr)
        sys.exit(error.returncode)
