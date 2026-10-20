const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /\+?[0-9][0-9\s().-]{6,}[0-9]/g;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

export function redactText(value: unknown, maxLength = 1200) {
  if (typeof value !== "string") return "";
  return value
    .replace(EMAIL_RE, "[email]")
    .replace(PHONE_RE, "[phone]")
    .replace(UUID_RE, "[id]")
    .slice(0, maxLength);
}

export function safeMetadata(value: Record<string, unknown>) {
  return JSON.parse(JSON.stringify(value, (_key, inner) => {
    if (typeof inner === "string") return redactText(inner, 300);
    return inner;
  }));
}
