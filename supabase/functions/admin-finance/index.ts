import { feeDraft, financePeriod } from "../_shared/finance-period.ts";
import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, noStoreJson } from "../_shared/http.ts";
import { getMollieAccessToken } from "../_shared/mollie-access.ts";
import { mollieBearerRequest } from "../_shared/mollie.ts";
import { readSettlement } from "../_shared/mollie-settlements.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  if (req.method !== "POST") return noStoreJson({ code: "METHOD_NOT_ALLOWED" }, 405, req);
  const userId = await requireAdmin(req);
  if (!userId) return noStoreJson({ code: "FORBIDDEN" }, 403, req);
  const input = await req.json().catch(() => null);
  const supabase = serviceClient();

  try {
    if (input?.action === "sync_settlement" && typeof input.id === "string" && /^stl_[a-z0-9]+$/i.test(input.id)) {
      const token = await getMollieAccessToken(supabase);
      const settlement = await readSettlement(input.id, (path) => mollieBearerRequest(path, token));
      const ids = settlement.payments.map((p) => p.id);
      let matched = 0;
      let bookingDeposits = 0;
      for (let i = 0; i < ids.length; i += 100) {
        const { data: rows, error } = await supabase.from("payments")
          .select("booking_id,mollie_payment_id,amount_cents")
          .eq("payment_provider", "mollie").eq("payment_mode", "live").in("mollie_payment_id", ids.slice(i, i + 100));
        if (error) throw error;
        for (const row of rows ?? []) {
          if (!row.booking_id) continue;
          bookingDeposits += row.amount_cents * 100;
          matched++;
        }
      }
      const data = { ...settlement, booking_deposit_units: bookingDeposits, booking_payment_match_count: matched };
      const { error } = await supabase.from("mollie_settlement_snapshots").upsert({
        id: settlement.id, status: settlement.status, settled_at: settlement.settled_at, collected_at: new Date().toISOString(), data,
      });
      if (error) throw error;
      return noStoreJson({ settlement: data }, 200, req);
    }

    if (input?.action === "monthly_overview") {
      const period = financePeriod("month", input.from);
      const offset = input.offset ?? 0;
      if (!period || !Number.isSafeInteger(offset) || offset < 0 || offset > 2147483547) {
        return noStoreJson({ code: "INVALID_PERIOD_OR_OFFSET" }, 400, req);
      }
      const { data, error } = await supabase.rpc("rwcutzz_monthly_financial_overview", {
        p_from: period.from, p_to: period.to, p_offset: offset,
      });
      if (error || !data) throw error ?? Error("MISSING_MONTHLY_OVERVIEW");
      return noStoreJson({ period, overview: data }, 200, req);
    }

    if (input?.action === "weekly_fee_statement" || input?.action === "monthly_fee_draft") {
      const weekly = input.action === "weekly_fee_statement";
      const period = financePeriod(weekly ? "week" : "month", input.from);
      if (!period || (weekly && input.correction !== undefined)) {
        return noStoreJson({ code: "INVALID_PERIOD_OR_CORRECTION" }, 400, req);
      }
      const { data, error } = await supabase.rpc("rwcutzz_settled_fee_statement", { p_from: period.from, p_to: period.to });
      if (error || !data) throw error ?? Error("MISSING_FEE_STATEMENT");
      const draft = feeDraft(period, data, input.correction);
      if (!draft) return noStoreJson({ code: "INVALID_CORRECTION" }, 400, req);
      return noStoreJson({ draft }, 200, req);
    }

    if (input?.action === "settlement_history") {
      const offset = input.offset ?? 0;
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > 2147483597) {
        return noStoreJson({ code: "INVALID_OFFSET" }, 400, req);
      }
      const { data, error } = await supabase.from("mollie_settlement_snapshots")
        .select("id,status,settled_at,collected_at,data").order("settled_at", { ascending: false, nullsFirst: false })
        .order("id").range(offset, offset + 49);
      if (error) throw error;
      return noStoreJson({ settlements: data, next_offset: data.length === 50 ? offset + 50 : null }, 200, req);
    }
    return noStoreJson({ code: "INVALID_ACTION" }, 400, req);
  } catch (error) {
    console.error("admin-finance request failed", error instanceof Error ? error.name : "database");
    return noStoreJson({ code: "FINANCE_DATA_UNAVAILABLE" }, 502, req);
  }
});
