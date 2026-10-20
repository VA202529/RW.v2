import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { GenericBadge } from "@/components/status-badge";
import type { Product } from "@/lib/mock-data";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { categoryLabel, stockState } from "@/lib/product-display";

export interface ProductFormProps {
  form: Product;
  onChange: (p: Product) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onDelete?: () => void;
  saving?: boolean;
  categories: string[];
  /** Renders the sticky action bar; disable when the parent supplies its own footer. */
  showActions?: boolean;
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5 min-w-0">
      <Label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ProductForm({
  form,
  onChange,
  onSubmit,
  onCancel,
  onDelete,
  saving,
  categories,
  showActions = true,
}: ProductFormProps) {
  const set = <K extends keyof Product>(key: K, value: Product[K]) =>
    onChange({ ...form, [key]: value });
  const stock = stockState(form);

  return (
    <form
      className="min-w-0 space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <section className="space-y-3 min-w-0">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Productgegevens
        </h3>
        <Field label="Productnaam" htmlFor="pf-name">
          <Input
            id="pf-name"
            value={form.name}
            required
            placeholder="Bijv. Pomade Strong Hold"
            className="h-11"
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field label="Beschrijving" htmlFor="pf-desc" hint="Zichtbaar in de webshop onder de productnaam.">
          <Textarea
            id="pf-desc"
            rows={3}
            value={form.description}
            placeholder="Korte omschrijving voor klanten"
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>
      </section>

      <section className="space-y-3 min-w-0">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Prijs en voorraad
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
          <Field label="Prijs (€)" htmlFor="pf-price">
            <Input
              id="pf-price"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.5"
              value={form.price}
              className="h-11"
              onChange={(e) => set("price", Number(e.target.value))}
            />
          </Field>
          <Field label="Voorraad (stuks)" htmlFor="pf-stock">
            <Input
              id="pf-stock"
              type="number"
              inputMode="numeric"
              min={0}
              step="1"
              value={form.stock}
              className="h-11"
              onChange={(e) => set("stock", Number(e.target.value))}
            />
          </Field>
        </div>
        <div className="flex items-center gap-2">
          <GenericBadge tone={stock.tone}>{stock.label}</GenericBadge>
          <span className="text-[11px] text-muted-foreground">Automatisch op basis van voorraad</span>
        </div>
      </section>

      <section className="space-y-3 min-w-0">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Categorie
        </h3>
        <Field
          label="Categorie"
          htmlFor="pf-category"
          hint="Bestaande categorieën worden voorgesteld; je kunt ook een nieuwe typen."
        >
          <Input
            id="pf-category"
            list="pf-category-options"
            value={form.category}
            className="h-11"
            placeholder="Bijv. Styling"
            onChange={(e) => set("category", e.target.value)}
          />
          <datalist id="pf-category-options">
            {categories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </datalist>
        </Field>
        {form.category && categoryLabel(form.category) !== form.category && (
          <p className="text-[11px] text-muted-foreground">
            Wordt getoond als <span className="text-foreground">{categoryLabel(form.category)}</span>
          </p>
        )}
      </section>

      <section className="space-y-3 min-w-0">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Afbeelding
        </h3>
        <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-4 flex flex-col items-center justify-center gap-2 text-center">
          <div className="h-12 w-12 rounded-xl bg-muted grid place-items-center text-muted-foreground">
            <ImagePlus className="h-5 w-5" />
          </div>
          <div className="text-xs font-medium">Productafbeelding uploaden</div>
          <p className="text-[11px] text-muted-foreground max-w-[38ch]">
            Sleep een bestand hierheen of kies er één. JPG of PNG, vierkant werkt het beste.
          </p>
          <Button type="button" variant="outline" size="sm" className="mt-1">
            Bestand kiezen
          </Button>
        </div>
      </section>

      <section className="space-y-3 min-w-0">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Zichtbaarheid
        </h3>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 min-w-0">
          <div className="min-w-0">
            <Label htmlFor="pf-active" className="text-sm">
              Actief in webshop
            </Label>
            <p className="text-[11px] text-muted-foreground">
              {form.active ? "Zichtbaar en bestelbaar voor klanten." : "Verborgen voor klanten."}
            </p>
          </div>
          <Switch
            id="pf-active"
            checked={form.active}
            onCheckedChange={(v) => set("active", v)}
          />
        </div>
      </section>

      {showActions && (
        <div className="pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t border-border">
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            {onDelete && (
              <Button
                type="button"
                variant="ghost"
                className="h-11 sm:mr-auto text-destructive hover:text-destructive"
                onClick={onDelete}
              >
                <Trash2 className="h-4 w-4 mr-1.5" /> Verwijderen
              </Button>
            )}
            <Button type="button" variant="outline" className="h-11" onClick={onCancel}>
              Annuleren
            </Button>
            <Button type="submit" className="h-11" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              {saving ? "Bezig met opslaan…" : "Opslaan"}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
