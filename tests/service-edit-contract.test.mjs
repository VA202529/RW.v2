import assert from "node:assert/strict";
import { after, mock, test } from "node:test";

const id = "00000000-0000-4000-8000-000000000001";
const original = {
  id, name: "Testdienst", description: "Bestaande omschrijving", price_cents: 2500,
  duration_minutes: 30, buffer_minutes: 15, deposit_type: "percentage", deposit_value: 20,
  is_active: true,
};
let handler, actor, row, updates;
globalThis.Deno = { serve(fn) { handler = fn; } };
after(() => delete globalThis.Deno);
mock.module("../supabase/functions/_shared/auth.ts", {
  namedExports: { requireAdmin: async () => actor },
});
mock.module("../supabase/functions/_shared/supabase.ts", {
  namedExports: { serviceClient: () => ({
    from(name) {
      assert.equal(name, "services");
      return { update(changes) {
        updates.push(changes);
        return { eq: (field, value) => ({ select: () => ({ maybeSingle: async () => {
          assert.equal(field, "id");
          if (value !== row.id) return { data: null };
          row = { ...row, ...changes };
          return { data: row };
        } }) }) };
      } };
    },
  }) },
});
await import("../supabase/functions/admin-manage-services/index.ts");
function reset() {
  actor = "synthetic-admin";
  row = { ...original };
  updates = [];
}
const send = (payload) => handler(new Request("http://localhost", {
  method: "POST", body: JSON.stringify({ action: "patch", payload }),
}));

test("editing one field retains every omitted field and supports null description", async () => {
  reset();
  assert.equal((await send({ id, price_cents: 2800 })).status, 200);
  assert.deepEqual(updates, [{ price_cents: 2800 }]);
  assert.deepEqual(row, { ...original, price_cents: 2800 });
  assert.equal((await send({ id, description: null })).status, 200);
  assert.equal(row.description, null);
  assert.equal(row.deposit_type, "percentage");
});

test("rejects unauthorized writes, unknown columns, invalid integers and an incomplete deposit pair", async () => {
  reset();
  actor = null;
  assert.equal((await send({ id, is_active: false })).status, 403);
  actor = "synthetic-admin";
  for (const changes of [{}, { updated_by: "unknown" }, { duration_minutes: 0 }, { buffer_minutes: -2 },
    { price_cents: 12.5 }, { deposit_value: 10 }, { deposit_type: "percentage", deposit_value: 101 }]) {
    assert.equal((await send({ id, ...changes })).status, 400);
  }
  assert.deepEqual(updates, []);
});

test("a missing service returns 404 instead of reporting a successful edit", async () => {
  reset();
  assert.equal((await send({ id: "00000000-0000-4000-8000-000000000002", name: "Nieuw" })).status, 404);
  assert.deepEqual(row, original);
});
