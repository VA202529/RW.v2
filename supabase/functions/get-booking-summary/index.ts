import { handleOptions, noStoreJson } from "../_shared/http.ts";
import { authUserId } from "../_shared/auth.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  const body = await req.json().catch(() => null);
  const bookingId = body?.booking_id;
  if (typeof bookingId !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(bookingId)) {
    return noStoreJson({ status: 400, code: "BOOKING_REQUIRED" }, 400, req);
  }
  const cancellationToken = typeof body.cancellation_token === "string" ? body.cancellation_token : undefined;
  const reviewToken = typeof body.review_token === "string" ? body.review_token : undefined;
  try {
    const supabase = serviceClient();
    const userId = await authUserId(req);
    const { data: booking, error } = await supabase
      .from("bookings")
      .select("id,customer_id,service_id,starts_at,ends_at,status,expires_at,deposit_cents,cancel_token,customers(auth_user_id),services(name)")
      .eq("id", bookingId)
      .maybeSingle();
    if (error) throw error;
    if (!booking) return noStoreJson({ status: 404, code: "BOOKING_NOT_FOUND" }, 404, req);

    const customer = Array.isArray(booking.customers) ? booking.customers[0] : booking.customers;
    const service = Array.isArray(booking.services) ? booking.services[0] : booking.services;
    const tokenAllowed = cancellationToken
      ? await tokenMatches(supabase, booking.cancel_token, cancellationToken)
      : false;
    const reviewAllowed = reviewToken ? await reviewTokenMatches(supabase, bookingId, reviewToken) : false;
    const authAllowed = Boolean(userId && customer?.auth_user_id === userId);
    if (!authAllowed && !tokenAllowed && !reviewAllowed) {
      return noStoreJson({ status: 403, code: "FORBIDDEN" }, 403, req);
    }

    const { data: payment, error: paymentError } = await supabase
      .from("payments")
      .select("id,amount_cents,status,provider_status,paid_at,payment_provider,mollie_payment_id,stripe_payment_intent_id,service_price_snapshot")
      .eq("booking_id", bookingId)
      .in("status", ["paid", "refunded", "partially_refunded"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (paymentError) throw paymentError;

    const { data: attempt, error: attemptError } = await supabase
      .from("payments")
      .select("status,provider_status")
      .eq("booking_id", bookingId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (attemptError) throw attemptError;

    const holdExpired = booking.status === "pending_payment" &&
      booking.expires_at && Date.parse(booking.expires_at) <= Date.now();
    const checkoutState = payment?.provider_status === "refund_pending" ? "refund_pending"
      : payment?.status === "paid" ? "paid"
      : payment?.status === "partially_refunded" ? "partially_refunded"
      : payment ? "refunded"
      : attempt?.provider_status === "canceled" ? "canceled"
      : attempt?.provider_status === "expired" ? "expired"
      : attempt?.status === "failed" ? "failed"
      : holdExpired || booking.status === "superseded" ? "expired"
      : attempt?.status === "pending" ? "pending"
      : "required";

    const beforeDeadline = new Date(booking.starts_at).getTime() > Date.now() + 24 * 60 * 60 * 1000;
    const active = booking.status === "confirmed";
    const priceCents = typeof payment?.service_price_snapshot === "number" ? payment.service_price_snapshot : null;
    const depositCents = Number(booking.deposit_cents ?? 0);
    const paidCents = payment?.status === "paid" ? Number(payment.amount_cents ?? 0) : 0;
    const remainingCents = priceCents !== null && checkoutState === "paid"
      ? Math.max(priceCents - paidCents, 0)
      : null;
    const verifiedProviderPayment = payment?.payment_provider === "mollie"
      ? Boolean(payment.mollie_payment_id)
      : payment?.payment_provider === "stripe" && Boolean(payment.stripe_payment_intent_id);
    const receipt = authAllowed && payment?.status === "paid" && payment.provider_status !== "refund_pending" &&
        verifiedProviderPayment && payment.paid_at
      ? {
        id: payment.id,
        paid_at: payment.paid_at,
        amount_cents: payment.amount_cents,
        remaining_cents: remainingCents,
      }
      : null;
    return noStoreJson({
      status: 200,
      booking_id: booking.id,
      receipt,
      service_id: booking.service_id,
      service_name: service?.name ?? "Afspraak",
      starts_at: booking.starts_at,
      ends_at: booking.ends_at,
      booking_status: booking.status,
      checkout_state: checkoutState,
      expires_at: booking.expires_at,
      server_now: new Date().toISOString(),
      duration_minutes: Math.round((Date.parse(booking.ends_at) - Date.parse(booking.starts_at)) / 60000),
      deposit_cents: depositCents,
      total_cents: priceCents,
      remaining_cents: remainingCents,
      paid_deposit_cents: paidCents,
      payment_provider: payment?.payment_provider ?? null,
      payment_status: payment?.status ?? null,
      before_cancellation_deadline: beforeDeadline,
      can_cancel: active,
      can_reschedule: active && beforeDeadline,
      already_cancelled: booking.status === "cancelled",
    }, 200, req);
  } catch (error) {
    console.error(error);
    return noStoreJson({ status: 500, code: "SERVER_ERROR" }, 500, req);
  }
});

async function tokenMatches(supabase: ReturnType<typeof serviceClient>, storedHash: string | null, rawToken: string) {
  if (!storedHash || !rawToken) return false;
  const { data, error } = await supabase.rpc("wp2_hash_token", { p_token: rawToken });
  if (error) throw error;
  return data === storedHash;
}

async function reviewTokenMatches(supabase: ReturnType<typeof serviceClient>, bookingId: string, rawToken: string) {
  const { data: hash, error: hashError } = await supabase.rpc("wp2_hash_token", { p_token: rawToken });
  if (hashError) throw hashError;
  const { data, error } = await supabase
    .from("reviews")
    .select("id")
    .eq("booking_id", bookingId)
    .eq("review_token", hash)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
