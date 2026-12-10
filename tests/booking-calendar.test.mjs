import assert from "node:assert/strict";
import test from "node:test";
import { bookingCalendar } from "../RW Cutzz Booking & Shop/src/lib/booking-calendar.ts";

test("calendar uses stable UID and genuine UTC interval across DST", () => {
  const event = {
    id: "11111111-2222-4333-8444-555555555555",
    startsAt: "2030-10-27T02:30:00+02:00", endsAt: "2030-10-27T02:15:00+01:00",
    service: "Knippen; baard", location: "RW CUTZZ, Amsterdam\n" + "é".repeat(55),
  };
  const calendar = bookingCalendar(event, new Date("2030-01-01Z"));
  assert.match(calendar, /UID:11111111-2222-4333-8444-555555555555@rwcutzz.com\r\n/);
  assert.match(calendar, /DTSTART:20301027T003000Z\r\nDTEND:20301027T011500Z/);
  assert.match(calendar, /SUMMARY:Knippen\\; baard/);
  assert.match(calendar, /LOCATION:RW CUTZZ\\, Amsterdam\\n/);
  assert.ok(calendar.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
  assert.throws(() => bookingCalendar({ ...event, endsAt: event.startsAt }));
});
