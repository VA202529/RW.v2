const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /\+?[0-9][0-9\s().-]{6,}[0-9]/g;
const UUID_RE = /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi;

export function redactText(value: unknown, maxLength = 1200) {
  if (typeof value !== "string") return "";
  return value
    .replace(EMAIL_RE, "[email]")
    .replace(UUID_RE, "[id]")
    .replace(PHONE_RE, "[phone]")
    .slice(0, maxLength);
}

export function safeMetadata(value: Record<string, unknown>) {
  return JSON.parse(JSON.stringify(value, (_key, inner) => {
    if (typeof inner === "string") return redactText(inner, 300);
    return inner;
  }));
}
