"""Offline syntax verification only; requires the development tool pglast.

Does not connect to any database. Parsing is STATIC PASS, never DATABASE PASS.
"""
from pathlib import Path
import re
from pglast import parse_sql, parse_plpgsql

root = Path(__file__).resolve().parents[1]
files = sorted((root / 'supabase/migrations').glob('*.sql'))
assert len({p.name[:14] for p in files}) == len(files), 'Duplicate migration timestamp'
bodies = 0
for path in files:
    sql = path.read_text(encoding='utf-8')
    parse_sql(sql)
    if path.name.startswith('202611'):
        for function in re.findall(r'create or replace function [\s\S]*?\$\$;', sql, re.I):
            if re.search(r'language\s+plpgsql', function, re.I):
                parse_plpgsql(function)
                bodies += 1
parse_sql((root / 'supabase/tests/database/backend_stabilization_acceptance.sql').read_text())
print(f'STATIC PASS: {len(files)} migrations, {bodies} new PL/pgSQL bodies, acceptance SQL; no database connection')
