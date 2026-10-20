import type { Product } from "@/lib/mock-data";

/**
 * Presentation-only helpers. These never change the underlying data values —
 * they only translate internal values into human-friendly labels.
 */

const CATEGORY_LABELS: Record<string, string> = {
  sealed_cosmetics: "Verzegelde cosmetica",
  hair_care: "Haarverzorging",
  beard_care: "Baardverzorging",
  merchandise: "Merchandise",
  gift_card: "Cadeaubon",
  accessories: "Accessoires",
  styling: "Styling",
};

/** Human-readable label for an internal category value. Value itself stays untouched. */
export function categoryLabel(value: string): string {
  if (!value) return "Zonder categorie";
  const key = value.trim().toLowerCase();
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  if (/[_-]/.test(value)) {
    const words = value.replace(/[_-]+/g, " ").trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return value;
}

export type Tone = "success" | "warning" | "danger" | "muted" | "info";

export function stockState(p: Pick<Product, "stock">): { tone: Tone; label: string } {
  if (p.stock <= 0) return { tone: "danger", label: "Uitverkocht" };
  if (p.stock < 5) return { tone: "warning", label: `Lage voorraad · ${p.stock}` };
  return { tone: "success", label: `Op voorraad · ${p.stock}` };
}

export function statusState(p: Pick<Product, "active">): { tone: Tone; label: string } {
  return p.active
    ? { tone: "info", label: "Actief" }
    : { tone: "muted", label: "Inactief" };
}

export function formatPrice(value: number): string {
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}
