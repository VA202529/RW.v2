#!/usr/bin/env node
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  REVIEWS_INPUT_DIR,
  SETMORE_INPUT_DIR,
  TIME_ZONE,
  emptyMigrationCounts,
  listInputFiles,
  loadEnv,
  normalizePhone,
  normalizeText,
  writeReport,
} from "./common.mjs";
import { readXlsxWorkbook } from "./xlsx.mjs";

const STATUS_MAP = new Map([
  ["confirmed", "confirmed"],
  ["cancelled", "cancelled"],
  ["canceled", "cancelled"],
  ["completed", "completed"],
  ["no show", "no_show"],
  ["no-show", "no_show"],
]);

const SERVICE_ALIASES = new Map([
  ["kids fade ( 5 t/m 15 )", "Kids Fade (5 t/m 15)"],
  ["rwcut + beard", "Knippen + Baard"],
  ["only hairline", "Only Hairline"],
  ["taper/low/midfade-hairline", "Knippen"],
]);

const SOURCE_VALUE = "setmore_import";
const SKIPPED_NON_BOOKING_SERVICES = new Set(["bday", "vrouw bday"]);
const CREATABLE_HISTORICAL_SERVICES = new Map([
  ["propplekken", { name: "Propplekken", description: "Imported historical Setmore service.", deposit_type: "fixed", deposit_value: 0, is_active: false }],
]);

const env = await loadEnv();
const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY;
if (!supabaseUrl || !serviceKey) {
  throw new Error("Missing Supabase URL or service role key for migration dry-run.");
}

const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
const [setmoreFiles, reviewFiles, db] = await Promise.all([
  listInputFiles(SETMORE_INPUT_DIR),
  listInputFiles(REVIEWS_INPUT_DIR),
  loadDatabaseScope(supabase),
]);

const source = await readSources(setmoreFiles, reviewFiles);
const schema = await checkSchemaSupport(supabase);
const normalizedAppointments = source.appointments.map(normalizeAppointment);
const normalizedReviews = dedupeReviews(source.reviews.map(normalizeReview));
const customerPlan = mapCustomers(normalizedAppointments, db.customers);
const servicePlan = mapServices(normalizedAppointments, db.services);
const bookingPlan = mapBookings(normalizedAppointments, customerPlan, servicePlan, db.bookings);
const reviewPlan = mapReviews(normalizedReviews, db, schema);
const cleanupPlan = classifyExistingData(db);
const blockers = collectBlockers({ schema, servicePlan, bookingPlan, reviewPlan });

const counts = emptyMigrationCounts();
counts.customers = customerPlan.summary;
counts.appointments = bookingPlan.summary;
counts.reviews = reviewPlan.summary;

const report = {
  mode: "dry-run",
  status: blockers.length === 0 ? "ready_for_import" : "blocked",
  generatedAt: new Date().toISOString(),
  timezone: TIME_ZONE,
  inputs: {
    setmore: setmoreFiles,
    reviews: reviewFiles,
  },
  discoveredStructure: source.structure,
  schema,
  database: db.summary,
  sourceValue: {
    intended: SOURCE_VALUE,
    supportedByCurrentSchema: schema.setmoreImportSource,
  },
  counts,
  services: servicePlan.report,
  statusMapping: Object.fromEntries([...STATUS_MAP.entries()]),
  cleanup: cleanupPlan,
  blockers,
  warnings: [
    ...bookingPlan.warnings,
    ...reviewPlan.warnings,
  ],
  details: {
    customers: customerPlan.records,
    bookings: bookingPlan.records,
    reviews: reviewPlan.records,
  },
  mutations: [],
};

const paths = await writeReport("real-data-dry-run", report);
console.log(JSON.stringify({
  status: report.status,
  report: paths,
  sourceFiles: {
    setmore: setmoreFiles.filter(isDataFile).map((file) => file.relativePath),
    reviews: reviewFiles.filter(isDataFile).map((file) => file.relativePath),
  },
  database: db.summary,
  counts,
  blockers: blockers.map((blocker) => blocker.code),
}, null, 2));

