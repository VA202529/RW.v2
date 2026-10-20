#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { REPORTS_DIR, writeReport, TIME_ZONE, emptyMigrationCounts, loadEnv, normalizePhone, normalizeText } from "./common.mjs";

const confirmed = process.argv.includes("--confirm-production-import");
const MIGRATION_NAME = "rwcutzz-setmore-real-data-2026-08-29";

if (!confirmed) {
  console.error("Refusing production import. Re-run with --confirm-production-import after reviewing a dry-run report.");
  process.exit(2);
}

const latestDryRun = await findLatestDryRunReport();
if (!latestDryRun) {
  console.error("Refusing production import. Run npm run migration:dry-run first.");
  process.exit(2);
}

const dryRun = JSON.parse(await readFile(latestDryRun, "utf8"));
if (dryRun.status !== "ready_for_import") {
  console.error(JSON.stringify({
    status: "blocked",
    reason: "Latest dry-run is not ready for import.",
    dryRunReport: path.relative(process.cwd(), latestDryRun),
    blockers: dryRun.blockers ?? [],
  }, null, 2));
  process.exit(3);
}

const env = await loadEnv();
const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY;
if (!supabaseUrl || !serviceKey) {
  throw new Error("Missing Supabase URL or service role key for migration import.");
}

const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
await assertSchemaReady(supabase);

const stats = {
  customers: { created: 0, matched: 0, skipped: 0 },
  services: { created: 0, matched: 0, skipped: 0 },
  bookings: { imported: 0, skipped: 0, rejected: 0, duplicatesPrevented: 0 },
  reviews: { imported: 0, skipped: 0, rejected: 0, duplicatesPrevented: 0 },
};
const serviceIdBySetmoreName = await importServices(supabase, dryRun, stats);
const customerIdBySetmoreId = await importCustomers(supabase, dryRun, stats);
await importBookings(supabase, dryRun, serviceIdBySetmoreName, customerIdBySetmoreId, stats);
await importReviews(supabase, dryRun, stats);

const report = {
  mode: "production-import",
  generatedAt: new Date().toISOString(),
  timezone: TIME_ZONE,
  dryRunReport: path.relative(process.cwd(), latestDryRun),
  counts: stats,
  status: "imported",
  payments: {
    imported: 0,
    note: "Setmore payment history was intentionally not imported. No fake payment records were created.",
  },
};

const paths = await writeReport("production-import", report);
console.log(JSON.stringify({ status: "imported", report: paths, counts: stats }, null, 2));

async function findLatestDryRunReport() {
  const entries = await readdir(REPORTS_DIR, { withFileTypes: true });
  const reports = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith("-real-data-dry-run.json"))
    .map((entry) => path.join(REPORTS_DIR, entry.name))
    .sort()
    .reverse();
  return reports[0] ?? null;
}

async function assertSchemaReady(sb) {
  const probes = [
    sb.from("migration_import_records").select("id").limit(1),
    sb.from("reviews").select("source,historical_author_name,historical_period,migration_fingerprint").limit(1),
  ];
  const results = await Promise.all(probes);
  const failed = results.find((result) => result.error);
  if (failed) {
    throw new Error(`Schema is not ready for production import: ${failed.error.message}`);
  }
}

async function importServices(sb, report, stats) {
  const idByName = new Map();
  for (const service of report.services ?? []) {
    if (service.classification === "MATCHED") {
      idByName.set(service.setmore_service, service.rw_service_id);
      stats.services.matched += 1;
      await logImportRecord(sb, "service", service.setmore_service, service.setmore_service, "services", service.rw_service_id, "matched", "matched_existing_service", "mapping");
      continue;
    }

    if (service.classification !== "NEW_APPROVED" || !service.create_service) {
      stats.services.skipped += 1;
      continue;
    }

    const existing = await findServiceByName(sb, service.create_service.name);
    if (existing) {
      idByName.set(service.setmore_service, existing.id);
      stats.services.matched += 1;
      continue;
    }

    const fingerprint = fingerprintFor("service", service.setmore_service);
    const existingRecord = await importRecord(sb, "service", fingerprint);
    if (existingRecord?.target_id) {
      idByName.set(service.setmore_service, existingRecord.target_id);
      stats.services.matched += 1;
      continue;
    }

    const { data, error } = await sb.from("services").insert({
      name: service.create_service.name,
      description: service.create_service.description,
      price_cents: service.create_service.price_cents,
      duration_minutes: service.create_service.duration_minutes,
      buffer_minutes: service.create_service.buffer_minutes,
      deposit_type: service.create_service.deposit_type,
      deposit_value: service.create_service.deposit_value,
      is_active: service.create_service.is_active,
    }).select("id").single();
    if (error) throw error;
    idByName.set(service.setmore_service, data.id);
    stats.services.created += 1;
    await logImportRecord(sb, "service", service.setmore_service, fingerprint, "services", data.id, "created", "created_inactive_historical_service", "mapping");
  }
  return idByName;
}

