type Changes = {
  name?: string;
  description?: string | null;
  price_cents?: number;
  duration_minutes?: number;
  buffer_minutes?: number;
  deposit_type?: "fixed" | "percentage";
  deposit_value?: number;
  is_active?: boolean;
};

function isInteger(value: unknown, min: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= 2147483647;
}

export function servicePatch(payload: unknown): { id: string; changes: Changes } | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const { id, ...changes } = payload as Record<string, unknown>;
  if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const validators: Record<keyof Changes, (value: unknown) => boolean> = {
    name: (value) => typeof value === "string" && value.trim().length > 0,
    description: (value) => value === null || typeof value === "string",
    price_cents: (value) => isInteger(value, 0),
    duration_minutes: (value) => isInteger(value, 1),
    buffer_minutes: (value) => isInteger(value, 0),
    deposit_type: (value) => value === "fixed" || value === "percentage",
    deposit_value: (value) => isInteger(value, 0),
    is_active: (value) => typeof value === "boolean",
  };
  const entries = Object.entries(changes);
  if (!entries.length || entries.some(([key, value]) =>
    !Object.prototype.hasOwnProperty.call(validators, key) || !validators[key as keyof Changes](value))) {
    return null;
  }
  if (Object.hasOwn(changes, "deposit_type") !== Object.hasOwn(changes, "deposit_value") ||
    (changes.deposit_type === "percentage" && Number(changes.deposit_value) > 100)) return null;
  if (typeof changes.name === "string") changes.name = changes.name.trim();
  return { id, changes };
}