async function readSources(setmoreFiles, reviewFiles) {
  const structure = [];
  const appointments = [];
  const reviews = [];

  for (const file of setmoreFiles.filter((item) => item.name.toLowerCase().endsWith(".xlsx"))) {
    const workbook = await readXlsxWorkbook(path.join("migration", file.relativePath));
    for (const sheet of workbook.sheets) {
      const table = rowsToObjects(sheet.rows);
      structure.push({ file: file.relativePath, sheet: sheet.name, columns: table.headers, rows: table.records.length });
      if (sheet.name.toLowerCase().includes("appointment")) {
        appointments.push(...table.records.map((record) => ({ ...record, __source_file: file.relativePath, __source_sheet: sheet.name })));
      } else if (sheet.name.toLowerCase().includes("review")) {
        reviews.push(...table.records.map((record) => ({ ...record, __source_file: file.relativePath, __source_sheet: sheet.name })));
      }
    }
  }

  for (const file of reviewFiles.filter((item) => item.name.toLowerCase().endsWith(".xlsx"))) {
    const workbook = await readXlsxWorkbook(path.join("migration", file.relativePath));
    for (const sheet of workbook.sheets) {
      const table = rowsToObjects(sheet.rows);
      structure.push({ file: file.relativePath, sheet: sheet.name, columns: table.headers, rows: table.records.length });
      reviews.push(...table.records.map((record) => ({ ...record, __source_file: file.relativePath, __source_sheet: sheet.name })));
    }
  }

  return { structure, appointments, reviews };
}

function isDataFile(file) {
  return /\.(xlsx|xls|csv|json|md|txt)$/i.test(file.name) && file.name.toLowerCase() !== "readme.md";
}

function rowsToObjects(rows) {
  const nonempty = rows.filter((row) => row.some((value) => String(value ?? "").trim() !== ""));
  const headers = (nonempty[0] ?? []).map((value) => String(value ?? "").trim());
  const records = nonempty.slice(1).map((row) =>
    Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])),
  );
  return { headers, records };
}

async function loadDatabaseScope(sb) {
  const [customers, services, bookings, reviews, payments] = await Promise.all([
    selectAll(sb, "customers", "id,email,full_name,phone_e164,created_at"),
    selectAll(sb, "services", "id,name,price_cents,duration_minutes,buffer_minutes,deposit_type,deposit_value,is_active"),
    selectAll(sb, "bookings", "id,customer_id,service_id,starts_at,ends_at,status,source,deposit_cents,created_at,cancelled_at"),
    selectAll(sb, "reviews", "id,booking_id,customer_id,rating,body,is_visible,created_at"),
    selectAll(sb, "payments", "id,booking_id,order_id,amount_cents,status,created_at,payment_provider"),
  ]);

  const bookingSourceValues = [...new Set(bookings.map((booking) => booking.source).filter(Boolean))];
  return {
    customers,
    services,
    bookings,
    reviews,
    payments,
    bookingSourceValues,
    summary: {
      customers: customers.length,
      services: services.length,
      bookings: bookings.length,
      reviews: reviews.length,
      payments: payments.length,
      bookingStatuses: countBy(bookings, "status"),
      bookingSources: countBy(bookings, "source"),
      reviewVisibility: countBy(reviews, (review) => `${review.is_visible ? "visible" : "hidden"}:${review.rating ?? "no_rating"}`),
    },
  };
}

async function checkSchemaSupport(sb) {
  const checks = {
    setmoreImportSource: false,
    historicalReviews: false,
    migrationImportRecords: false,
  };

  const reviewProbe = await sb
    .from("reviews")
    .select("source,external_review_id,historical_author_name,historical_period,migration_fingerprint")
    .limit(1);
  checks.historicalReviews = !reviewProbe.error;

  const importRecordProbe = await sb
    .from("migration_import_records")
    .select("id,migration_name,entity_type,fingerprint,target_id")
    .limit(1);
  checks.migrationImportRecords = !importRecordProbe.error;

  checks.setmoreImportSource = checks.migrationImportRecords;
  return checks;
}

async function selectAll(sb, table, columns) {
  const { data, error } = await sb.from(table).select(columns).limit(5000);
  if (error) throw error;
  return data ?? [];
}

function normalizeAppointment(row) {
  const statusRaw = string(row.Status);
  const parsed = parseAmsterdamDateRange(string(row["Appointment date"]), string(row["Appointment time"]));
  const countryCode = string(row["Country code"]) || "31";
  const phone = normalizePhone(row.Phone, countryCode);
  return {
    source_file: row.__source_file,
    source_sheet: row.__source_sheet,
    booking_id: string(row["Booking ID"]),
    setmore_customer_id: string(row["Customer ID"]),
    customer_name: string(row["Customer name"]),
    customer_email: string(row.Email).toLowerCase(),
    customer_phone: phone,
    service_name: string(row["Service/class/event"]),
    team_member: string(row["Team member"]),
    cost: row.Cost === "" ? null : Number(row.Cost),
    status_raw: statusRaw,
    status: STATUS_MAP.get(normalizeText(statusRaw)) ?? null,
    starts_at: parsed.startsAt,
    ends_at: parsed.endsAt,
    timezone_issue: parsed.error,
    booked_via: string(row["Booked via"]),
    booked_on: string(row["Booked on"]),
    comments: string(row.Comments),
  };
}

