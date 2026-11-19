import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { sendTransactionalEmail } from "../_shared/email.ts";
import { connectedAccount, stripeClient } from "../_shared/stripe.ts";
import { bodyComponent, firstName, sendWhatsAppTemplate } from "../_shared/whatsapp.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  const userId = await requireAdmin(req);
  if (!userId) return json({ code: "FORBIDDEN" }, 403, {}, req);
  try {
    const body = await req.json();
    const supabase = serviceClient();
    if (body.action === "preview_cancel_order") {
      const preview = await orderCancellationPreview(supabase, userId, body.payload?.order_id);
      return json(preview, preview.status ?? 200, {}, req);
    }
    if (body.action === "cancel_order") {
      const { data: prepared, error } = await supabase.rpc("wp4_admin_prepare_cancel_order", { p_auth_user_id: userId, p_order_id: body.payload?.order_id });
      if (error) throw error;
      if (prepared.status !== 200) return json(prepared, prepared.status, {}, req);
      let refunded = false;
      if (prepared.requires_refund) {
        await stripeClient().refunds.create(
          { payment_intent: prepared.payment_intent_id, refund_application_fee: true },
          { stripeAccount: connectedAccount() },
        );
        refunded = true;
      }
      const { data: finalized, error: finalError } = await supabase.rpc("wp4_finalize_cancel_order", { p_order_id: body.payload?.order_id, p_refunded: refunded });
      if (finalError) throw finalError;
      await sendTransactionalEmail({ template: "order_cancelled", to: finalized.customer_email, customer_id: finalized.customer_id, order_id: body.payload?.order_id, data: finalized });
      return json(finalized, 200, {}, req);
    }
    const { data, error } = await supabase.rpc("wp4_admin_manage_orders", { p_auth_user_id: userId, p_action: body.action, p_payload: body.payload ?? {} });
    if (error) throw error;
    if (body.action === "update_status" && body.payload?.status === "ready_for_pickup" && data.order) {
      const details = await orderDetails(supabase, data.order.id);
      if (details) {
        if (details.whatsapp_opt_in && details.phone_e164) {
          await sendWhatsAppTemplate({
            to_phone: details.phone_e164,
            template_name: "order_ready",
            customer_id: details.customer_id,
            order_id: data.order.id,
            components: bodyComponent([firstName(details.customer_name), details.items_summary, Deno.env.get("BARBER_OPENING_HOURS") ?? "openingstijden in de zaak"]),
          });
        }
        await sendTransactionalEmail({ template: "order_ready", to: details.customer_email, customer_id: details.customer_id, order_id: data.order.id, data: { ...details, opening_hours: Deno.env.get("BARBER_OPENING_HOURS") } });
      }
    }
    return json(data, data.status ?? 200, {}, req);
  } catch (error) {
    console.error(error);
    return json({ code: "SERVER_ERROR" }, 500, {}, req);
  }
});

async function orderDetails(supabase: ReturnType<typeof serviceClient>, orderId: string) {
  const { data } = await supabase.from("orders").select("id,total_cents,customers(id,email,full_name,phone_e164,notification_prefs(whatsapp_opt_in))").eq("id", orderId).single();
  if (!data) return null;
  const customer = Array.isArray(data.customers) ? data.customers[0] : data.customers;
  const { data: items } = await supabase.from("order_items").select("quantity,products(name)").eq("order_id", orderId);
  const itemsSummary = (items ?? []).map((item: any) => `${Array.isArray(item.products) ? item.products[0]?.name : item.products?.name} x${item.quantity}`).join(", ");
  return {
    order_id: data.id,
    total_cents: data.total_cents,
    customer_id: customer.id,
    customer_email: customer.email,
    customer_name: customer.full_name,
    phone_e164: customer.phone_e164,
    whatsapp_opt_in: Boolean(Array.isArray(customer.notification_prefs) ? customer.notification_prefs[0]?.whatsapp_opt_in : (customer.notification_prefs as { whatsapp_opt_in?: boolean } | null)?.whatsapp_opt_in),
    items_summary: itemsSummary,
  };
}

async function orderCancellationPreview(supabase: ReturnType<typeof serviceClient>, userId: string, orderId: string) {
  if (!orderId) return { status: 400, code: "INVALID_BODY", can_cancel: false };
  const { data: order, error } = await supabase
    .from("orders")
    .select("id,status,created_at,total_cents,customers(id,email,full_name,phone_e164),payments(id,status,amount_cents,payment_provider,stripe_payment_intent_id,mollie_payment_id)")
    .eq("id", orderId)
    .single();
  if (error || !order) return { status: 404, code: "ORDER_NOT_FOUND", can_cancel: false };
  const prepared = await supabase.rpc("wp4_admin_prepare_cancel_order", { p_auth_user_id: userId, p_order_id: orderId });
  const preparedData = prepared.data ?? { status: 500, code: "PREVIEW_FAILED" };
  const customer = Array.isArray(order.customers) ? order.customers[0] : order.customers;
  const payments = Array.isArray(order.payments) ? order.payments : [];
  const paidPayment = payments.find((payment: any) => payment.status === "paid" && (payment.amount_cents ?? 0) > 0);
  const canCancel = preparedData.status === 200;
  return {
    status: canCancel ? 200 : preparedData.status,
    code: canCancel ? undefined : preparedData.code,
    can_cancel: canCancel,
    order: {
      id: order.id,
      status: order.status,
      created_at: order.created_at,
      total_cents: order.total_cents,
    },
    customer: customer ? { id: customer.id, email: customer.email, full_name: customer.full_name, phone_e164: customer.phone_e164 } : null,
    payment: {
      paid_amount_cents: payments.filter((payment: any) => payment.status === "paid").reduce((sum: number, payment: any) => sum + (payment.amount_cents ?? 0), 0),
      has_paid_payment: Boolean(paidPayment),
      provider: paidPayment?.payment_provider ?? "unknown",
      status: paidPayment?.status ?? "none",
    },
    refund: {
      applicable: canCancel ? (preparedData.requires_refund ? "yes" : "no") : "unknown",
      expected_refund_cents: preparedData.requires_refund ? paidPayment?.amount_cents ?? preparedData.total_cents ?? null : 0,
    },
    communication: {
      cancellation_email: canCancel,
      whatsapp: false,
      sms: false,
      push: false,
    },
    side_effects_on_preview: {
      order_status_changed: false,
      payment_status_changed: false,
      refund_executed: false,
      customer_communication_sent: false,
    },
    warnings: canCancel ? [] : [preparedData.code ?? "ORDER_NOT_CANCELLABLE"],
  };
}
