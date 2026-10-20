import { noStoreJson } from "../_shared/http.ts";
import { requireServiceRole } from "../_shared/auth.ts";
import { encryptToken, readMollieToken } from "../_shared/crypto.ts";
import { serviceClient } from "../_shared/supabase.ts";

const TOKEN_ID = "barberflow-rwcutzz";
const TOKEN_URL = "https://api.mollie.com/oauth2/tokens";

Deno.serve(async (req) => {
  if (!requireServiceRole(req)) return noStoreJson({ code: "FORBIDDEN" }, 403, req);
  try {
    const supabase = serviceClient();
    const { data, error } = await supabase
      .from("mollie_tokens")
      .select("access_token, refresh_token, expires_at, updated_at")
      .eq("id", TOKEN_ID)
      .single();
    if (error || !data?.refresh_token) throw error ?? new Error("Missing Mollie refresh token");

    const expiresAtMs = Number(data.expires_at);
    if (!Number.isFinite(expiresAtMs)) throw new Error("Invalid Mollie token expiry");

    const updatedAt = Date.parse(data.updated_at);
    const refreshSafetyBufferMs = 30_000;
    if (
      expiresAtMs > Date.now() + refreshSafetyBufferMs ||
      (Number.isFinite(updatedAt) && Date.now() - updatedAt < 30_000)
    ) {
      console.log("Mollie token refreshed recently; skipping duplicate refresh");
      return noStoreJson({ success: true, expires_at: expiresAtMs, skipped: true });
    }

    const storedRefreshToken = await readMollieToken(data.refresh_token);
    const tokenResponse = await refreshToken(storedRefreshToken);
    const expiresAt = Date.now() + Number(tokenResponse.expires_in) * 1000;
    const { error: updateError } = await supabase
      .from("mollie_tokens")
      .update({
        access_token: await encryptToken(tokenResponse.access_token),
        refresh_token: await encryptToken(tokenResponse.refresh_token ?? storedRefreshToken),
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq("id", TOKEN_ID);
    if (updateError) throw updateError;

    return noStoreJson({ success: true, expires_at: expiresAt });
  } catch (error) {
    console.error("Mollie token refresh failed:", JSON.stringify(error), String(error));
    return noStoreJson({ success: false, code: "MOLLIE_TOKEN_REFRESH_FAILED" }, 500);
  }
});

async function refreshToken(refreshTokenValue: string) {
  const clientId = requiredEnv("MOLLIE_CLIENT_ID");
  const clientSecret = requiredEnv("MOLLIE_CLIENT_SECRET");
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshTokenValue,
  });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await fetch(TOKEN_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body,
          signal: controller.signal,
        });
        const responseText = await response.text();
        if (response.ok) {
          return JSON.parse(responseText) as {
            access_token: string;
            refresh_token?: string;
            expires_in: number;
          };
        }
        console.error("Mollie response status:", response.status);
        console.error("Mollie response body:", responseText);
        if (attempt === 0 && (response.status === 429 || response.status === 500)) {
          await delay(2_000);
          continue;
        }
        throw new Error(`Token refresh failed ${response.status}: ${responseText}`);
      } finally {
        clearTimeout(timeout);
      }
    } catch (error) {
      if (attempt === 0 && isNetworkError(error)) {
        console.error("Mollie token refresh network error; retrying once");
        await delay(2_000);
        continue;
      }
      throw error;
    }
  }
  throw new Error("Token refresh failed after retry");
}

function isNetworkError(error: unknown) {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TypeError");
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function requiredEnv(name: string) {
  const value = Deno.env.get(name);
  if (!value || value === "PLACEHOLDER") throw new Error(`Missing ${name}`);
  return value;
}