function normalizeReview(row) {
  return {
    source_file: row.__source_file,
    source_sheet: row.__source_sheet,
    source_id: string(row.id),
    name: string(row.naam),
    rating: row.rating === "" ? null : Number(row.rating),
    body: string(row.review),
    period: string(row.periode),
    fingerprint: reviewFingerprint(row),
  };
}

function dedupeReviews(reviews) {
  const seen = new Set();
  return reviews.filter((review) => {
    if (seen.has(review.fingerprint)) return false;
    seen.add(review.fingerprint);
    return true;
  });
}

function mapCustomers(appointments, existingCustomers) {
  const existingByEmail = groupBy(existingCustomers, (customer) => normalizeText(customer.email));
  const existingByPhone = groupBy(existingCustomers, (customer) => normalizePhone(customer.phone_e164));
  const sourceCustomers = new Map();

  for (const appointment of appointments.filter((item) => !shouldSkipAppointment(item))) {
    const key = appointment.setmore_customer_id || appointment.customer_email || `${appointment.customer_name}|${appointment.customer_phone}`;
    if (!sourceCustomers.has(key)) sourceCustomers.set(key, appointment);
  }

  const records = [...sourceCustomers.values()].map((customer) => {
    const candidates = new Map();
    for (const match of existingByEmail.get(normalizeText(customer.customer_email)) ?? []) candidates.set(match.id, match);
    for (const match of existingByPhone.get(normalizePhone(customer.customer_phone)) ?? []) candidates.set(match.id, match);

    const values = [...candidates.values()];
    let classification = "NEW";
    if (!customer.customer_email && values.length === 0) classification = "INVALID";
    else if (values.length === 1) classification = "MATCHED";
    else if (values.length > 1) classification = "AMBIGUOUS";

    return {
      setmore_customer_id: customer.setmore_customer_id,
      classification,
      existing_customer_id: values.length === 1 ? values[0].id : null,
      full_name: customer.customer_name,
      email: customer.customer_email,
      phone_e164: customer.customer_phone || null,
      has_email: Boolean(customer.customer_email),
      has_phone: Boolean(customer.customer_phone),
      name_key: normalizeText(customer.customer_name),
    };
  });

  return {
    records,
    bySourceCustomerId: new Map(records.map((record) => [record.setmore_customer_id, record])),
    byEmail: new Map([...sourceCustomers.values()].map((customer) => [normalizeText(customer.customer_email), records.find((record) => record.setmore_customer_id === customer.setmore_customer_id)])),
    summary: {
      found: records.length,
      matched: records.filter((record) => record.classification === "MATCHED").length,
      new: records.filter((record) => record.classification === "NEW").length,
      ambiguous: records.filter((record) => record.classification === "AMBIGUOUS").length,
      invalid: records.filter((record) => record.classification === "INVALID").length,
    },
  };
}

