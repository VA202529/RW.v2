import { handleOptions, noStoreJson } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    let body: { service_id?: unknown; from?: unknown; to?: unknown };
    try {
      body = await req.json();
    } catch {
      return noStoreJson({ code: "INVALID_JSON" }, 400, req);
    }

    const { service_id: serviceId, from, to } = body;

    if (!serviceId || !from || !to) {
      return noStoreJson({ code: "MISSING_PARAMS" }, 400, req);
    }

    const fromDate = String(from).slice(0, 10);
    const toDate = String(to).slice(0, 10);
    const supabase = serviceClient();
    // Horizon is server-enforced, never inferred by the browser.  Keep this
    // check in the public edge boundary so an oversized request cannot expose
    // availability merely because the UI forgot to disable a date.
    const { data: inHorizon, error: horizonError } = await supabase.rpc("rwcutzz_public_date_in_horizon", { p_date: toDate });
    if (horizonError) throw horizonError;
    if (inHorizon !== true) {
      return noStoreJson({ status: 200, booking_open: true, slots: [], code: "OUTSIDE_BOOKING_HORIZON" }, 200, req);
    }
    const { data, error } = await supabase.rpc("rwcutzz_available_slots", {
      p_service_id: serviceId,
      p_from: fromDate,
      p_to: toDate,
      p_public: true,
      p_exclude_booking_id: null,
    });

    if (error) throw error;
    if (Array.isArray(data?.slots)) {
      const now = Date.now();
      data.slots = data.slots.filter(
        (slot: string | { starts_at: string }) => Date.parse(typeof slot === "string" ? slot : slot.starts_at) > now,
      );
    }
    return noStoreJson(data, data?.status ?? 200, req);
  } catch (error) {
    console.error(error);
    return noStoreJson({ code: "SERVER_ERROR" }, 500, req);
  }
});
