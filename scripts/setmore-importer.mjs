const STATUS_MAP = new Map([
  ["confirmed", "confirmed"],
  ["booked", "confirmed"],
  ["scheduled", "confirmed"],
  ["completed", "completed"],
  ["done", "completed"],
  ["cancelled", "cancelled"],
  ["canceled", "cancelled"],
  ["no show", "no_show"],
  ["no-show", "no_show"],
]);

const FIELD_ALIASES = {
  external_id: ["booking id", "appointment id", "id", "setmore id"],
  customer_name: ["customer name", "client name", "name"],
  customer_email: ["customer email", "email", "client email"],
  customer_phone: ["customer phone", "phone", "mobile", "telephone"],
  service_name: ["service", "service name", "appointment type"],
  staff_name: ["staff", "staff name", "provider", "barber"],
  date: ["date", "appointment date", "start date"],
  start_time: ["start time", "time", "appointment time"],
  end_time: ["end time"],
  starts_at: ["starts at", "start", "start datetime", "appointment start"],
  ends_at: ["ends at", "end", "end datetime", "appointment end"],
  status: ["status", "appointment status"],
  notes: ["notes", "note", "description"],
};

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (quoted && char === '"' && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && char === ",") {
      row.push(cell);
      cell = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  if (rows.length === 0) return [];

  const headers = rows[0].map((header) => header.trim());
  return rows.slice(1).map((values) =>
    Object.fromEntries(headers.map((header, index) => [header, values[index]?.trim() ?? ""])),
  );
}

export function buildSetmoreImportPlan({ csvText, services = [], existingBookings = [] }) {
  const rows = parseCsv(csvText);
  const serviceByName = new Map(services.map((service) => [normalizeKey(service.name), service]));
  const seenExternalIds = new Set();
  const seenBookingKeys = new Set();
  const errors = [];
  const warnings = [];
  const customersByEmail = new Map();
  const bookings = [];

  rows.forEach((row, index) => {
    const line = index + 2;
    const normalized = normalizeRow(row);
    const startsAt = parseSetmoreDateTime(normalized.starts_at, normalized.date, normalized.start_time);
    const endsAt = parseSetmoreDateTime(normalized.ends_at, normalized.date, normalized.end_time);
    const status = mapStatus(normalized.status);
    const service = serviceByName.get(normalizeKey(normalized.service_name));
    const email = normalized.customer_email.toLowerCase();

    if (!normalized.customer_name) errors.push({ line, code: "CUSTOMER_NAME_REQUIRED" });
    if (!email) errors.push({ line, code: "CUSTOMER_EMAIL_REQUIRED" });
    if (!normalized.service_name) errors.push({ line, code: "SERVICE_REQUIRED" });
    if (!startsAt) errors.push({ line, code: "START_TIME_REQUIRED" });
    if (normalized.service_name && !service) {
      warnings.push({ line, code: "SERVICE_NOT_MATCHED", value: normalized.service_name });
    }

    if (normalized.external_id) {
      if (seenExternalIds.has(normalized.external_id)) errors.push({ line, code: "DUPLICATE_SETMORE_ID", value: normalized.external_id });
      seenExternalIds.add(normalized.external_id);
    }

    const bookingKey = `${email}|${normalizeKey(normalized.service_name)}|${startsAt ?? ""}`;
    if (seenBookingKeys.has(bookingKey)) errors.push({ line, code: "DUPLICATE_BOOKING_IN_FILE" });
    seenBookingKeys.add(bookingKey);

    const exists = existingBookings.some((booking) =>
      normalizeKey(booking.customer_email ?? "") === normalizeKey(email)
      && normalizeKey(booking.service_name ?? "") === normalizeKey(normalized.service_name)
      && new Date(booking.starts_at).toISOString() === startsAt,
    );
    if (exists) warnings.push({ line, code: "BOOKING_ALREADY_EXISTS" });

    if (email && !customersByEmail.has(email)) {
      customersByEmail.set(email, {
        full_name: normalized.customer_name,
        email,
        phone_e164: normalized.customer_phone || null,
      });
    }

    bookings.push({
      external_id: normalized.external_id || null,
      customer_email: email,
      customer_name: normalized.customer_name,
      customer_phone: normalized.customer_phone || null,
      service_id: service?.id ?? null,
      service_name: normalized.service_name,
      staff_name: normalized.staff_name || null,
      starts_at: startsAt,
      ends_at: endsAt,
      status,
      source: "setmore",
      notes: normalized.notes || null,
      duplicate_existing: exists,
    });
  });

  return {
    status: errors.length === 0 ? "ready" : "blocked",
    summary: {
      rows: rows.length,
      customers: customersByEmail.size,
      bookings: bookings.length,
      unmatched_services: warnings.filter((warning) => warning.code === "SERVICE_NOT_MATCHED").length,
      duplicate_existing: warnings.filter((warning) => warning.code === "BOOKING_ALREADY_EXISTS").length,
      errors: errors.length,
    },
    customers: [...customersByEmail.values()],
    bookings,
    warnings,
    errors,
  };
}

function normalizeRow(row) {
  return Object.fromEntries(
    Object.entries(FIELD_ALIASES).map(([field, aliases]) => [field, getField(row, aliases)]),
  );
}

function getField(row, aliases) {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const found = entries.find(([key]) => normalizeKey(key) === normalizeKey(alias));
    if (found) return found[1].trim();
  }
  return "";
}

function normalizeKey(value) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function mapStatus(value) {
  return STATUS_MAP.get(normalizeKey(value)) ?? "confirmed";
}

function parseSetmoreDateTime(value, date, time) {
  const raw = value || [date, time].filter(Boolean).join(" ");
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}
