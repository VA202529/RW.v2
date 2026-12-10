import { handleOptions, noStoreJson } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;
  const body = await req.json().catch(() => null);
  const offset = body?.offset;
  if (offset !== undefined) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 2147483637) {
      return noStoreJson({ code: "INVALID_OFFSET" }, 400, req);
    }
    const { data, error } = await serviceClient().rpc("wp5_public_review_page", { p_offset: offset });
    if (error || !Array.isArray(data)) return noStoreJson({ code: "SERVER_ERROR" }, 500, req);
    return noStoreJson({ reviews: data.slice(0, 9), next_offset: data.length > 9 ? offset + 9 : null }, 200, req);
  }
  const { data, error } = await serviceClient().rpc("wp5_public_reviews");
  if (error) return noStoreJson({ status: 500, code: "SERVER_ERROR" }, 500, req);
  return noStoreJson({ status: 200, reviews: data ?? [] }, 200, req);
});