function mapServices(appointments, existingServices) {
  const activeServices = existingServices.filter((service) => service.is_active);
  const byName = groupBy(activeServices, (service) => normalizeServiceName(service.name));
  const names = [...new Set(appointments.filter((item) => !shouldSkipAppointment(item)).map((appointment) => appointment.service_name).filter(Boolean))].sort();

  const report = names.map((name) => {
    const exact = byName.get(normalizeServiceName(name)) ?? [];
    const alias = SERVICE_ALIASES.get(normalizeText(name));
    const aliasMatches = alias ? byName.get(normalizeServiceName(alias)) ?? [] : [];
    const matches = exact.length ? exact : aliasMatches;
    const creatable = CREATABLE_HISTORICAL_SERVICES.get(normalizeText(name));
    const sourceRows = appointments.filter((appointment) => appointment.service_name === name);
    const costs = [...new Set(sourceRows.map((appointment) => appointment.cost).filter((cost) => Number.isFinite(cost)))];
    const durations = [...new Set(sourceRows.map((appointment) => durationMinutes(appointment.starts_at, appointment.ends_at)).filter((duration) => Number.isFinite(duration) && duration > 0))];
    const canCreate = Boolean(creatable && costs.length === 1 && durations.length === 1);
    const classification = matches.length === 1 ? "MATCHED" : matches.length > 1 ? "AMBIGUOUS" : canCreate ? "NEW_APPROVED" : "NEW_CANDIDATE";
    return {
      setmore_service: name,
      classification,
      rw_service_id: matches.length === 1 ? matches[0].id : null,
      rw_service: matches.length === 1 ? matches[0].name : null,
      confidence: exact.length === 1 ? "exact" : aliasMatches.length === 1 ? "alias" : "none",
      create_service: canCreate ? {
        ...creatable,
        price_cents: Math.round(costs[0] * 100),
        duration_minutes: durations[0],
        buffer_minutes: 0,
      } : null,
      appointment_count: sourceRows.length,
    };
  });

  return {
    report,
    byName: new Map(report.map((item) => [item.setmore_service, item])),
    summary: {
      total: report.length,
      matched: report.filter((item) => item.classification === "MATCHED").length,
      newCandidates: report.filter((item) => item.classification === "NEW_CANDIDATE").length,
      ambiguous: report.filter((item) => item.classification === "AMBIGUOUS").length,
      invalid: 0,
    },
  };
}

function mapBookings(appointments, customerPlan, servicePlan, existingBookings) {
  const existingKeys = new Set(existingBookings.map((booking) => bookingKey(booking.customer_id, booking.service_id, booking.starts_at)));
  const activeStarts = new Map();
  const seenBookingIds = new Set();
  const warnings = [];

  const records = appointments.map((appointment) => {
    if (shouldSkipAppointment(appointment)) {
      return {
        source_booking_id: appointment.booking_id,
        status: "SKIPPED",
        reasons: ["NON_BOOKING_CALENDAR_ENTRY"],
        starts_at: appointment.starts_at,
        ends_at: appointment.ends_at,
        rw_status: appointment.status,
        customer_classification: "SKIPPED",
        service_classification: "SKIPPED",
        duplicate_existing: false,
      };
    }
    const customerMatch = customerPlan.bySourceCustomerId.get(appointment.setmore_customer_id) ?? customerPlan.byEmail.get(normalizeText(appointment.customer_email));
    const serviceMatch = servicePlan.byName.get(appointment.service_name);
    const missingUsableContact = !appointment.customer_email && !appointment.customer_phone;
    if (missingUsableContact || customerMatch?.classification === "INVALID") {
      return {
        source_booking_id: appointment.booking_id,
        status: "SKIPPED",
        reasons: [missingUsableContact ? "CUSTOMER_CONTACT_MISSING" : "CUSTOMER_EMAIL_REQUIRED_FOR_NEW_CUSTOMER"],
        starts_at: appointment.starts_at,
        ends_at: appointment.ends_at,
        rw_status: appointment.status,
        customer_classification: "INVALID",
        service_classification: servicePlan.byName.get(appointment.service_name)?.classification ?? "UNMATCHED",
        duplicate_existing: false,
      };
    }

    const duplicateSourceId = seenBookingIds.has(appointment.booking_id);
    seenBookingIds.add(appointment.booking_id);
    const activeStartKey = `${appointment.starts_at}|${appointment.status}`;
    const activeStartCount = (activeStarts.get(activeStartKey) ?? 0) + 1;
    activeStarts.set(activeStartKey, activeStartCount);
    const duplicateActiveStart = false;
    const valid = Boolean(
      appointment.booking_id
      && appointment.starts_at
      && appointment.ends_at
      && appointment.status
      && customerMatch
      && customerMatch.classification !== "AMBIGUOUS"
      && customerMatch.classification !== "INVALID"
      && ["MATCHED", "NEW_APPROVED"].includes(serviceMatch?.classification)
      && !duplicateSourceId
      && !duplicateActiveStart,
    );

    return {
      source_booking_id: appointment.booking_id,
      status: valid ? "VALID" : "INVALID",
      reasons: [
        !appointment.booking_id ? "MISSING_BOOKING_ID" : null,
        !appointment.starts_at || !appointment.ends_at ? "INVALID_DATETIME" : null,
        !appointment.status ? "UNMATCHED_STATUS" : null,
        !customerMatch ? "CUSTOMER_UNMATCHED" : null,
        customerMatch?.classification === "AMBIGUOUS" ? "CUSTOMER_AMBIGUOUS" : null,
        customerMatch?.classification === "INVALID" ? "CUSTOMER_INVALID" : null,
        !["MATCHED", "NEW_APPROVED"].includes(serviceMatch?.classification) ? "SERVICE_UNMATCHED" : null,
        duplicateSourceId ? "DUPLICATE_SETMORE_BOOKING_ID" : null,
        duplicateActiveStart ? "DUPLICATE_ACTIVE_START" : null,
        appointment.timezone_issue ? "TIMEZONE_PARSE_ERROR" : null,
      ].filter(Boolean),
      starts_at: appointment.starts_at,
      ends_at: appointment.ends_at,
      rw_status: appointment.status,
      customer_classification: customerMatch?.classification ?? "UNMATCHED",
      service_classification: serviceMatch?.classification ?? "UNMATCHED",
      customer: customerMatch,
      service: serviceMatch,
      import_row: appointment,
      duplicate_existing: existingKeys.has(bookingKey(customerMatch?.existing_customer_id, serviceMatch?.rw_service_id, appointment.starts_at)),
    };
  });

  const duplicateActiveStarts = [...activeStarts.entries()].filter(([key, count]) => key.endsWith("|confirmed") && count > 1);
  if (duplicateActiveStarts.length) warnings.push({ code: "DUPLICATE_ACTIVE_STARTS", count: duplicateActiveStarts.length });

  return {
    records,
    warnings,
    summary: {
      found: records.length,
      valid: records.filter((record) => record.status === "VALID").length,
      skipped: records.filter((record) => record.status === "SKIPPED").length,
      invalid: records.filter((record) => record.status === "INVALID").length,
      duplicate: records.filter((record) => record.reasons.includes("DUPLICATE_SETMORE_BOOKING_ID") || record.reasons.includes("DUPLICATE_ACTIVE_START")).length,
      unmatchedCustomers: records.filter((record) => record.reasons.includes("CUSTOMER_UNMATCHED")).length,
      unmatchedServices: records.filter((record) => record.reasons.includes("SERVICE_UNMATCHED")).length,
      invalidStatuses: records.filter((record) => record.reasons.includes("UNMATCHED_STATUS")).length,
      timezoneIssues: records.filter((record) => record.reasons.includes("TIMEZONE_PARSE_ERROR")).length,
      potentialConflicts: records.filter((record) => record.duplicate_existing).length,
    },
  };
}

