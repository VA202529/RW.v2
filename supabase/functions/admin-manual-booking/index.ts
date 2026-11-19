import { requireAdmin } from "../_shared/auth.ts";
import { normalizeOptionalEmail } from "../_shared/booking-input.ts";
import { sendAdminBookingNotificationOnce } from "../_shared/email.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  const userId = await requireAdmin(req);
  if (!userId) return json({ code: "FORBIDDEN" }, 403, {}, req);
  let body;
  try { body = await req.json(); } catch { return json({ code: "INVALID_JSON" }, 400, {}, req); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ code: "INVALID_BODY" }, 400, {}, req);
  let email;
  try { email = normalizeOptionalEmail(body.email); } catch { return json({ code: "INVALID_EMAIL" }, 400, {}, req); }
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (typeof body.service_id !== "string" || !uuid.test(body.service_id) ||
      typeof body.starts_at !== "string" || !/(Z|[+-]\d{2}:\d{2})$/.test(body.starts_at) || !Number.isFinite(Date.parse(body.starts_at)) ||
      typeof body.full_name !== "string" || !body.full_name.trim() || body.full_name.trim().length > 200 ||
      (body.phone_e164 != null && body.phone_e164 !== "" && (typeof body.phone_e164 !== "string" || !/^\+[1-9]\d{6,14}$/.test(body.phone_e164)))) {
    return json({ code: "INVALID_BODY" }, 400, {}, req);
  }
  const supabase = serviceClient();
  const { data, error } = await supabase.rpc("wp3_admin_manual_booking", {
    p_auth_user_id: userId,
    p_service_id: body.service_id,
    p_starts_at: body.starts_at,
    p_full_name: body.full_name.trim(),
    p_email: email,
    p_phone_e164: body.phone_e164 || null,
  });
  if (error || !data) return json({ code: "SERVER_ERROR" }, 500, {}, req);
  if (data?.status === 201 && data.booking_id) {
    try {
      const details = await bookingDetails(supabase, data.booking_id);
      if (details) await sendAdminBookingNotificationOnce(details);
    } catch (notifyError) {
      console.error("admin manual booking notification failed", notifyError);
    }
  }
  return json(data, data.status ?? 200, {}, req);
});

async function bookingDetails(supabase: ReturnType<typeof serviceClient>, bookingId: string) {
  const { data, error } = await supabase
    .from("bookings")
    .select("id,starts_at,ends_at,deposit_cents,customers(id,email,full_name,phone_e164),services(name,price_cents,duration_minutes)")
    .eq("id", bookingId)
    .single();
  if (error || !data) return null;
  const customer = Array.isArray(data.customers) ? data.customers[0] : data.customers;
  const service = Array.isArray(data.services) ? data.services[0] : data.services;
  return {
    booking_id: data.id,
    customer_id: customer.id,
    customer_email: customer.email,
    customer_name: customer.full_name,
    phone_e164: customer.phone_e164,
    service_name: service.name,
    starts_at: data.starts_at,
    ends_at: data.ends_at,
    duration_minutes: service.duration_minutes,
    deposit_cents: data.deposit_cents,
    price_cents: service.price_cents,
    remaining_cents: Math.max((service.price_cents ?? 0) - data.deposit_cents, 0),
  };
}
