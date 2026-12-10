import React from "npm:react@18.3.1";
import { type EmailRender, formatDateTime, p, shell } from "./layout.tsx";

export function booking_reminder(data: Record<string, any>): EmailRender {
  const text = `Je afspraak voor ${data.service_name} is op ${formatDateTime(data.starts_at)}.`;
  return { subject: "Herinnering voor je afspraak bij RW CUTZZ", html: shell("Je afspraak komt eraan", <>{p(text)}</>), text };
}
