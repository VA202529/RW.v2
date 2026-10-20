import assert from "node:assert/strict";
import test from "node:test";
import { buildSetmoreImportPlan, parseCsv } from "../scripts/setmore-importer.mjs";

test("parseCsv handles quoted commas", () => {
  const rows = parseCsv('Name,Notes\n"RW, Cutzz","quoted, note"\n');
  assert.deepEqual(rows, [{ Name: "RW, Cutzz", Notes: "quoted, note" }]);
});

test("buildSetmoreImportPlan maps services and customers", () => {
  const csvText = [
    "Booking ID,Customer Name,Customer Email,Customer Phone,Service,Starts At,Ends At,Status",
    "SM-1,Yehia,yehia@example.com,+31611111111,Knippen,2026-09-01T09:00:00+02:00,2026-09-01T09:30:00+02:00,Booked",
    "SM-2,Yehia,yehia@example.com,+31611111111,Knippen,2026-09-08T09:00:00+02:00,2026-09-08T09:30:00+02:00,Completed",
  ].join("\n");

  const plan = buildSetmoreImportPlan({
    csvText,
    services: [{ id: "service-1", name: "Knippen" }],
  });

  assert.equal(plan.status, "ready");
  assert.equal(plan.summary.customers, 1);
  assert.equal(plan.summary.bookings, 2);
  assert.equal(plan.bookings[0].service_id, "service-1");
  assert.equal(plan.bookings[1].status, "completed");
});

test("buildSetmoreImportPlan blocks duplicate appointment rows", () => {
  const csvText = [
    "Booking ID,Customer Name,Customer Email,Service,Starts At",
    "SM-1,A,a@example.com,Knippen,2026-09-01T09:00:00+02:00",
    "SM-1,A,a@example.com,Knippen,2026-09-01T09:00:00+02:00",
  ].join("\n");

  const plan = buildSetmoreImportPlan({ csvText, services: [{ id: "service-1", name: "Knippen" }] });

  assert.equal(plan.status, "blocked");
  assert.equal(plan.errors.some((error) => error.code === "DUPLICATE_SETMORE_ID"), true);
  assert.equal(plan.errors.some((error) => error.code === "DUPLICATE_BOOKING_IN_FILE"), true);
});
