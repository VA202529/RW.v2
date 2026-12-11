import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";

import { planningToken, planningTokenHash } from "../_shared/planning-token.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  const userId = await requireAdmin(req);
  if (!userId) return json({ code: "FORBIDDEN" }, 403, {}, req);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ code: "INVALID_REQUEST" }, 400, {}, req);
  const { action, ...rest } = body;
  const supabase = serviceClient();

  if (action === "preview_tactical_planning") {
    const proposal = body.payload?.proposal;
    if (!proposal || typeof proposal !== "object" || Array.isArray(proposal)) {
      return json({ code: "INVALID_PROPOSAL" }, 400, {}, req);
    }
    const token = planningToken();
    // Only the AI gateway binds plans to an authenticated conversation.
    const { conversation_id: _ignored, ...manualProposal } = proposal;
    const { data, error } = await supabase.rpc("rwcutzz_preview_tactical_planning", {
      p_actor: userId, p_proposal: manualProposal, p_token_hash: await planningTokenHash(token),
    });
    if (error || !data) return json({ code: "PLANNING_PREVIEW_UNAVAILABLE" }, 500, {}, req);
    if (data.status !== 200) return json(data, data.status, {}, req);
    return json({ ...data, proposal: manualProposal, confirmation_token: token }, 200, { "cache-control": "no-store" }, req);
  }

  if (action === "preview_planning_proposal") {
    const proposal = body.payload?.proposal;
    if (!proposal || typeof proposal !== "object") return json({ code: "INVALID_PROPOSAL" }, 400, {}, req);
    const rawToken = planningToken();
    const hash = await planningTokenHash(rawToken);
    // The database resolves both before and proposed effective availability.
    // Do not substitute the current-state range preview here.
    const { data, error } = await supabase.rpc("rwcutzz_preview_planning_proposal", { p_actor: userId, p_proposal: proposal, p_token_hash: hash });
    if (error) return json({ code: "SERVER_ERROR" }, 500, {}, req);
    return json({ ...data, confirmation_token: rawToken }, data.status ?? 200, {}, req);
  }

  if (action === "apply_planning_preview" || action === "apply_tactical_planning_preview") {
    const payload = body.payload ?? {};
    if (typeof payload.preview_id !== "string" || typeof payload.confirmation_token !== "string" || typeof payload.idempotency_key !== "string") return json({ code: "INVALID_CONFIRMATION" }, 400, {}, req);
    const operation = action === "apply_tactical_planning_preview" ? "rwcutzz_apply_tactical_planning" : "rwcutzz_apply_planning_preview";
    const { data, error } = await supabase.rpc(operation, { p_actor: userId, p_preview_id: payload.preview_id, p_token_hash: await planningTokenHash(payload.confirmation_token), p_idempotency_key: payload.idempotency_key });
    if (error) return json({ code: "SERVER_ERROR" }, 500, {}, req);
    return json(data, data.status ?? 200, {}, req);
  }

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
