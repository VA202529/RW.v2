export type AiMode = "ADMIN_AI" | "CUSTOMER_PUBLIC_AI" | "CUSTOMER_AUTHENTICATED_AI";

export type AiGatewayRequest = {
  mode?: AiMode;
  message?: string;
  conversation_id?: string;
  page_context?: Record<string, unknown>;
  requested_tool?: string;
};

export type AiToolResult = {
  tool_name: string;
  data: Record<string, unknown>;
  summary?: string;
};

export type AiToolContext = {
  userId: string;
  conversationId: string | null;
};

export type AiToolDefinition = {
  name: string;
  description: string;
  readOnly: true;
  execute: (args: Record<string, unknown>, context: AiToolContext) => Promise<AiToolResult>;
};
