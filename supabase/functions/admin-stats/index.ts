import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  const userId = await requireAdmin(req);
  if (!userId) return json({ code: "FORBIDDEN" }, 403, {}, req);
  const body = await req.json();
  const { data, error } = await serviceClient().rpc("wp3_admin_stats", {
    p_auth_user_id: userId,
    p_from: body.date_from,
    p_to: body.date_to,
  });
  if (error) return json({ code: "SERVER_ERROR" }, 500, {}, req);
  return json(data, data.status ?? 200, {}, req);
});
