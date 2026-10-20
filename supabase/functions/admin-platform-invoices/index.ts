import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, noStoreJson } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  const userId = await requireAdmin(req);
  if (!userId) return noStoreJson({ code: "FORBIDDEN" }, 403, req);

  try {
    const body = await req.json().catch(() => ({}));
    const limit = Number.isInteger(body?.limit) ? Math.min(Math.max(body.limit, 1), 36) : 24;
    const { data, error } = await serviceClient()
      .from("platform_invoices")
      .select("id,period_start,period_end,payment_mode,total_fee_cents,total_deposits_ex_vat,platform_fee_ex_vat,vat_amount,total_inc_vat,status,created_at,stripe_invoice_id")
      .eq("payment_mode", "live")
      .order("period_start", { ascending: false })
      .limit(limit);

    if (error) throw error;

    return noStoreJson({
      status: 200,
      invoices: data ?? [],
      pdf_supported: false,
      invoice_number_supported: false,
    }, 200, req);
  } catch (error) {
    console.error("admin-platform-invoices failed", error);
    return noStoreJson({ status: 500, code: "SERVER_ERROR" }, 500, req);
  }
});
