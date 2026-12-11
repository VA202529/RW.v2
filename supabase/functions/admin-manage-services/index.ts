import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { servicePatch } from "../_shared/service-edit.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  const userId = await requireAdmin(req);
  if (!userId) return json({ code: "FORBIDDEN" }, 403, {}, req);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ code: "INVALID_REQUEST" }, 400, {}, req);
  }
  const db = serviceClient();
  if (body.action === "patch") {
    const patch = servicePatch(body.payload);
    if (!patch) return json({ code: "INVALID_SERVICE_PATCH" }, 400, {}, req);
    const { data: service, error } = await db.from("services").update(patch.changes)
      .eq("id", patch.id).select("*").maybeSingle();
    if (error) return json({ code: "SERVER_ERROR" }, 500, {}, req);
    if (!service) return json({ code: "SERVICE_NOT_FOUND" }, 404, {}, req);
    return json({ status: 200, service }, 200, {}, req);
  }
  const { data, error } = await db.rpc("wp3_admin_manage_services", {
    p_auth_user_id: userId,
    p_action: body.action,
    p_payload: body.payload ?? {},
  });
  if (error) return json({ code: "SERVER_ERROR" }, 500, {}, req);
  return json(data, data.status ?? 200, {}, req);
});
