// Keep absent admin email distinct from an invalid supplied address.
export function normalizeOptionalEmail(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new Error("INVALID_EMAIL");
  const email = value.trim();
  if (!email) return null;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("INVALID_EMAIL");
  return email.toLowerCase();
}
