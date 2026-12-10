import { booking_reminder } from "./emails/booking_reminder.tsx";
import { Resend } from "npm:resend@4.1.2";
import { renderToStaticMarkup } from "npm:react-dom@18.3.1/server";
import { serviceClient } from "./supabase.ts";
import { booking_confirmation } from "./emails/booking_confirmation.tsx";
import { booking_reminder_48h } from "./emails/booking_reminder_48h.tsx";
import { booking_reminder_3h } from "./emails/booking_reminder_3h.tsx";
import { booking_cancelled } from "./emails/booking_cancelled.tsx";
import { booking_rescheduled } from "./emails/booking_rescheduled.tsx";
import { magic_link } from "./emails/magic_link.tsx";
import { review_request } from "./emails/review_request.tsx";
import { conflict_refund } from "./emails/conflict_refund.tsx";
import { order_confirmation } from "./emails/order_confirmation.tsx";
import { order_ready } from "./emails/order_ready.tsx";
import { announcement } from "./emails/announcement.tsx";
import { platform_invoice } from "./emails/platform_invoice.tsx";
import { order_cancelled } from "./emails/order_cancelled.tsx";
import { monthly_invoice } from "./emails/monthly_invoice.tsx";
import { admin_booking_notification } from "./emails/admin_booking_notification.tsx";
import { owner_failure_alert } from "./emails/owner_failure_alert.tsx";

const templates: Record<string, (data: Record<string, any>) => any> = {
  booking_confirmation,
  booking_reminder_48h,
  booking_reminder,
  booking_reminder_3h,
  booking_cancelled,
  booking_rescheduled,
  magic_link,
  review_request,
  conflict_refund,
  order_confirmation,
  order_ready,
  announcement,
  platform_invoice,
  order_cancelled,
  monthly_invoice,
  admin_booking_notification,
  owner_failure_alert,
};

export async function sendTransactionalEmail(input: {
  template: string;
  to: string | null;
  data?: Record<string, any>;
  customer_id?: string;
  booking_id?: string;
  order_id?: string;
  idempotency_key?: string;
}) {
  if (!input.to?.trim()) return { ok: true, skipped: true, reason: "no_recipient" };
  const supabase = serviceClient();
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  const publicSiteUrl = Deno.env.get("PUBLIC_SITE_URL") ?? "http://localhost:5173";
  const factory = templates[input.template];
  if (!factory || !apiKey || !from) {
    await logMessage(supabase, input, "failed");
    return { ok: false, error: "missing_email_config" };
  }

  const rendered = factory({ ...(input.data ?? {}), public_site_url: publicSiteUrl });
  const html = renderEmailHtml(rendered.html);
  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send({
    from,
    to: [input.to],
    subject: rendered.subject,
    html,
    text: rendered.text,
    attachments: rendered.attachments,
  }, input.idempotency_key ? { idempotencyKey: input.idempotency_key } : undefined);

  if (error) {
    console.error(error);
    await logMessage(supabase, input, "failed");
    if (input.template === "booking_confirmation") {
      await sendOwnerFailureAlertOnce({
        key: `booking_confirmation_email_failed:${input.booking_id ?? input.data?.booking_id ?? "unknown"}`,
        title: "Booking confirmation email failed",
        severity: "P1",
        details: {
          template: input.template,
          booking_id: input.booking_id ?? input.data?.booking_id ?? null,
          customer_id: input.customer_id ?? input.data?.customer_id ?? null,
        },
      });
    }
    return { ok: false, error };
  }

  await logMessage(supabase, input, "sent", data?.id);
  return { ok: true, id: data?.id };
}

