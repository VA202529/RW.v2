import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { connectedAccount, stripeClient } from "../_shared/stripe.ts";
import { sendTransactionalEmail, sendTransactionalEmailOnce } from "../_shared/email.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  const userId = await requireAdmin(req);
  if (!userId) return json({ code: "FORBIDDEN" }, 403, {}, req);
  try {
    let body = await req.json();
    // Never trust a correlation id supplied by a browser as proof of consent.
    // Only this request's consumed, actor-bound confirmation can authorize cancel.
    let confirmedCancellation = false;
    const supabase = serviceClient();
    if (body.action === "preview_cancel") {
      const preview = await bookingCancellationPreview(supabase, userId, body.booking_id);
      if (preview.status !== 200 || preview.can_cancel !== true) return json(preview, preview.status ?? 409, {}, req);
      const policy = body.refund_policy === "refund" ? "refund" : "credit";
      const { data: confirmation, error: confirmationError } = await supabase.from("admin_action_confirmations")
        .insert({ actor_user_id: userId, action_type: "cancel_booking", payload: { booking_id: body.booking_id, refund_policy: policy }, expires_at: new Date(Date.now() + 10 * 60_000).toISOString() })
        .select("id,expires_at,correlation_id").single();
      if (confirmationError) throw confirmationError;
      await writeAudit(supabase, userId, "cancel_booking", "manual", "previewed", { booking_id: body.booking_id }, preview, confirmation.correlation_id);
      return json({ ...preview, confirmation_id: confirmation.id, confirmation_expires_at: confirmation.expires_at }, 200, {}, req);
    }
    if (body.action === "confirm_cancel") {
      if (typeof body.confirmation_id !== "string" || typeof body.idempotency_key !== "string" || !body.idempotency_key) return json({ code: "CONFIRMATION_REQUIRED" }, 400, {}, req);
      const { data: confirmation, error } = await supabase.from("admin_action_confirmations").select("id,payload,expires_at,consumed_at,correlation_id")
        .eq("id", body.confirmation_id).eq("actor_user_id", userId).eq("action_type", "cancel_booking").maybeSingle();
      if (error) throw error;
      if (!confirmation || confirmation.consumed_at || Date.parse(confirmation.expires_at) < Date.now()) return json({ code: "CONFIRMATION_EXPIRED" }, 409, {}, req);
      const { data: consumed, error: consumeError } = await supabase.from("admin_action_confirmations").update({ consumed_at: new Date().toISOString() })
        .eq("id", confirmation.id).is("consumed_at", null).select("id").maybeSingle();
      if (consumeError) throw consumeError;
      if (!consumed) return json({ code: "CONFIRMATION_ALREADY_USED" }, 409, {}, req);
      const payload = confirmation.payload as { booking_id: string; refund_policy: "credit" | "refund" };
      body = { booking_id: payload.booking_id, new_status: "cancelled", refund_policy: payload.refund_policy, idempotency_key: body.idempotency_key, correlation_id: confirmation.correlation_id };
      confirmedCancellation = true;
    }
    if (body.new_status === "cancelled" && !confirmedCancellation) {
      return json({ code: "CANCEL_CONFIRMATION_REQUIRED" }, 409, {}, req);
    }
    if (body.new_status === "cancelled" && body.refund_policy !== "none") {
      const { data: prepared, error } = await supabase.rpc("wp3_admin_cancel_prepare", {
        p_auth_user_id: userId,
        p_booking_id: body.booking_id,
        p_action: body.refund_policy,
      });
      if (error) throw error;
      if (prepared.status !== 200) return json(prepared, prepared.status, {}, req);
      let refunded = false;
      if (prepared.requires_refund && body.refund_policy === "refund") {
        if (!prepared.payment_intent_id) return json({ code: "REFUND_PROVIDER_UNSUPPORTED" }, 409, {}, req);
        await stripeClient().refunds.create(
          { payment_intent: prepared.payment_intent_id, refund_application_fee: true },
          { stripeAccount: connectedAccount(), idempotencyKey: `booking-cancel-${body.booking_id}` },
        );
        refunded = true;
      }
      const { data: finalized, error: finalError } = await supabase.rpc("wp2_finalize_cancel", {
        p_booking_id: body.booking_id,
        p_action: body.refund_policy,
        p_refunded: refunded,
      });
      if (finalError) throw finalError;
      if (finalized?.status !== 200) return json(finalized ?? { code: "SERVER_ERROR" }, finalized?.status ?? 500, {}, req);
      await sendTransactionalEmailOnce({
        template: "booking_cancelled",
        to: finalized.customer_email,
        customer_id: finalized.customer_id,
        booking_id: body.booking_id,
        data: { ...finalized, deposit_cents: prepared.deposit_cents },
      });
      await writeAudit(supabase, userId, "cancel_booking", "manual", "succeeded", { booking_id: body.booking_id }, finalized, body.correlation_id, body.idempotency_key);
      return json(finalized, 200, {}, req);
    }
    const { data, error } = await supabase.rpc("wp3_admin_update_booking_status", {
      p_auth_user_id: userId,
      p_booking_id: body.booking_id,
      p_new_status: body.new_status,
      p_refund_policy: body.refund_policy ?? "none",
    });
    if (error) throw error;
    if (body.new_status === "completed" && data.status === 200) {
      const details = await bookingDetails(supabase, body.booking_id);
      if (details) {
        const rawToken = crypto.randomUUID();
        const { data: prepared, error: prepareError } = await supabase.rpc("wp5_prepare_review_request", {
          p_booking_id: body.booking_id,
          p_raw_token: rawToken,
        });
        if (prepareError) throw prepareError;
        if (prepared?.status === 200) {
          await sendTransactionalEmail({ template: "review_request", to: details.email, customer_id: details.customer_id, booking_id: body.booking_id, data: { ...details, review_token: rawToken } });
        }
      }
    }
    if (body.new_status === "cancelled" && data.status === 200) {
      const details = await bookingDetails(supabase, body.booking_id);
      if (details) {
        await sendTransactionalEmailOnce({
          template: "booking_cancelled",
          to: details.email,
          customer_id: details.customer_id,
          booking_id: body.booking_id,
          data: { ...details, deposit_cents: 0 },
        });
      }
    }
    return json(data, data.status ?? 200, {}, req);
  } catch (error) {
    console.error(error);
    return json({ code: "SERVER_ERROR" }, 500, {}, req);
  }
});

