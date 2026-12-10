import { requireInternal } from "../_shared/auth.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { sendTransactionalEmail } from "../_shared/email.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  if (!requireInternal(req)) return json({ code: "FORBIDDEN" }, 403);
  try {
    const { kind } = await req.json();
    if (kind === "booking_reminders") return await sendConfiguredReminders();
    if (kind !== "review_request") return json({ code: "INVALID_JOB_KIND" }, 400);
    const { data, error } = await serviceClient().rpc("wp2_due_emails", { p_kind: kind });
    if (error) throw error;
    const supabase = serviceClient();
    for (const item of data ?? []) {
      if (item.template === "review_request") {
        const rawToken = crypto.randomUUID();
        const { data: prepared, error: prepareError } = await supabase.rpc("wp5_prepare_review_request", {
          p_booking_id: item.booking_id,
          p_raw_token: rawToken,
        });
        if (prepareError) throw prepareError;
        if (prepared?.status !== 200) continue;
        item.review_token = rawToken;
      }
      await sendTransactionalEmail({
        template: item.template,
        to: item.to,
        customer_id: item.customer_id,
        booking_id: item.booking_id,
        data: item,
      });
    }
    return json({ status: 200, count: data?.length ?? 0 });
  } catch (error) {
    console.error(error);
    return json({ code: "SERVER_ERROR" }, 500);
  }
});

async function sendConfiguredReminders() {
  const supabase = serviceClient();
  const { data: claims, error } = await supabase.rpc("rwcutzz_claim_booking_reminders");
  if (error) throw error;
  const counts = { sent: 0, skipped: 0, retry: 0 };
  for (const claim of claims ?? []) {
    try {
      const { data: item, error: validationError } = await supabase.rpc("rwcutzz_get_claimed_reminder", {
        p_id: claim.id, p_attempt: claim.attempts,
      });
      if (validationError) throw validationError;
      if (!item) {
        counts.skipped++;
        continue;
      }
      const result = await sendTransactionalEmail({
        template: "booking_reminder",
        to: item.to,
        customer_id: item.customer_id,
        booking_id: item.booking_id,
        idempotency_key: `booking-reminder/${claim.id}`,
        data: item,
      });
      if (!result.ok) {
        counts.retry++;
        continue;
      }
      const { error: saveError } = await supabase.from("booking_reminder_outbox")
        .update({ sent_at: new Date().toISOString() }).eq("id", claim.id).eq("attempts", claim.attempts);
      if (saveError) throw saveError;
      counts.sent++;
    } catch (error) {
      counts.retry++;
      console.error("Reminder delivery could not complete", error instanceof Error ? error.name : "database");
    }
  }
  return json({ status: 200, ...counts });
}