export async function sendTransactionalEmailOnce(input: {
  template: string;
  to: string | null;
  data?: Record<string, any>;
  customer_id?: string;
  booking_id?: string;
  order_id?: string;
}) {
  const supabase = serviceClient();
  if (!input.to?.trim()) return { ok: true, skipped: true, reason: "no_recipient" };
  let query = supabase
    .from("message_log")
    .select("id")
    .eq("channel", "email")
    .eq("template", input.template)
    .in("status", ["queued", "sent", "delivered", "read"]);

  if (input.booking_id ?? input.data?.booking_id) {
    query = query.eq("booking_id", input.booking_id ?? input.data?.booking_id);
  } else if (input.order_id ?? input.data?.order_id) {
    query = query.eq("order_id", input.order_id ?? input.data?.order_id);
  } else {
    query = query.eq("customer_id", input.customer_id ?? input.data?.customer_id);
  }

  const { data } = await query.limit(1);
  if ((data ?? []).length > 0) return { ok: true, skipped: true };
  return sendTransactionalEmail(input);
}

export async function sendAdminBookingNotificationOnce(data: Record<string, any>) {
  if (!data?.booking_id || !data?.customer_id) return { ok: false, error: "missing_booking_notification_data" };
  try {
    const result = await sendTransactionalEmailOnce({
      template: "admin_booking_notification",
      to: "dgrbeats.1@gmail.com",
      customer_id: data.customer_id,
      booking_id: data.booking_id,
      data,
    });
    if (!result.ok) {
      await sendOwnerFailureAlertOnce({
        key: `admin_booking_confirmation_failed:${data.booking_id}`,
        title: "Admin booking confirmation email failed",
        severity: "P1",
        details: {
          booking_id: data.booking_id,
          customer_id: data.customer_id,
        },
      });
    }
    return result;
  } catch (error) {
    console.error("admin booking notification failed", error);
    await sendOwnerFailureAlertOnce({
      key: `admin_booking_confirmation_failed:${data.booking_id}`,
      title: "Admin booking confirmation email failed",
      severity: "P1",
      details: {
        booking_id: data.booking_id,
        customer_id: data.customer_id,
      },
    });
    return { ok: false, error };
  }
}

export async function sendOwnerFailureAlertOnce(input: {
  key: string;
  title: string;
  severity: "P1" | "P2";
  details?: Record<string, unknown>;
  dedupeMinutes?: number;
}) {
  try {
    const supabase = serviceClient();
    const dedupeMinutes = input.dedupeMinutes ?? 60;
    const { data: shouldSend, error } = await supabase.rpc("wp_owner_failure_alert_claim", {
      p_alert_key: input.key,
      p_title: input.title,
      p_severity: input.severity,
      p_details: input.details ?? {},
      p_dedupe: `${dedupeMinutes} minutes`,
    });
    if (error || shouldSend !== true) return { ok: !error, skipped: true, error };

    const apiKey = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("RESEND_FROM_EMAIL");
    const to = Deno.env.get("OWNER_ALERT_EMAIL") ?? "dgrbeats.1@gmail.com";
    if (!apiKey || !from) return { ok: false, error: "missing_email_config" };

    const rendered = owner_failure_alert(input);
    const resend = new Resend(apiKey);
    const { error: sendError } = await resend.emails.send({
      from,
      to: [to],
      subject: rendered.subject,
      html: renderEmailHtml(rendered.html),
      text: rendered.text,
    });
    if (sendError) {
      console.error("owner failure alert failed", sendError);
      return { ok: false, error: sendError };
    }
    return { ok: true };
  } catch (error) {
    console.error("owner failure alert failed", error);
    return { ok: false, error };
  }
}

function renderEmailHtml(html: unknown) {
  if (typeof html === "string") return html;
  return `<!doctype html>${renderToStaticMarkup(html as any)}`;
}

async function logMessage(supabase: ReturnType<typeof serviceClient>, input: any, status: "sent" | "failed", providerId?: string) {
  const customerId = input.customer_id ?? input.data?.customer_id;
  if (!customerId) return;
  await supabase.from("message_log").insert({
    customer_id: customerId,
    booking_id: input.booking_id ?? input.data?.booking_id ?? null,
    order_id: input.order_id ?? input.data?.order_id ?? null,
    channel: "email",
    template: input.template,
    provider_message_id: providerId ?? null,
    status,
    status_updated_at: new Date().toISOString(),
  });
}
