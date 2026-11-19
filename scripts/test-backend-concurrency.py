"""Prepared, NOT EXECUTED in the audit. Requires psycopg 3 (development only).

Only connects to loopback, database rwflow_audit, with an independently provisioned
database comment 'RWflow disposable audit'. No provider calls. No production DSN.
"""
import os
from pathlib import Path
from urllib.parse import urlparse
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4
import psycopg

dsn = os.environ['RWFLOW_TEST_DATABASE_URL']
url = urlparse(dsn)
if (url.scheme not in ('postgres', 'postgresql') or url.hostname not in ('127.0.0.1', 'localhost', '::1')
        or url.path != '/rwflow_audit' or url.query or url.fragment):
    raise SystemExit('Only an explicit loopback rwflow_audit DSN without query overrides is accepted')

def connect():
    db = psycopg.connect(dsn, autocommit=True, connect_timeout=5)
    identity = db.execute("select current_database(),obj_description(oid,'pg_database') from pg_database where datname=current_database()").fetchone()
    if identity != ('rwflow_audit', 'RWflow disposable audit'):
        db.close()
        raise RuntimeError('Disposable database identity not confirmed')
    db.execute("set statement_timeout='15s'")
    db.execute("set rwflow.isolated_test='yes'")
    return db

root = Path(__file__).resolve().parents[1]
actor, service, override = (uuid4() for _ in range(3))
with connect() as db:
    db.execute((root / 'supabase/tests/database/backend_stabilization_acceptance.sql').read_text())
    # Use one dedicated future fixture date; do not overwrite existing overrides.
    with db.transaction():
        db.execute("insert into auth.users(id,raw_app_meta_data) values(%s,'{\"app_role\":\"admin\"}')", (actor,))
        db.execute("insert into public.services(id,name,price_cents,duration_minutes,buffer_minutes,deposit_type,deposit_value,is_active) values(%s,'AUDIT concurrency',2500,30,0,'fixed',500,true)", (service,))
        db.execute("insert into public.day_overrides(id,override_date,is_closed,opens_at,closes_at) values(%s,'2040-04-03',false,'09:00','17:00')", (override,))

    try:
        barrier = Barrier(2)
        def book(minute):
            with connect() as other:
                barrier.wait(timeout=10)
                return other.execute("select public.wp3_admin_manual_booking(%s,%s,('2040-04-03 10:' || %s || ':00')::timestamp at time zone 'Europe/Amsterdam','AUDIT concurrent',null,null)", (actor, service, minute)).fetchone()[0]
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(book, ['00', '15']))
        assert sorted(r['status'] for r in results) == [201, 409], results
        count = db.execute('select count(*) from public.bookings where service_id=%s', (service,)).fetchone()[0]
        assert count == 1, count
        print('DATABASE PASS: acceptance transaction + two independent overlapping manual-booking writers')
        print('NOT TESTED: public hold/payment races, planning concurrent writers, external provider flows')
    finally:
        # Delete only fixtures belonging to this run, on the verified disposable database.
        with db.transaction():
            customers = db.execute('select customer_id from public.bookings where service_id=%s', (service,)).fetchall()
            db.execute('delete from public.bookings where service_id=%s', (service,))
            for (customer,) in customers:
                db.execute('delete from public.customers where id=%s', (customer,))
            db.execute('delete from public.day_overrides where id=%s', (override,))
            db.execute('delete from public.services where id=%s', (service,))
            db.execute('delete from auth.users where id=%s', (actor,))