function mapReviews(reviews, db, schema) {
  const customersByName = groupBy(db.customers, (customer) => normalizeText(customer.full_name));
  const existingReviewFingerprints = new Set(db.reviews.map((review) => review.migration_fingerprint).filter(Boolean));
  const warnings = [];
  const records = reviews.map((review) => {
    const customerMatches = customersByName.get(normalizeText(review.name)) ?? [];
    const validShape = review.rating >= 1 && review.rating <= 5 && review.body.length >= 10;
    const reasons = [
      !validShape ? "INVALID_REVIEW_SHAPE" : null,
      customerMatches.length > 1 ? "CUSTOMER_AMBIGUOUS" : null,
      !schema.historicalReviews ? "HISTORICAL_REVIEW_SCHEMA_MISSING" : null,
      existingReviewFingerprints.has(review.fingerprint) ? "DUPLICATE_EXISTING_REVIEW" : null,
    ].filter(Boolean);
    return {
      source_id: review.source_id,
      status: reasons.length === 0 ? "VALID" : "INVALID",
      reasons,
      rating: review.rating,
      period: review.period,
      historical_author_name: review.name,
      body: review.body,
      migration_fingerprint: review.fingerprint,
      customer_match_count: customerMatches.length,
      booking_match_count: 0,
    };
  });

  if (records.length && !schema.historicalReviews) {
    warnings.push({
      code: "HISTORICAL_REVIEW_SCHEMA_REQUIRED",
      message: "Review exports contain name/rating/body/period only; apply the historical review schema migration before import.",
    });
  }

  return {
    records,
    warnings,
    summary: {
      found: records.length,
      valid: records.filter((record) => record.status === "VALID").length,
      invalid: records.filter((record) => record.reasons.includes("INVALID_REVIEW_SHAPE")).length,
      skipped: records.filter((record) => record.status !== "VALID").length,
      matched: records.filter((record) => record.status === "VALID").length,
      unmatched: records.filter((record) => record.status !== "VALID").length,
      customerMatches: records.filter((record) => record.customer_match_count === 1).length,
      bookingMatches: 0,
      ambiguousMatches: records.filter((record) => record.customer_match_count > 1).length,
    },
  };
}

