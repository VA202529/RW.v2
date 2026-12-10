import type { AiMode } from "./types.ts";

export function assertAdminAiMode(mode: AiMode | undefined) {
  if (mode !== "ADMIN_AI") {
    return { ok: false as const, status: 403, code: "AI_MODE_FORBIDDEN" };
  }
  return { ok: true as const };
}

export const ADMIN_AI_ALLOWED_TOOLS = new Set([
  "get_today_schedule",
  "get_next_booking",
  "get_services",
  "get_business_hours",
  "get_planning_range",
  "get_week_received",
]);
