import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { connectedAccount, stripeClient } from "../_shared/stripe.ts";
import { encryptToken } from "../_shared/crypto.ts";

async function verifyTurnstile(token: string | undefined, ip: string | null) {
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
  const isProduction = Deno.env.get("ENVIRONMENT") === "production";
  const skipValidation = !isProduction && (
    !secret || secret.startsWith("1x0000") || token === "BYPASS" || token === "XXXX.DUMMY.TOKEN.XXXX"
  );
  if (skipValidation) return true;
  if (!secret || !token) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);

  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
  });
  const result = await response.json();
  return result.success === true;
}

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const body = await req.json();
    console.log("[booking-hold] received");
    const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const validTurnstile = await verifyTurnstile(body.turnstile_token, ip);
    if (!validTurnstile) return json({ code: "INVALID_TURNSTILE" }, 403, {}, req);
    if (!body.service_id || !body.starts_at || !body.guest) {
      return json({ code: "INVALID_BODY" }, 400, {}, req);
    }

    const supabase = serviceClient();
    const { data, error } = await supabase.rpc("wp1_create_booking_hold", {
      p_service_id: body.service_id,
      p_starts_at: body.starts_at,
      p_full_name: body.guest?.full_name,
      p_email: body.guest?.email,
      p_phone_e164: body.guest?.phone_e164 ?? null,
      p_whatsapp_opt_in: body.guest?.whatsapp_opt_in ?? false,
      p_marketing_email_opt_in: body.guest?.marketing_email_opt_in ?? false,
      p_terms_accepted: body.guest?.terms_accepted === true,
      p_ip: ip,
    });
    if (error) {
      if (error.code === "P0001" &&
        (error.message === "START_NOT_IN_FUTURE" || error.message === "OUTSIDE_BOOKING_HORIZON")) {
        return json({ code: error.message }, 409, {}, req);
      }
      console.error("RPC wp1_create_booking_hold failed:", error);
      return json({ code: "SERVER_ERROR" }, 500, {}, req);
    }
    if (!data) {
      console.error("RPC wp1_create_booking_hold returned empty data");
      return json({ code: "EMPTY_RPC_RESPONSE" }, 500, {}, req);
    }

    if (data.status === 201 && (!data.booking_id || typeof data.cancel_token !== "string")) {
      console.error("Booking hold missing management token delivery data");
      return json({ code: "SERVER_ERROR" }, 500, {}, req);
    }

    if (data.status === 201) {
      const { error: deliveryError } = await supabase
        .from("booking_management_token_delivery")
        .upsert({
          booking_id: data.booking_id,
          encrypted_token: await encryptToken(data.cancel_token),
        });
      if (deliveryError) {
        console.error("Booking management token delivery storage failed:", deliveryError.code);
        return json({ code: "SERVER_ERROR" }, 500, {}, req);
      }
    }

    const status = data.status ?? 200;
    const sessionIds = data.superseded_checkout_session_ids ?? [];
    if (Array.isArray(sessionIds) && sessionIds.length > 0) {
      try {
        const stripe = stripeClient();
        const account = connectedAccount();
        await Promise.allSettled(
          sessionIds.map((id) => stripe.checkout.sessions.expire(id, {}, { stripeAccount: account }))
        );
      } catch (stripeError) {
        console.error("Stripe expire failed (non-fatal):", stripeError);
        // Non-fatal: booking hold already created successfully.
      }
    }

    return json({ ...data, server_now: new Date().toISOString() }, status, { "Cache-Control": "no-store" }, req);
  } catch (error) {
    console.error("CRASH:", error);
    return json({ code: "SERVER_ERROR" }, 500, {}, req);
  }
});
