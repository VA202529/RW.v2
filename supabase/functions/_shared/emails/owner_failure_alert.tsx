import React from "npm:react@18.3.1";
import { EmailRender, p, shell } from "./layout.tsx";

export function owner_failure_alert(data: Record<string, any>): EmailRender {
  const details = data.details && typeof data.details === "object"
    ? Object.entries(data.details)
        .filter(([, value]) => value !== null && value !== undefined && value !== "")
        .map(([key, value]) => `${key}: ${String(value)}`)
    : [];

  return {
    subject: `[BarberFlow ${data.severity ?? "P1"}] ${data.title ?? "Production alert"}`,
    html: shell(
      data.title ?? "Production alert",
      <>
        {p("Er is een productie-alert aangemaakt voor RW CUTZZ. De boeking of betaling blijft geldig; dit bericht is alleen bedoeld voor opvolging.")}
        {p(`Prioriteit: ${data.severity ?? "P1"}`)}
        {details.length > 0 ? (
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5, background: "#f3f4f6", padding: 12, borderRadius: 6 }}>
            {details.join("\n")}
          </pre>
        ) : null}
      </>,
    ),
    text: [
      data.title ?? "Production alert",
      "",
      "Er is een productie-alert aangemaakt voor RW CUTZZ. De boeking of betaling blijft geldig; dit bericht is alleen bedoeld voor opvolging.",
      `Prioriteit: ${data.severity ?? "P1"}`,
      "",
      ...details,
    ].join("\n"),
  };
}
