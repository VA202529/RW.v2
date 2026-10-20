import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  const userId = await requireAdmin(req);
  if (!userId) return json({ code: "FORBIDDEN" }, 403, {}, req);
  const body = await req.json();
  const { action, ...rest } = body;
  const supabase = serviceClient();

  if (action === "preview_range") {
    const payload = body.payload ?? {};
    const { data, error } = await supabase.rpc("rwcutzz_preview_availability_range", {
      p_auth_user_id: userId,
      p_from: payload.date_from ?? null,
      p_to: payload.date_to ?? null,
    });
    if (error) return json({ code: "SERVER_ERROR" }, 500, {}, req);
    return json(data, data.status ?? 200, {}, req);
  }

  if (action === "add_block") {
    const { data, error } = await supabase.rpc("wp3_admin_add_time_block", {
      p_auth_user_id: userId,
      p_date: rest.date,
      p_start_time: rest.start_time,
      p_end_time: rest.end_time,
      p_note: typeof rest.note === "string" ? rest.note : null,
    });
    if (error) return json({ code: "SERVER_ERROR" }, 500, {}, req);
    return json(data, data.status ?? 200, {}, req);
  }

  const normalizedAction = action === "delete_block" ? "delete_blocked_slot" : action;
  const { data, error } = await supabase.rpc("wp3_admin_manage_availability", {
    p_auth_user_id: userId,
    p_action: normalizedAction,
    p_payload: body.payload ?? rest ?? {},
  });
  if (error) return json({ code: "SERVER_ERROR" }, 500, {}, req);
  return json(data, data.status ?? 200, {}, req);
});
