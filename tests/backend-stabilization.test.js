import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import { adminMailAction } from '../supabase/functions/_shared/admin-mail-action.ts';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
// Execute the actual handler/helper source, replacing only its external dependencies.
function execute(path, dependencies = {}, exports = '') {
  let handler;
  const source = read(`supabase/functions/${path}`).replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\s*/gm, '').replace(/^export /gm, '');
  const context = vm.createContext({ Request, Response, Headers, URL, console: { log() {}, error() {} },
    Deno: { serve(fn) { handler = fn; }, env: { get() { return undefined; } } },
    fetch() { throw new Error('Network forbidden in unit tests'); }, ...dependencies });
  const result = vm.runInContext(stripTypeScriptTypes(source) + `\n${exports}`, context);
  return exports ? result : handler;
}
const normalizeOptionalEmail = execute('_shared/booking-input.ts', {}, 'normalizeOptionalEmail');
test('CODE: optional email normalizes absence, validates type and trims case', () => {
  for (const value of [undefined, null, '', '   ']) assert.equal(normalizeOptionalEmail(value), null);
  assert.equal(normalizeOptionalEmail(' A@Example.nl '), 'a@example.nl');
  for (const value of [false, 123, {}, 'a', 'a@@b.nl', 'a b@c.nl', 'a@b', `${'a'.repeat(250)}@b.nl`]) {
    assert.throws(() => normalizeOptionalEmail(value), /INVALID_EMAIL/);
  }
});
const valid = { service_id: '12345678-1234-1234-1234-123456789012', starts_at: '2027-01-12T10:00:00+01:00', full_name: ' Test ' };
const request = body => new Request('https://local.invalid', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
function manual({ admin = true, rpcResult = { data: { status: 201, booking_id: 'booking' }, error: null }, notificationThrows = false } = {}) {
  const calls = [];
  const supabase = { async rpc(name, args) { calls.push({ name, args }); return rpcResult; },
    from() { return { select() { return this; }, eq() { return this; }, async single() {
      if (notificationThrows) throw new Error('notification unavailable');
      return { data: null, error: null };
    } }; } };
  const handler = execute('admin-manual-booking/index.ts', { normalizeOptionalEmail,
    requireAdmin: async () => admin ? 'admin-id' : null, handleOptions: () => null,
    json: (data, status) => Response.json(data, { status }), serviceClient: () => supabase,
    sendAdminBookingNotificationOnce() { throw new Error('Unexpected notification'); } });
  return { handler, calls };
}
test('MOCK: customer cannot create manual booking', async () => {
  const { handler, calls } = manual({ admin: false });
  assert.equal((await handler(request(valid))).status, 403);
  assert.equal(calls.length, 0);
});
test('MOCK: missing admin email reaches RPC as null; public handler remains unchanged', async () => {
  for (const email of [undefined, null, '', '  ']) {
    const { handler, calls } = manual();
    assert.equal((await handler(request({ ...valid, email }))).status, 201);
    assert.equal(calls[0].args.p_email, null);
    assert.equal(calls[0].args.p_full_name, 'Test');
  }
  assert.match(read('supabase/functions/create-booking-hold/index.ts'), /p_email: body.guest\?\.email/);
});
test('MOCK: invalid inputs never mutate booking database', async () => {
  for (const body of ['{', null, [], { ...valid, email: 'bad' }, { ...valid, email: false }, { ...valid, starts_at: 'yesterday' }, { ...valid, full_name: '' }, { ...valid, phone_e164: '06123' }]) {
    const { handler, calls } = manual();
    assert.equal((await handler(request(body))).status, 400);
    assert.equal(calls.length, 0);
  }
});
test('MOCK: notification failure does not turn successful manual booking into failure', async () => {
  const { handler } = manual({ notificationThrows: true });
  assert.equal((await handler(request(valid))).status, 201);
});
test('MOCK: empty/failed RPC returns a safe server error', async () => {
  for (const rpcResult of [{ data: null, error: null }, { data: null, error: { message: 'private detail' } }]) {
    const { handler } = manual({ rpcResult });
    const response = await handler(request(valid));
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { code: 'SERVER_ERROR' });
  }
});
test('MOCK: absent email never calls mail provider or marks email sent', async () => {
  const templateNames = [...read('supabase/functions/_shared/email.ts').matchAll(/^import \{ (\w+) \} from "\.\/emails/gm)].map(m => m[1]);
  const deps = Object.fromEntries(templateNames.map(name => [name, () => { throw new Error('Template must not render'); }]));
  const api = execute('_shared/email.ts', { ...deps, serviceClient: () => ({}) }, '({sendTransactionalEmail,sendTransactionalEmailOnce})');
  for (const to of [null, '', '   ']) for (const send of Object.values(api)) {
    const result = await send({ template: 'booking_cancelled', to });
    assert.equal(result.ok, true); assert.equal(result.skipped, true); assert.equal(result.reason, 'no_recipient');
  }
});
test('STATIC: admin optional-email migration removes NOT NULL and retains RPC restriction', () => {
  const sql = read('supabase/migrations/20261110093000_optional_admin_booking_email.sql');
  assert.match(sql, /alter column email drop not null/);
  assert.match(sql, /INVALID_EMAIL/);
  assert.match(sql, /from public, anon, authenticated/);
  assert.doesNotMatch(sql, /create or replace function public.wp1_create_booking_hold/);
});
test('STATIC: planning authenticates token before replay and serializes before idempotency lookup', () => {
  const sql = read('supabase/migrations/20261119100000_planning_integrity.sql');
  const apply = sql.slice(sql.indexOf('create or replace function public.rwcutzz_apply_planning_preview'));
  assert.ok(apply.indexOf('rwcutzz_lock_booking_domain') < apply.indexOf('select result into'));
  assert.ok(apply.indexOf('CONFIRMATION_INVALID') < apply.indexOf('select result into'));
  assert.match(apply, /p_token_hash is null/);
  assert.match(apply, /p_idempotency_key is null/);
  assert.match(sql, /revoke all on function public.rwcutzz_apply_planning_preview\(uuid,uuid,text,text\) from public,anon,authenticated/);
  for (const table of ['availability_period_rule_weekdays', 'availability_period_rule_intervals', 'availability_period_rule_weekday_intervals', 'day_override_intervals']) assert.match(sql, new RegExp(`from public\\.${table} x`));
  assert.match(sql, /v_original_overrides/);
  assert.doesNotMatch(sql, /\(d\+1\)::timestamp/);
});
test('STATIC: checkout amount and application fee use prepared payment snapshot', () => {
  const edge = read('supabase/functions/create-mollie-checkout/index.ts');
  assert.match(edge, /depositAmountCents = data.amount_due_cents/);
  assert.match(edge, /applicationFeeCents = data.application_fee_cents/);
  assert.doesNotMatch(edge, /value: "0.61"|select\("deposit_amount"\)/);
  const sql = read('supabase/migrations/20261119090000_checkout_payment_snapshot.sql');
  assert.ok(sql.indexOf('BOOKING_NOT_PAYABLE') < sql.indexOf('select * into v_existing'));
  assert.match(sql, /'application_fee_cents', v_existing.application_fee_cents/);
});
test('MOCK: Mollie request charges prepared remainder after credits and its matching fee', async () => {
  let paymentBody;
  let paymentKey;
  const supabase = {
    from(table) {
      assert.equal(table, 'mollie_tokens', 'must not re-read live service prices');
      return { select() { return this; }, eq() { return this; }, async single() {
        return { data: { access_token: 'test-only', profile_id: 'pfl_test', expires_at: Date.now() + 3600000 }, error: null };
      } };
    },
    async rpc(name) {
      if (name === 'wp_mollie_attach_payment') return { data: true, error: null };
      assert.equal(name, 'wp_mollie_prepare_booking_checkout');
      return { data: { status: 200, requires_mollie: true, payment_id: 'local-payment', amount_due_cents: 300, application_fee_cents: 36, service_name: 'Cut' }, error: null };
    },
  };
  let handler;
  const edge = execute('create-mollie-checkout/index.ts', {
    serviceClient: () => supabase, readMollieToken: async value => value, mollieMode: () => 'test',
    getCorsHeaders: () => ({}), centsToMollieValue: cents => (cents / 100).toFixed(2),
    mollieCheckoutUrl: payment => payment._links.checkout.href,
    Deno: { serve(fn) { handler = fn; }, env: { get(key) { return { SUPABASE_URL: 'https://local.invalid', PUBLIC_SITE_URL: 'https://shop.invalid' }[key]; } } },
    async fetch(url, init) {
      assert.equal(url, 'https://api.mollie.com/v2/payments');
      paymentBody = JSON.parse(init.body); paymentKey = init.headers['Idempotency-Key'];
      return Response.json({ id: 'tr_testonly', mode: 'test', status: 'open', _links: { checkout: { href: 'https://checkout.invalid' } } });
    },
  });
  const response = await (handler ?? edge)(request({ booking_id: valid.service_id, service_id: valid.service_id, amount: 1 }));
  assert.equal(response.status, 201);
  assert.equal(paymentBody.amount.value, '3.00');
  assert.equal(paymentBody.applicationFee.amount.value, '0.36');
  assert.equal(paymentKey, `booking-${valid.service_id}`);
});
test('STATIC: period readback returns stored weekdays and legacy period writes require preview', () => {
  const sql = read('supabase/migrations/20261119120000_period_weekday_readback.sql');
  assert.equal((sql.match(/'weekday_intervals',/g) ?? []).length, 2);
  assert.match(sql, /'is_open',w.is_open/);
  assert.match(sql, /PLANNING_PREVIEW_REQUIRED/);
});
test('STATIC: payment confirmation covers overlap and terminal refund replay', () => {
  const sql = read('supabase/migrations/20261119110000_payment_capacity_and_customer_access.sql');
  assert.match(sql, /candidate.starts_at < other.ends_at/);
  assert.match(sql, /candidate.ends_at \+ make_interval/);
  assert.match(sql, /already_refunded/);
  assert.match(sql, /v_payment.provider_status = 'refund_pending'/);
  assert.match(sql, /INVALID_STATUS_TRANSITION/);
  assert.match(sql, /revoke update on public.customers from authenticated/);
});
test('STATIC: admin credit does not refund; browser correlation cannot bypass consent', () => {
  const edge = read('supabase/functions/admin-update-booking-status/index.ts');
  assert.match(edge, /prepared.requires_refund && body.refund_policy === "refund"/);
  assert.match(edge, /REFUND_PROVIDER_UNSUPPORTED/);
  assert.match(edge, /idempotencyKey: `booking-cancel-/);
  assert.match(edge, /body.new_status === "cancelled" && !confirmedCancellation/);
});
test('MOCK: maintenance functions reject browser credentials before database access', async () => {
  for (const path of ['expire-pending-bookings/index.ts', 'expire-pending-orders/index.ts']) {
    const handler = execute(path, { requireInternal: () => false, requireServiceRole: () => false,
      handleOptions: () => null, json: (data, status) => Response.json(data, { status }),
      serviceClient() { throw new Error('Unauthorized database access'); } });
    assert.equal((await handler(request({}))).status, 403);
  }
});
test('MOCK: broadcast logs real provider ids from the Resend batch response', async () => {
  let logged;
  const handler = execute('send-broadcast/index.ts', {
    adminMailAction, requireAdmin: async () => 'admin', handleOptions: () => null, json: (data, status = 200) => Response.json(data, { status }),
    React: { createElement: () => ({}), Fragment: 'fragment' }, render: async () => '<html/>',
    announcement: () => ({ subject: 'Test', html: {}, text: 'Test' }),
    Deno: { env: { get: () => 'test-only' }, serve(fn) { this.handler = fn; } },
    serviceClient: () => ({ async rpc(name, args) {
      if (name === 'wp3_broadcast_recipients') return { data: { status: 200, recipients: [{ customer_id: 'c', email: 'test@example.invalid' }] }, error: null };
      logged = args.p_results; return { data: {}, error: null };
    } }),
    Resend: class { batch = { send: async () => ({ data: { data: [{ id: 'provider-id' }] }, error: null }) }; },
  }, 'Deno');
  const response = await handler.handler(request({ action: 'send', confirm_send: true, title: 'Test', body: 'Test' }));
  assert.equal(response.status, 200);
  assert.equal(logged[0].provider_message_id, 'provider-id');
});
