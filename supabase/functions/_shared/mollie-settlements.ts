type Amount = { currency: string; value: string };
type Entry = { id: string; amount: Amount; applicationFee?: { amount?: Amount } | null };
type Line = { amountGross: Amount };

type Settlement = {
  id: string;
  status: string;
  settledAt: string | null;
  reference?: string | null;
  amount: Amount;
  periods: Record<string, Record<string, { costs?: Line[] }>> | [];
};
type Page = {
  _embedded: Record<string, Entry[]>;
  _links: { next?: { href: string } | null };
};
type ReadProvider = <T>(path: string) => Promise<T>;

export function euroUnits(amount: Amount) {
  if (amount?.currency !== "EUR" || !/^-?\d+(?:\.\d{1,4})?$/.test(amount.value)) throw Error("INVALID_SETTLEMENT_AMOUNT");
  const [whole, fraction = ""] = amount.value.replace(/^-/, "").split(".");
  const value = Number(whole) * 10000 + Number(fraction.padEnd(4, "0"));
  if (!Number.isSafeInteger(value)) throw Error("INVALID_SETTLEMENT_AMOUNT");
  return amount.value.startsWith("-") ? -value : value;
}

async function listEntries(read: ReadProvider, path: string, collection: string) {
  const entries = new Map<string, Entry>();
  const visited = new Set<string>();
  let next: string | null = path + "?limit=250";
  while (next !== null) {
    if (visited.has(next) || visited.size >= 100) throw Error("INVALID_SETTLEMENT_PAGINATION");
    visited.add(next);
    const page: Page = await read<Page>(next);
    if (!Array.isArray(page?._embedded?.[collection])) throw Error("INVALID_SETTLEMENT_PAGE");
    for (const entry of page._embedded[collection]) {
      if (!entry?.id) throw Error("INVALID_SETTLEMENT_ENTRY");
      if (entries.has(entry.id)) throw Error("OVERLAPPING_SETTLEMENT_PAGINATION");
      entries.set(entry.id, entry);
    }
    const href: string | undefined = page._links?.next?.href;
    if (!href) break;
    const url = new URL(href);
    if (url.origin !== "https://api.mollie.com" || url.pathname !== "/v2" + path || url.username || url.password) {
      throw Error("INVALID_SETTLEMENT_CURSOR");
    }
    next = path + url.search;
  }
  return [...entries.values()];
}

export async function readSettlement(id: string, read: ReadProvider) {
  if (!/^stl_[a-z0-9]+$/i.test(id)) throw Error("INVALID_SETTLEMENT_ID");
  const path = "/settlements/" + id;
  const [settlement, payments, refunds, chargebacks] = await Promise.all([
    read<Settlement>(path),
    listEntries(read, path + "/payments", "payments"),
    listEntries(read, path + "/refunds", "refunds"),
    listEntries(read, path + "/chargebacks", "chargebacks"),
  ]);
  if (settlement.id !== id || !settlement.status || !settlement.periods) throw Error("INVALID_SETTLEMENT");
  if (settlement.settledAt && !Number.isFinite(Date.parse(settlement.settledAt))) throw Error("INVALID_SETTLEMENT_DATE");
  const paymentRows = payments.map((payment) => ({
    id: payment.id,
    amount_units: euroUnits(payment.amount),
    application_fee_units: payment.applicationFee === null ? 0
      : payment.applicationFee?.amount ? euroUnits(payment.applicationFee.amount) : null,
  }));
  const gross = paymentRows.reduce((sum, payment) => sum + payment.amount_units, 0);
  const fees = paymentRows.reduce((sum, payment) => sum + (payment.application_fee_units ?? 0), 0);
  const costs = Object.values(settlement.periods).reduce((total, year) => total +
    Object.values(year).flatMap((month) => month.costs ?? []).reduce((sum, cost) => sum + euroUnits(cost.amountGross), 0), 0);
  const refund = refunds.reduce((sum, item) => sum + Math.abs(euroUnits(item.amount)), 0);
  const chargeback = chargebacks.reduce((sum, item) => sum + Math.abs(euroUnits(item.amount)), 0);
  const payout = euroUnits(settlement.amount);
  return {
    id, status: settlement.status, provider_reference: settlement.reference ?? null, settled_at: settlement.settledAt ?? null,
    gross_units: gross, refund_units: refund, chargeback_units: chargeback, mollie_cost_units: costs,
    application_fee_units: fees, application_fee_unknown_count: paymentRows.filter((p) => p.application_fee_units === null).length,
    payout_units: payout, unexplained_units: payout - (gross - fees - costs - refund - chargeback),
    payments: paymentRows,
  };
}
