import { serviceClient } from "../../supabase.ts";
import type { AiToolContext, AiToolDefinition, AiToolResult } from "../types.ts";

const TZ = "Europe/Amsterdam";
const MAX_BOOKINGS = 40;
const MAX_SERVICES = 30;

function amsterdamDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function amsterdamDateTimeToUtcIso(dateKey: string, time = "00:00") {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute || 0));
  const offset = timeZoneOffsetMs(utcGuess);
  let utc = new Date(utcGuess.getTime() - offset);
  const nextOffset = timeZoneOffsetMs(utc);
  if (nextOffset !== offset) utc = new Date(utcGuess.getTime() - nextOffset);
  return utc.toISOString();
}

function timeZoneOffsetMs(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
  return asUtc - date.getTime();
}

function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function compactBooking(booking: Record<string, any>) {
  return {
    id: booking.id,
    starts_at: booking.starts_at,
    ends_at: booking.ends_at,
    status: booking.status,
    customer_name: booking.customer_name,
    service_name: booking.service_name,
    source: booking.source,
  };
}

async function dashboard(userId: string, from: string, to: string) {
  const { data, error } = await serviceClient().rpc("wp3_admin_dashboard_data", {
    p_auth_user_id: userId,
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  if (!data || data.status !== 200) throw new Error("DASHBOARD_DATA_UNAVAILABLE");
  return data;
}

export const adminAiTools: Record<string, AiToolDefinition> = {
  get_today_schedule: {
    name: "get_today_schedule",
    description: "Retrieve today's real RW CUTZZ admin schedule.",
    readOnly: true,
    async execute(_args: Record<string, unknown>, context: AiToolContext): Promise<AiToolResult> {
      const date = amsterdamDateKey();
      const payload = await dashboard(context.userId, amsterdamDateTimeToUtcIso(date), amsterdamDateTimeToUtcIso(addDays(date, 1)));
      const bookings = (payload.bookings ?? []).slice(0, MAX_BOOKINGS).map(compactBooking);
      const blocked_slots = (payload.blocked_slots ?? []).slice(0, 20);
      return {
        tool_name: "get_today_schedule",
        data: { date, timezone: TZ, bookings, blocked_slots, total_bookings: payload.bookings?.length ?? 0 },
      };
    },
  },

  get_next_booking: {
    name: "get_next_booking",
    description: "Retrieve the next upcoming operational booking.",
    readOnly: true,
    async execute(_args: Record<string, unknown>, context: AiToolContext): Promise<AiToolResult> {
      const today = amsterdamDateKey();
      const payload = await dashboard(context.userId, new Date().toISOString(), amsterdamDateTimeToUtcIso(addDays(today, 31)));
      const next = (payload.bookings ?? [])
        .filter((booking: Record<string, any>) => ["confirmed", "pending_payment"].includes(booking.status))
        .sort((a: Record<string, any>, b: Record<string, any>) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
      return { tool_name: "get_next_booking", data: { timezone: TZ, booking: next ? compactBooking(next) : null } };
    },
  },

  get_services: {
    name: "get_services",
    description: "Retrieve current active services.",
    readOnly: true,
    async execute(_args: Record<string, unknown>, context: AiToolContext): Promise<AiToolResult> {
      const { data, error } = await serviceClient().rpc("wp3_admin_manage_services", {
        p_auth_user_id: context.userId,
        p_action: "list",
        p_payload: {},
      });
      if (error) throw error;
      if (!data || data.status !== 200) throw new Error("SERVICES_UNAVAILABLE");
      const services = (data.services ?? []).slice(0, MAX_SERVICES).map((service: Record<string, any>) => ({
        id: service.id,
        name: service.name,
        price_cents: service.price_cents,
        duration_minutes: service.duration_minutes,
        buffer_minutes: service.buffer_minutes,
        deposit_type: service.deposit_type,
        deposit_value: service.deposit_value,
        is_active: service.is_active,
      }));
      return { tool_name: "get_services", data: { services, total_services: data.services?.length ?? 0 } };
    },
  },

  get_business_hours: {
    name: "get_business_hours",
    description: "Retrieve effective business hours for today.",
    readOnly: true,
    async execute(_args: Record<string, unknown>, _context: AiToolContext): Promise<AiToolResult> {
      const date = addDays(amsterdamDateKey(), _args.tomorrow === true ? 1 : 0);
      const { data, error } = await serviceClient().rpc("rwcutzz_resolve_working_intervals", { p_date: date });
      if (error) throw error;
      const intervals = (data ?? []).map((interval: Record<string, any>) => ({
        opens_at: interval.opens_at,
        closes_at: interval.closes_at,
        source: interval.source,
      }));
      return { tool_name: "get_business_hours", data: { date, timezone: TZ, is_closed: intervals.length === 0, intervals } };
    },
  },

  get_week_received: {
    name: "get_week_received",
    description: "Retrieve recorded cash receipts for the current Amsterdam calendar week.",
    readOnly: true,
    async execute(): Promise<AiToolResult> {
      const today = amsterdamDateKey();
      const weekday = new Date(today).getUTCDay();
      const from = addDays(today, -((weekday + 6) % 7));
      const { data, error } = await serviceClient().rpc("rwcutzz_monthly_financial_overview", {
        p_from: from, p_to: addDays(from, 7), p_offset: 0,
      });
      if (error || !data?.cash_activity) throw error ?? new Error("FINANCE_UNAVAILABLE");
      return { tool_name: "get_week_received", data: { from, received_cents: data.cash_activity.received_cents } };
    },
  },

  get_planning_range: {
    name: "get_planning_range",
    description: "Retrieve effective availability and protected appointments for a requested planning range.",
    readOnly: true,
    async execute(_args: Record<string, unknown>, context: AiToolContext): Promise<AiToolResult> {
      const from = amsterdamDateKey();
      const { data, error } = await serviceClient().rpc("rwcutzz_preview_availability_range", { p_auth_user_id: context.userId, p_from: from, p_to: addDays(from, 31) });
      if (error || !data || data.status !== 200) throw error ?? new Error("PLANNING_UNAVAILABLE");
      return { tool_name: "get_planning_range", data: { timezone: TZ, days: (data.days ?? []).slice(0, 32), note: "Read-only data. Planning changes always require a separate preview and owner confirmation." } };
    },
  },
};

export function chooseAdminTool(message: string, requestedTool?: string) {
  if (requestedTool) return requestedTool;
  const text = message.toLowerCase();
  if (/ontvangen|betalingen|omzet/.test(text)) return "get_week_received";
  if (text.includes("dienst")) return "get_services";
  if (text.includes("blokkeer") || text.includes("rooster") || text.includes("planning") || text.includes("beschikbaar") || text.includes("sluit")) return "get_planning_range";
  if (text.includes("open") || text.includes("wanneer ben ik") || text.includes("opening")) return "get_business_hours";
  if (text.includes("volgende afspraak") || text.includes("eerstvolgende")) return "get_next_booking";
  if (text.includes("vandaag") || text.includes("wie komt")) return "get_today_schedule";
  return "get_today_schedule";
}
