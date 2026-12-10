export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function financePeriod(kind: "week" | "month", from: unknown) {
  if (!isDateKey(from)) return null;
  const end = new Date(from);
  if (kind === "week") {
    if (end.getUTCDay() !== 1) return null;
    end.setUTCDate(end.getUTCDate() + 7);
  } else {
    if (end.getUTCDate() !== 1) return null;
    end.setUTCMonth(end.getUTCMonth() + 1);
  }
  return { from, to: end.toISOString().slice(0, 10) };
}

export function feeDraft(period: { from: string; to: string }, data: Record<string, unknown>, correction?: {
  reference: string; note: string; amount_units: number;
}) {
  const validCorrection = correction &&
    /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(correction.reference) &&
    typeof correction.note === "string" && correction.note.trim().length > 0 && correction.note.length <= 240 &&
    Number.isSafeInteger(correction.amount_units) && correction.amount_units !== 0 &&
    Math.abs(correction.amount_units) <= 1000000000;
  if (correction !== undefined && (!validCorrection || !Array.isArray(data.payment_ids) ||
      !data.payment_ids.includes(correction.reference))) return null;

  return {
    id: `concept-${period.from}${correction ? "-" + correction.reference : ""}`,
    state: "draft",
    kind: correction ? correction.amount_units < 0 ? "credit_document" : "correction_document" : "fee_statement",
    period,
    source: data,
    correction: correction ?? null,
    legal_details_approved: false,
    amount_due_units: null,
  };
}