async function writeAudit(supabase: ReturnType<typeof serviceClient>, userId: string, action: string, origin: "manual" | "ai", status: string, target: Record<string, unknown>, preview: unknown, correlationId?: string, idempotencyKey?: string) {
  await supabase.from("admin_action_audit").insert({ actor_user_id: userId, action_type: action, origin, status, target, preview, correlation_id: correlationId, idempotency_key: idempotencyKey ?? null });
}

async function bookingDetails(supabase: ReturnType<typeof serviceClient>, bookingId: string) {
  const { data } = await supabase.from("bookings").select("id,starts_at,customers(id,email),services(name)").eq("id", bookingId).single();
  if (!data) return null;
  const customer = Array.isArray(data.customers) ? data.customers[0] : data.customers;
  const service = Array.isArray(data.services) ? data.services[0] : data.services;
  return { booking_id: data.id, starts_at: data.starts_at, customer_id: customer.id, email: customer.email, service_name: service.name };
}

async function bookingCancellationPreview(supabase: ReturnType<typeof serviceClient>, userId: string, bookingId: string) {
  if (!bookingId) return { status: 400, code: "INVALID_BODY", can_cancel: false };
  const { data: booking, error } = await supabase
    .from("bookings")
    .select("id,status,source,starts_at,ends_at,deposit_cents,customers(id,email,full_name,phone_e164),services(id,name),payments(id,status,amount_cents,payment_provider,stripe_payment_intent_id,mollie_payment_id)")
    .eq("id", bookingId)
    .single();
  if (error || !booking) return { status: 404, code: "BOOKING_NOT_FOUND", can_cancel: false };

  const customer = Array.isArray(booking.customers) ? booking.customers[0] : booking.customers;
  const service = Array.isArray(booking.services) ? booking.services[0] : booking.services;
  const payments = Array.isArray(booking.payments) ? booking.payments : [];
  const paidPayment = payments.find((payment: any) => payment.status === "paid" && (payment.amount_cents ?? 0) > 0);
  const credit = await supabase.rpc("wp3_admin_cancel_prepare", { p_auth_user_id: userId, p_booking_id: bookingId, p_action: "credit" });
  const refund = await supabase.rpc("wp3_admin_cancel_prepare", { p_auth_user_id: userId, p_booking_id: bookingId, p_action: "refund" });
  const creditData = credit.data ?? { status: 500, code: "PREVIEW_FAILED" };
  const refundData = refund.data ?? { status: 500, code: "PREVIEW_FAILED" };
  const canCancel = creditData.status === 200 || refundData.status === 200;

  return {
    status: canCancel ? 200 : (creditData.status ?? refundData.status ?? 409),
    code: canCancel ? undefined : (creditData.code ?? refundData.code ?? "BOOKING_NOT_CANCELLABLE"),
    can_cancel: canCancel,
    booking: {
      id: booking.id,
      status: booking.status,
      source: booking.source,
      starts_at: booking.starts_at,
      ends_at: booking.ends_at,
      deposit_cents: booking.deposit_cents,
    },
    customer: customer ? { id: customer.id, email: customer.email, full_name: customer.full_name, phone_e164: customer.phone_e164 } : null,
    service: service ? { id: service.id, name: service.name } : null,
    payment: {
      paid_amount_cents: payments.filter((payment: any) => payment.status === "paid").reduce((sum: number, payment: any) => sum + (payment.amount_cents ?? 0), 0),
      deposit_cents: booking.deposit_cents,
      has_paid_payment: Boolean(paidPayment),
      provider: paidPayment?.payment_provider ?? "unknown",
      status: paidPayment?.status ?? "none",
    },
    policies: {
      credit: {
        can_execute: creditData.status === 200,
        requires_refund: false,
        credit_applicable: creditData.status === 200 && !creditData.already_cancelled ? "possible" : "no",
        expected_credit_cents: creditData.status === 200 ? creditData.deposit_cents ?? booking.deposit_cents : null,
        warning: creditData.code,
      },
      refund: {
        can_execute: refundData.status === 200,
        requires_refund: refundData.requires_refund ?? false,
        refund_applicable: refundData.status === 200 ? (refundData.requires_refund ? "yes" : "no") : "unknown",
        expected_refund_cents: refundData.requires_refund ? paidPayment?.amount_cents ?? null : 0,
        warning: refundData.code,
      },
    },
    communication: {
      cancellation_email: canCancel && Boolean(customer?.email),
      whatsapp: false,
      sms: false,
      push: false,
    },
    side_effects_on_preview: {
      booking_status_changed: false,
      payment_status_changed: false,
      refund_executed: false,
      credit_created: false,
      customer_communication_sent: false,
    },
    warnings: canCancel ? [] : [creditData.code ?? refundData.code ?? "BOOKING_NOT_CANCELLABLE"],
  };
}
