import { requireInternal } from "../_shared/auth.ts";
import { sendOwnerFailureAlertOnce } from "../_shared/email.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { processMolliePaymentById } from "../_shared/mollie-finalize.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  if (!requireInternal(req)) return json({ code: "FORBIDDEN" }, 403);

  const supabase = serviceClient();
  const results = {
    checked: 0,
    recovered: 0,
    review_required: 0,
    pending: 0,
    failed: 0,
    errors: 0,
  };

  try {
    const { data: candidates, error } = await supabase.rpc("wp_mollie_reconciliation_candidates", {
      p_min_age: "15 minutes",
      p_limit: 25,
    });
    if (error) throw error;

    for (const candidate of candidates ?? []) {
      const paymentId = candidate?.mollie_payment_id;
      if (typeof paymentId !== "string") continue;
      results.checked += 1;
      try {
        const result = await processMolliePaymentById(supabase, paymentId);
        if (result.action === "confirmed" || result.action === "already_confirmed") {
          results.recovered += 1;
          await sendOwnerFailureAlertOnce({
            key: `mollie_reconciliation_recovered:${paymentId}`,
            title: "Mollie reconciliation recovered a stuck payment",
            severity: "P1",
            details: {
              mollie_payment_id: paymentId,
              booking_id: result.bookingId ?? null,
              action: result.action,
            },
            dedupeMinutes: 1440,
          });
        }
        else if (result.action === "refund_required") results.review_required += 1;
        else if (result.action === "pending") results.pending += 1;
        else if (result.action === "failed") results.failed += 1;
      } catch (error) {
        results.errors += 1;
        console.error("[mollie-reconcile] payment failed", { payment_id: paymentId, error: String(error) });
      }
    }

    if (results.errors > 0) {
      await sendOwnerFailureAlertOnce({
        key: "mollie_reconciliation_failed",
        title: "Mollie reconciliation failed for one or more payments",
        severity: "P1",
        details: {
          checked: results.checked,
          errors: results.errors,
        },
        dedupeMinutes: 60,
      });
    }

    return json({ status: 200, ...results });
  } catch (error) {
    console.error("[mollie-reconcile] failed", error);
    await sendOwnerFailureAlertOnce({
      key: "mollie_reconciliation_batch_failed",
      title: "Mollie reconciliation batch failed",
      severity: "P1",
      details: { reason: "batch_failed" },
      dedupeMinutes: 60,
    });
    return json({ code: "SERVER_ERROR" }, 500);
  }
});