async function importCustomers(sb, report, stats) {
  const idBySetmoreId = new Map();
  for (const customer of report.details?.customers ?? []) {
    const fingerprint = fingerprintFor("customer", customer.setmore_customer_id || customer.email || customer.phone_e164 || customer.name_key);
    if (customer.classification === "MATCHED") {
      idBySetmoreId.set(customer.setmore_customer_id, customer.existing_customer_id);
      stats.customers.matched += 1;
      await logImportRecord(sb, "customer", customer.setmore_customer_id, fingerprint, "customers", customer.existing_customer_id, "matched", "matched_existing_customer", "Appointments");
      continue;
    }

    if (customer.classification !== "NEW" || !customer.email) {
      stats.customers.skipped += 1;
      await logImportRecord(sb, "customer", customer.setmore_customer_id, fingerprint, "customers", null, "skipped", "missing_required_email_or_invalid", "Appointments");
      continue;
    }

    const existingRecord = await importRecord(sb, "customer", fingerprint);
    if (existingRecord?.target_id) {
      idBySetmoreId.set(customer.setmore_customer_id, existingRecord.target_id);
      stats.customers.matched += 1;
      continue;
    }

    const { data, error } = await sb.from("customers").upsert({
      email: customer.email,
      full_name: customer.full_name || null,
      phone_e164: customer.phone_e164 || null,
    }, { onConflict: "email" }).select("id").single();
    if (error) throw error;
    idBySetmoreId.set(customer.setmore_customer_id, data.id);
    stats.customers.created += 1;
    await logImportRecord(sb, "customer", customer.setmore_customer_id, fingerprint, "customers", data.id, "created", "created_from_setmore", "Appointments");
  }
  return idBySetmoreId;
}

async function importBookings(sb, report, serviceIdBySetmoreName, customerIdBySetmoreId, stats) {
  for (const booking of report.details?.bookings ?? []) {
    const fingerprint = fingerprintFor("booking", booking.source_booking_id);
    if (booking.status !== "VALID") {
      stats.bookings.skipped += 1;
      await logImportRecord(sb, "booking", booking.source_booking_id, fingerprint, "bookings", null, "skipped", booking.reasons.join(","), booking.import_row?.source_sheet ?? "Appointments");
      continue;
    }
    const existingRecord = await importRecord(sb, "booking", fingerprint);
    if (existingRecord?.target_id) {
      stats.bookings.duplicatesPrevented += 1;
      continue;
    }

    const customerId = booking.customer?.existing_customer_id ?? customerIdBySetmoreId.get(booking.import_row.setmore_customer_id);
    const serviceId = booking.service?.rw_service_id ?? serviceIdBySetmoreName.get(booking.import_row.service_name);
    if (!customerId || !serviceId) {
      stats.bookings.rejected += 1;
      await logImportRecord(sb, "booking", booking.source_booking_id, fingerprint, "bookings", null, "rejected", "missing_customer_or_service_after_mapping", booking.import_row?.source_sheet ?? "Appointments");
      continue;
    }

    const { data, error } = await sb.from("bookings").insert({
      customer_id: customerId,
      service_id: serviceId,
      starts_at: booking.starts_at,
      ends_at: booking.ends_at,
      status: mappedHistoricalStatus(booking.rw_status, booking.ends_at),
      source: "setmore_import",
      deposit_cents: 0,
      reminder_channel: "email",
      created_at: parseBookedOn(booking.import_row.booked_on) ?? new Date().toISOString(),
    }).select("id").single();
    if (error) throw error;
    stats.bookings.imported += 1;
    await logImportRecord(sb, "booking", booking.source_booking_id, fingerprint, "bookings", data.id, "created", "imported_setmore_booking", booking.import_row?.source_sheet ?? "Appointments");
  }
}

async function importReviews(sb, report, stats) {
  for (const review of report.details?.reviews ?? []) {
    const fingerprint = review.migration_fingerprint;
    if (review.status !== "VALID") {
      stats.reviews.skipped += 1;
      await logImportRecord(sb, "review", review.source_id, fingerprint, "reviews", null, "skipped", review.reasons.join(","), "reviews");
      continue;
    }
    const existingRecord = await importRecord(sb, "review", fingerprint);
    if (existingRecord?.target_id) {
      stats.reviews.duplicatesPrevented += 1;
      continue;
    }
    const { data, error } = await sb.from("reviews").insert({
      source: "historical_import",
      external_review_id: review.source_id || null,
      historical_author_name: review.historical_author_name,
      historical_period: review.period || null,
      rating: review.rating,
      body: review.body,
      is_visible: true,
      migration_fingerprint: fingerprint,
    }).select("id").single();
    if (error) throw error;
    stats.reviews.imported += 1;
    await logImportRecord(sb, "review", review.source_id, fingerprint, "reviews", data.id, "created", "imported_historical_review", "reviews");
  }
}

async function findServiceByName(sb, name) {
  const { data, error } = await sb.from("services").select("id").eq("name", name).limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
}

async function importRecord(sb, entityType, fingerprint) {
  const { data, error } = await sb
    .from("migration_import_records")
    .select("target_id,action")
    .eq("migration_name", MIGRATION_NAME)
    .eq("entity_type", entityType)
    .eq("fingerprint", fingerprint)
    .limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
}

async function logImportRecord(sb, entityType, externalId, fingerprint, targetTable, targetId, action, reason, sourceSheet) {
  const { error } = await sb.from("migration_import_records").upsert({
    migration_name: MIGRATION_NAME,
    entity_type: entityType,
    source_file: "migration/input/setmore/Appointments (1).xlsx",
    source_sheet: sourceSheet,
    external_id: externalId || null,
    fingerprint,
    target_table: targetTable,
    target_id: targetId,
    action,
    reason,
  }, { onConflict: "migration_name,entity_type,fingerprint" });
  if (error) throw error;
}

function fingerprintFor(entityType, value) {
  return createHash("sha256").update(`${MIGRATION_NAME}:${entityType}:${normalizeText(value)}`).digest("hex");
}

function mappedHistoricalStatus(status, endsAt) {
  if (status === "confirmed" && new Date(endsAt).getTime() < Date.now()) return "completed";
  return status;
}

function parseBookedOn(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
