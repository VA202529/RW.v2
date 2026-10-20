import { requireAdmin } from "../_shared/auth.ts";
import { handleOptions, json } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { assertAdminAiMode, ADMIN_AI_ALLOWED_TOOLS } from "../_shared/ai/permissions.ts";
import { redactText, safeMetadata } from "../_shared/ai/redaction.ts";
import type { AiGatewayRequest, AiToolResult } from "../_shared/ai/types.ts";
import { adminAiTools, chooseAdminTool } from "../_shared/ai/tools/admin.ts";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-4.1-mini";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  const started = Date.now();
  const userId = await requireAdmin(req);
  if (!userId) return json({ code: "FORBIDDEN" }, 403, {}, req);

  let conversationId: string | null = null;
  let toolName = "unknown";
  let model = Deno.env.get("OPENROUTER_MODEL") ?? DEFAULT_MODEL;

  try {
    const body = await req.json() as AiGatewayRequest;
    const permission = assertAdminAiMode(body.mode);
    if (!permission.ok) return json({ code: permission.code }, permission.status, {}, req);

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return json({ code: "EMPTY_MESSAGE" }, 400, {}, req);

    conversationId = await ensureConversation(userId, body.conversation_id);
    await logMessage(conversationId, userId, "user", message, body.page_context ?? {});

    toolName = chooseAdminTool(message, body.requested_tool);
    if (!ADMIN_AI_ALLOWED_TOOLS.has(toolName) || !adminAiTools[toolName]) {
      await logToolCall({ conversationId, userId, toolName, status: "rejected", latencyMs: Date.now() - started, model, errorCode: "TOOL_NOT_ALLOWED" });
      return json({ code: "TOOL_NOT_ALLOWED" }, 400, {}, req);
    }

    const toolStarted = Date.now();
    let toolResult: AiToolResult;
    try {
      toolResult = await adminAiTools[toolName].execute({}, { userId, conversationId });
      await logToolCall({
        conversationId,
        userId,
        toolName,
        status: "success",
        latencyMs: Date.now() - toolStarted,
        model,
        resultMetadata: { keys: Object.keys(toolResult.data) },
      });
    } catch (_error) {
      await logToolCall({ conversationId, userId, toolName, status: "failed", latencyMs: Date.now() - toolStarted, model, errorCode: "TOOL_FAILED" });
      return json({ code: "TOOL_FAILED", answer: "Ik kan de RWFlow-data nu niet ophalen. Probeer het zo opnieuw." }, 502, {}, req);
    }

    const apiKey = Deno.env.get("OPENROUTER_API_KEY");
    if (!apiKey) {
      return json({
        code: "AI_PROVIDER_NOT_CONFIGURED",
        conversation_id: conversationId,
        tool: toolName,
        tool_result: toolResult.data,
        answer: deterministicDutchFallback(toolName, toolResult),
      }, 200, {}, req);
    }

    let ai: Awaited<ReturnType<typeof callModel>>;
    try {
      ai = await callModel({ apiKey, model, message, toolResult });
    } catch (_error) {
      await logMessage(conversationId, userId, "assistant", "OpenRouter is nu niet beschikbaar of gaf geen geldig antwoord.", { tool: toolName, model, provider_error: true });
      return json({
        code: "AI_PROVIDER_ERROR",
        conversation_id: conversationId,
        mode: "ADMIN_AI",
        tool: toolName,
        answer: "Ik kon OpenRouter nu niet bereiken of verwerken. De RWFlow-data is wel veilig opgehaald, maar ik geef geen verzonnen antwoord.",
      }, 502, {}, req);
    }
    model = ai.model ?? model;
    const answer = ai.answer || deterministicDutchFallback(toolName, toolResult);
    await logMessage(conversationId, userId, "assistant", answer, { tool: toolName, model });

    return json({
      conversation_id: conversationId,
      mode: "ADMIN_AI",
      tool: toolName,
      answer,
      usage: ai.usage ?? null,
    }, 200, {}, req);
  } catch (error) {
    console.error(error);
    if (conversationId) {
      await logToolCall({ conversationId, userId, toolName, status: "failed", latencyMs: Date.now() - started, model, errorCode: "SERVER_ERROR" });
    }
    return json({ code: "SERVER_ERROR" }, 500, {}, req);
  }
});

