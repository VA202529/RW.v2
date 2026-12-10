import { adminMailAction } from "../_shared/admin-mail-action.ts";
import { Resend } from "npm:resend@4.1.2";
import { renderEmailHtml } from "../_shared/emails/layout.tsx";
import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { announcement } from "../_shared/emails/announcement.tsx";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  if (req.method !== "POST") return json({ code: "METHOD_NOT_ALLOWED" }, 405, { Allow: "POST, OPTIONS" }, req);
  const userId = await requireAdmin(req);
  if (!userId) return json({ code: "FORBIDDEN" }, 403, {}, req);
  try {
    const input = await req.json().catch(() => null);
    const action = adminMailAction(input, "broadcast");
    if (!action) return json({ code: "INVALID_ACTION" }, 400, {}, req);
    if (action === "send") {
      const authorizedSenders = (Deno.env.get("RW_BROADCAST_SEND_ADMIN_IDS") ?? "").split(",").map((id) => id.trim());
      if (!authorizedSenders.includes(userId)) return json({ code: "BROADCAST_SEND_FORBIDDEN" }, 403, {}, req);
    }
    const { title, body } = input;
    if (typeof title !== "string" || !title.trim() || typeof body !== "string" || !body.trim()) {
      return json({ code: "INVALID_MESSAGE" }, 400, {}, req);
    }
    const rendered = announcement({ title, body });
    if (action === "test") {
      const to = Deno.env.get("RW_BROADCAST_TEST_EMAIL")?.trim();
      const from = Deno.env.get("RESEND_FROM_EMAIL");
      const key = Deno.env.get("RESEND_API_KEY");
      if (!from || !key || !to || !/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(to)) {
        return json({ code: "MISSING_TEST_EMAIL_CONFIG" }, 409, {}, req);
      }
      const html = renderEmailHtml(rendered.html);
      const { error } = await new Resend(key).emails.send({
        from, to: [to], subject: "[TEST] " + rendered.subject, html, text: rendered.text,
      });
      return error
        ? json({ code: "TEST_EMAIL_FAILED" }, 502, {}, req)
        : json({ sent: 1, failed: 0, test: true }, 200, {}, req);
    }
    const supabase = serviceClient();
    if (action === "preview") {
      const { count, error } = await supabase.from("notification_prefs")
        .select("customer_id,customers!inner(id)", { count: "exact", head: true })
        .eq("marketing_email_opt_in", true)
        .is("customers.anonymized_at", null);
      if (error || count === null) return json({ code: "RECIPIENT_COUNT_UNAVAILABLE" }, 502, {}, req);
      return json({
        status: 200,
        can_send: count > 0,
        channel: "email",
        audience: "marketing_email_opt_in",
        recipient_count: count,
        excluded_recipients: "unknown",
        message_preview: {
          subject: rendered.subject,
          text: rendered.text,
          title,
          body,
        },
        warnings: count ? [] : ["NO_RECIPIENTS"],
        side_effects_on_preview: {
          broadcast_sent: false,
          message_log_written: false,
          customer_communication_sent: false,
        },
      }, 200, {}, req);
    }
    const { data: prepared, error } = await supabase.rpc("wp3_broadcast_recipients", {
      p_auth_user_id: userId,
      p_title: title,
      p_body: body,
    });
    if (error) throw error;
    if (!prepared || prepared.status !== 200 || !Array.isArray(prepared.recipients)) {
      return json({ code: "INVALID_RECIPIENT_RESPONSE" }, 502, {}, req);
    }
    const recipients = prepared.recipients;
    const from = Deno.env.get("RESEND_FROM_EMAIL");
    const key = Deno.env.get("RESEND_API_KEY");
    if (!from || !key) return json({ code: "MISSING_EMAIL_CONFIG" }, 500, {}, req);
    const html = renderEmailHtml(rendered.html);
    const resend = new Resend(key);
    const { data, error: sendError } = recipients.length
      ? await resend.batch.send(recipients.map((r: any) => ({ from, to: [r.email], subject: rendered.subject, html, text: rendered.text })))
      : { data: { data: [] }, error: null };
    const results = recipients.map((r: any, index: number) => ({
      customer_id: r.customer_id,
      provider_message_id: data?.data[index]?.id ?? null,
      status: sendError ? "failed" : "sent",
    }));
    await supabase.rpc("wp3_log_broadcast", { p_auth_user_id: userId, p_template: "announcement", p_results: results });
    return json({ sent: sendError ? 0 : recipients.length, failed: sendError ? recipients.length : 0 }, 200, {}, req);
  } catch (error) {
    console.error(error);
    return json({ code: "SERVER_ERROR" }, 500, {}, req);
  }
});
