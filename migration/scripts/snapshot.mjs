#!/usr/bin/env node
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { TIME_ZONE, loadEnv, writeReport } from "./common.mjs";

const TABLES = {
  customers: "id,email,full_name,phone_e164,created_at,anonymized_at,is_blocked",
  services: "id,name,price_cents,duration_minutes,buffer_minutes,deposit_type,deposit_value,is_active,created_at",
  bookings: "id,customer_id,service_id,starts_at,ends_at,status,source,deposit_cents,created_at,cancelled_at",
  payments: "id,booking_id,order_id,amount_cents,status,payment_provider,created_at",
  reviews: "id,booking_id,customer_id,rating,is_visible,created_at",
  message_log: "id,customer_id,booking_id,order_id,channel,template,status,created_at,status_updated_at",
  credits: "id,customer_id,amount_cents,remaining_cents,source_booking_id,expires_at,created_at",
};

const env = await loadEnv();
const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY;
if (!supabaseUrl || !serviceKey) {
  throw new Error("Missing Supabase URL or service role key for migration snapshot.");
}

const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
const tables = {};

for (const [table, columns] of Object.entries(TABLES)) {
  const { data, error } = await supabase.from(table).select(columns).limit(10000);
  if (error) throw error;
  tables[table] = summarize(table, data ?? []);
}

const report = {
  mode: "pre-mutation-snapshot",
  generatedAt: new Date().toISOString(),
  timezone: TIME_ZONE,
  tables,
  mutations: [],
};

const paths = await writeReport("pre-mutation-snapshot", report);
console.log(JSON.stringify({ status: "ok", report: paths, counts: Object.fromEntries(Object.entries(tables).map(([table, info]) => [table, info.count])) }, null, 2));

function summarize(table, rows) {
  return {
    count: rows.length,
    hash: hashJson(rows),
    ...(table === "bookings" ? {
      byStatus: countBy(rows, "status"),
      bySource: countBy(rows, "source"),
      minStartsAt: rows.map((row) => row.starts_at).filter(Boolean).sort()[0] ?? null,
      maxStartsAt: rows.map((row) => row.starts_at).filter(Boolean).sort().at(-1) ?? null,
    } : {}),
    ...(table === "services" ? {
      active: rows.filter((row) => row.is_active).length,
      names: rows.map((row) => ({ name: row.name, active: row.is_active, price_cents: row.price_cents, duration_minutes: row.duration_minutes })),
    } : {}),
    ...(table === "reviews" ? {
      byVisibility: countBy(rows, (row) => `${row.is_visible ? "visible" : "hidden"}:${row.rating ?? "no_rating"}`),
    } : {}),
  };
}

function hashJson(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function countBy(values, keyOrFn) {
  const counts = {};
  for (const value of values) {
    const key = typeof keyOrFn === "function" ? keyOrFn(value) : value[keyOrFn];
    counts[key ?? ""] = (counts[key ?? ""] ?? 0) + 1;
  }
  return counts;
}