async function ensureConversation(userId: string, requestedId?: string) {
  const supabase = serviceClient();
  if (requestedId) {
    const { data } = await supabase
      .from("ai_conversations")
      .select("id")
      .eq("id", requestedId)
      .eq("actor_user_id", userId)
      .maybeSingle();
    if (data?.id) return data.id as string;
  }

  const { data, error } = await supabase
    .from("ai_conversations")
    .insert({ actor_user_id: userId, mode: "ADMIN_AI", title: "Vraag RWFlow" })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

async function logMessage(conversationId: string, userId: string, role: "user" | "assistant", content: string, metadata: Record<string, unknown>) {
  await serviceClient().from("ai_messages").insert({
    conversation_id: conversationId,
    actor_user_id: userId,
    role,
    content_redacted: redactText(content),
    metadata: safeMetadata(metadata),
  });
}

async function logToolCall(input: {
  conversationId: string;
  userId: string;
  toolName: string;
  status: "success" | "failed" | "rejected";
  latencyMs: number;
  model?: string;
  resultMetadata?: Record<string, unknown>;
  errorCode?: string;
}) {
  await serviceClient().from("ai_tool_calls").insert({
    conversation_id: input.conversationId,
    actor_user_id: input.userId,
    mode: "ADMIN_AI",
    tool_name: input.toolName,
    status: input.status,
    arguments_redacted: {},
    result_metadata: safeMetadata(input.resultMetadata ?? {}),
    latency_ms: input.latencyMs,
    model: input.model ?? null,
    error_code: input.errorCode ?? null,
  });
}

async function callModel(input: { apiKey: string; model: string; message: string; toolResult: AiToolResult }) {
  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${input.apiKey}`,
      "x-title": "RWFlow AI Gateway",
    },
    body: JSON.stringify({
      model: input.model,
      messages: [
        {
          role: "system",
          content:
            "Je bent RWFlow AI voor RW CUTZZ admin. Antwoord kort en duidelijk in het Nederlands. Gebruik alleen de meegegeven tooldata. Als data ontbreekt, zeg dat je het niet zeker weet. Je hebt geen write tools.",
        },
        { role: "user", content: input.message },
        { role: "user", content: `Authoritative tool result (${input.toolResult.tool_name}): ${JSON.stringify(input.toolResult.data)}` },
      ],
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message ?? "AI_PROVIDER_ERROR");
  return {
    answer: extractChatCompletionText(data),
    model: data.model,
    usage: data.usage,
  };
}

function extractChatCompletionText(data: Record<string, any>) {
  const message = data.choices?.[0]?.message;
  if (typeof message?.content === "string") return message.content.trim();
  if (Array.isArray(message?.content)) {
    return message.content
      .map((part: any) => typeof part?.text === "string" ? part.text : "")
      .filter(Boolean)
      .join("\n")
      .trim();
  }
  return "";
}

function deterministicDutchFallback(toolName: string, result: AiToolResult) {
  if (toolName === "get_today_schedule") {
    const bookings = (result.data.bookings as any[] | undefined) ?? [];
    if (bookings.length === 0) return "Vandaag staan er geen afspraken in de agenda.";
    return `Vandaag staan er ${bookings.length} afspraak/afspraken in de agenda: ${bookings.map((booking) => `${formatTime(booking.starts_at)} ${booking.customer_name ?? "klant"} (${booking.service_name ?? "dienst"})`).join(", ")}.`;
  }
  if (toolName === "get_next_booking") {
    const booking = result.data.booking as any;
    if (!booking) return "Ik vind geen aankomende actieve afspraak.";
    return `De volgende afspraak is om ${formatDateTime(booking.starts_at)} met ${booking.customer_name ?? "de klant"} voor ${booking.service_name ?? "de dienst"}.`;
  }
  if (toolName === "get_services") {
    const services = (result.data.services as any[] | undefined) ?? [];
    return `Je biedt momenteel ${services.length} diensten aan: ${services.map((service) => service.name).join(", ")}.`;
  }
  if (toolName === "get_business_hours") {
    const intervals = (result.data.intervals as any[] | undefined) ?? [];
    if (intervals.length === 0) return "Vandaag ben je volgens de planning gesloten.";
    return `Vandaag ben je open: ${intervals.map((interval) => `${String(interval.opens_at).slice(0, 5)}-${String(interval.closes_at).slice(0, 5)}`).join(", ")}.`;
  }
  return "Ik heb de RWFlow-data opgehaald.";
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}
