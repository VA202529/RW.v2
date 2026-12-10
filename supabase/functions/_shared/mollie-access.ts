import { readMollieToken } from "./crypto.ts";
import type { serviceClient } from "./supabase.ts";

const MOLLIE_TOKEN_ID = "barberflow-rwcutzz";

export async function getMollieAccessToken(supabase: ReturnType<typeof serviceClient>, mayRefresh = true) {
  const { data, error } = await supabase
    .from("mollie_tokens")
    .select("access_token,expires_at")
    .eq("id", MOLLIE_TOKEN_ID)
    .single();
  if (error || !data?.access_token) throw error ?? new Error("Mollie OAuth token is not connected");
  const expiresAtMs = Number(data.expires_at);
  if (!Number.isFinite(expiresAtMs)) throw new Error("Invalid Mollie token expiry");
  if (expiresAtMs <= Date.now() + 5 * 60_000) {
    if (!mayRefresh) throw new Error("Mollie OAuth refresh did not produce a valid token");
    await refreshMollieToken();
    return await getMollieAccessToken(supabase, false);
  }
  return readMollieToken(data.access_token);
}

async function refreshMollieToken() {
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Missing Supabase configuration for Mollie token refresh");

  const response = await fetch(`${supabaseUrl}/functions/v1/mollie-token-refresh`, {
    method: "POST",
    headers: { Authorization: `Bearer ${serviceRoleKey}`, "Content-Type": "application/json" },
  });
  if (!response.ok) throw new Error(`Mollie token refresh function failed ${response.status}: ${await response.text()}`);
}
