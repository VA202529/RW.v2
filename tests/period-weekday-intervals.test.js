import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const sql = readFileSync(new URL('../supabase/migrations/20261021120000_atomic_planning_previews.sql', import.meta.url), 'utf8');
const edge = readFileSync(new URL('../supabase/functions/admin-manage-availability/index.ts', import.meta.url), 'utf8');

test('period weekdays retain an explicit closed state instead of falling through to weekly hours', () => {
  assert.match(sql, /add column if not exists is_open boolean not null default true/);
  assert.match(sql, /if not v_open then return/);
  assert.match(sql, /availability_period_rule_weekdays\(period_rule_id,weekday,is_open\)/);
});

test('period weekday intervals use the canonical resolver and preserve day overrides', () => {
  assert.match(sql, /rwcutzz_resolve_working_intervals\(p_date date\)/);
  assert.match(sql, /from public\.day_overrides where override_date=p_date/);
  assert.match(sql, /availability_period_rule_weekday_intervals/);
  assert.match(sql, /order by pr\.priority desc,pr\.created_at desc,pr\.id desc/);
});

test('preview/apply is token-bound and does not use a production shortcut', () => {
  assert.match(edge, /preview_planning_proposal/);
  assert.match(edge, /apply_planning_preview/);
  assert.match(edge, /confirmation_token: rawToken/);
  assert.match(sql, /STALE_PREVIEW/);
  assert.match(sql, /IDEMPOTENT_REPLAY/);
});
