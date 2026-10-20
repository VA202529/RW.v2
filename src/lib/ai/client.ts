import type { SupabaseClient } from "@supabase/supabase-js";

export type AiGatewayResponse = {
  conversation_id?: string;
  mode?: "ADMIN_AI";
  tool?: string;
  answer?: string;
  code?: string;
};

export async function askRwFlowAi(supabase: SupabaseClient, input: {
  message: string;
  conversation_id?: string;
  page_context?: Record<string, unknown>;
}) {
  const { data, error } = await supabase.functions.invoke("ai-gateway", {
    body: {
      mode: "ADMIN_AI",
      message: input.message,
      conversation_id: input.conversation_id,
      page_context: input.page_context ?? {},
    },
  });
  const payload = data as AiGatewayResponse | null;
  if (error) throw new Error(payload?.code ?? error.message ?? "AI_GATEWAY_ERROR");
  return payload ?? {};
}