function classifyExistingData(db) {
  return {
    existingTestLegacyBookingsIdentified: db.bookings.filter((booking) => ["superseded", "cancelled"].includes(booking.status) && booking.source === "online").length,
    existingRealBookingsPreserved: db.bookings.filter((booking) => booking.status === "confirmed").length,
    existingReviewsIdentified: db.reviews.length,
    changedRecords: 0,
    note: "Dry-run only. No existing bookings, customers, services, payments, or reviews were modified.",
  };
}

function collectBlockers({ schema, servicePlan, bookingPlan, reviewPlan }) {
  return [
    !schema.setmoreImportSource || !schema.historicalReviews || !schema.migrationImportRecords ? { code: "SCHEMA_MIGRATIONS_NOT_APPLIED", message: "Apply historical Setmore import support migrations before production import." } : null,
    servicePlan.report.some((item) => !["MATCHED", "NEW_APPROVED"].includes(item.classification)) ? { code: "UNMATCHED_SERVICES", message: "Some Setmore services are not safely mapped or approved for creation." } : null,
    schema.historicalReviews && reviewPlan.records.some((record) => record.reasons.includes("CUSTOMER_AMBIGUOUS")) ? { code: "AMBIGUOUS_HISTORICAL_REVIEW_AUTHORS", message: "Some historical review authors match multiple customers." } : null,
  ].filter(Boolean);
}

function shouldSkipAppointment(appointment) {
  return appointment.status === "cancelled" && SKIPPED_NON_BOOKING_SERVICES.has(normalizeText(appointment.service_name));
}

function durationMinutes(startsAt, endsAt) {
  return Math.round((new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 60000);
}

function parseAmsterdamDateRange(dateValue, rangeValue) {
  const dateMatch = dateValue.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
  const timeMatch = rangeValue.match(/^(\d{1,2}):(\d{2})\s*([AP]M)\s*-\s*(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (!dateMatch || !timeMatch) return { startsAt: null, endsAt: null, error: "UNPARSEABLE_DATE_RANGE" };

  const [, day, monthText, year] = dateMatch;
  const month = monthNumber(monthText);
  if (month === 0) return { startsAt: null, endsAt: null, error: "UNPARSEABLE_MONTH" };

  const startHour = to24Hour(Number(timeMatch[1]), timeMatch[3]);
  const endHour = to24Hour(Number(timeMatch[4]), timeMatch[6]);
  const startsAt = zonedLocalToUtcIso(Number(year), month, Number(day), startHour, Number(timeMatch[2]), TIME_ZONE);
  const endsAt = zonedLocalToUtcIso(Number(year), month, Number(day), endHour, Number(timeMatch[5]), TIME_ZONE);
  return { startsAt, endsAt, error: null };
}

function zonedLocalToUtcIso(year, month, day, hour, minute, timeZone) {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date(utcGuess)).map((part) => [part.type, part.value]));
  const observedAsUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return new Date(utcGuess - (observedAsUtc - utcGuess)).toISOString();
}

function monthNumber(value) {
  return ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(value.toLowerCase()) + 1;
}

function to24Hour(hour, meridiem) {
  const normalized = meridiem.toUpperCase();
  if (normalized === "AM") return hour === 12 ? 0 : hour;
  return hour === 12 ? 12 : hour + 12;
}

function normalizeServiceName(value) {
  return normalizeText(value).replace(/\s*([()/+-])\s*/g, "$1");
}

function string(value) {
  return String(value ?? "").trim();
}

function groupBy(values, keyFn) {
  const map = new Map();
  for (const value of values) {
    const key = keyFn(value);
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(value);
  }
  return map;
}

function countBy(values, keyOrFn) {
  const counts = {};
  for (const value of values) {
    const key = typeof keyOrFn === "function" ? keyOrFn(value) : value[keyOrFn];
    counts[key ?? ""] = (counts[key ?? ""] ?? 0) + 1;
  }
  return counts;
}

function bookingKey(customerId, serviceId, startsAt) {
  return `${customerId ?? ""}|${serviceId ?? ""}|${startsAt ?? ""}`;
}

function reviewFingerprint(row) {
  return `${normalizeText(row.naam)}|${row.rating ?? ""}|${normalizeText(row.review)}`;
}
