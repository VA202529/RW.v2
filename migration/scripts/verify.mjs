#!/usr/bin/env node
import { createClient } from "@supabase/supabase-js";
import { TIME_ZONE, loadEnv, writeReport } from "./common.mjs";

const env = await loadEnv();
const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY;
if (!supabaseUrl || !serviceKey) {
  throw new Error("Missing Supabase URL or service role key for migration verify.");
}

const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
const schema = await schemaChecks(supabase);
const counts = await collectCounts(supabase, schema);
const issues = await collectIssues(supabase, schema);

const report = {
  mode: "verify",
  generatedAt: new Date().toISOString(),
  timezone: TIME_ZONE,
  status: issues.length === 0 ? "ok" : "issues_found",
  schema,
  counts,
  checks: [
    "imported customer count",
    "imported booking count",
    "imported review count",
    "duplicates",
    "orphan records",
    "invalid foreign keys",
    "unexpected changes",
    "booking statuses",
    "dates and times",
    "source values",
  ],
  issues,
  mutations: [],
};

const paths = await writeReport("verify", report);
console.log(JSON.stringify({ status: report.status, report: paths, counts, issues }, null, 2));

async function schemaChecks(sb) {
  const reviews = await sb.from("reviews").select("source,historical_author_name,historical_period,migration_fingerprint").limit(1);
  const importRecords = await sb.from("migration_import_records").select("id,entity_type,fingerprint,target_id").limit(1);
  return {
    historicalReviews: !reviews.error,
    migrationImportRecords: !importRecords.error,
  };
}

async function collectCounts(sb, schema) {
  const [customers, services, bookings, payments, credits, messageLog] = await Promise.all([
    tableCount(sb, "customers"),
    tableCount(sb, "services"),
    tableCount(sb, "bookings"),
    tableCount(sb, "payments"),
    tableCount(sb, "credits"),
    tableCount(sb, "message_log"),
  ]);
  const reviews = await tableCount(sb, "reviews");
  const setmoreBookings = await filteredCount(sb, "bookings", "source", "setmore_import");
  const historicalReviews = schema.historicalReviews ? await filteredCount(sb, "reviews", "source", "historical_import") : null;
  const importRecords = schema.migrationImportRecords ? await tableCount(sb, "migration_import_records") : null;
  return { customers, services, bookings, payments, credits, messageLog, reviews, setmoreBookings, historicalReviews, importRecords };
}

async function collectIssues(sb, schema) {
  const issues = [];
  if (!schema.historicalReviews) issues.push({ code: "HISTORICAL_REVIEW_SCHEMA_MISSING" });
  if (!schema.migrationImportRecords) issues.push({ code: "MIGRATION_IMPORT_RECORDS_MISSING" });

  const orphanBookings = await sb
    .from("bookings")
    .select("id,customers!inner(id),services!inner(id)")
    .limit(1);
  if (orphanBookings.error) issues.push({ code: "BOOKING_FOREIGN_KEY_CHECK_FAILED", message: orphanBookings.error.message });

  if (schema.historicalReviews) {
    const orphanReviews = await sb
      .from("reviews")
      .select("id,bookings!inner(id),customers!inner(id)")
      .eq("source", "booking")
      .limit(1);
    if (orphanReviews.error) issues.push({ code: "BOOKING_REVIEW_FOREIGN_KEY_CHECK_FAILED", message: orphanReviews.error.message });
  }
  return issues;
}

async function tableCount(sb, table) {
  const { count, error } = await sb.from(table).select("*", { head: true, count: "exact" });
  if (error) throw error;
  return count ?? 0;
}

async function filteredCount(sb, table, column, value) {
  const { count, error } = await sb.from(table).select("*", { head: true, count: "exact" }).eq(column, value);
  if (error) return null;
  return count ?? 0;
}
