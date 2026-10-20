import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { GenericBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { ProductForm } from "@/components/product-form";
import { categoryLabel, formatPrice, statusState, stockState } from "@/lib/product-display";
import { orders, products as initialProducts, type Product } from "@/lib/mock-data";
import {
  AlertTriangle,
  ImageIcon,
  Package,
  PackageSearch,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/webshop")({
  head: () => ({
    meta: [
      { title: "Webshop — RW CUTZZ Admin" },
      { name: "description", content: "Beheer producten, voorraad en bestellingen van de RW CUTZZ webshop." },
      { property: "og:title", content: "Webshop — RW CUTZZ Admin" },
      { property: "og:description", content: "Producten, voorraad en bestellingen op één plek." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WebshopPage,
});

const orderStatusTone: Record<
  (typeof orders)[number]["status"],
  { tone: "warning" | "info" | "success" | "danger"; label: string }
> = {
  processing: { tone: "warning", label: "In behandeling" },
  ready: { tone: "info", label: "Klaar" },
  picked_up: { tone: "success", label: "Afgehaald" },
  cancelled: { tone: "danger", label: "Geannuleerd" },
};

type LoadState = "loading" | "error" | "ready";
type StatusFilter = "all" | "active" | "inactive" | "low" | "out";

const emptyProduct = (): Product => ({
  id: "new",
  name: "",
  description: "",
  price: 10,
  stock: 1,
  category: "Styling",
  active: true,
});

function WebshopPage() {
  const [load, setLoad] = useState<LoadState>("loading");
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);

  useEffect(() => {
    setLoad("loading");
    const t = setTimeout(() => {
      setProducts(initialProducts);
      setLoad("ready");
    }, 450);
    return () => clearTimeout(t);
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))),
    [products],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchQ =
        !q ||
        (p.name + p.description + categoryLabel(p.category)).toLowerCase().includes(q);
      const matchS =
        statusFilter === "all" ||
        (statusFilter === "active" && p.active) ||
        (statusFilter === "inactive" && !p.active) ||
        (statusFilter === "low" && p.stock > 0 && p.stock < 5) ||
        (statusFilter === "out" && p.stock <= 0);
      return matchQ && matchS;
    });
  }, [products, search, statusFilter]);

  const openEditor = (p: Product) => {
    setEditing(p);
    setForm({ ...p });
  };
  const closeEditor = () => {
    setEditing(null);
    setForm(null);
  };

  const save = () => {
    if (!form) return;
    setSaving(true);
    setTimeout(() => {
      setProducts((prev) =>
        form.id === "new"
          ? [...prev, { ...form, id: `p${prev.length + 1}` }]
          : prev.map((x) => (x.id === form.id ? form : x)),
      );
      setSaving(false);
      toast.success(form.id === "new" ? "Product toegevoegd" : "Product bijgewerkt");
      closeEditor();
    }, 600);
  };

  const remove = (p: Product) => {
    setProducts((prev) => prev.filter((x) => x.id !== p.id));
    setConfirmDelete(null);
    if (editing?.id === p.id) closeEditor();
    toast.success("Product verwijderd");
  };

  const filters: { key: StatusFilter; label: string }[] = [
    { key: "all", label: `Alle producten · ${products.length}` },
    { key: "active", label: "Actief" },
    { key: "inactive", label: "Inactief" },
    { key: "low", label: "Lage voorraad" },
    { key: "out", label: "Uitverkocht" },
  ];

  const addButton = (
    <Button size="sm" className="h-10" onClick={() => openEditor(emptyProduct())}>
      <Plus className="h-4 w-4 mr-1" /> Product toevoegen
    </Button>
  );

  return (
    <>
      <AppHeader title="Webshop" large subtitle="Producten, voorraad en bestellingen" />
      <PageHeader title="Webshop" description="Producten, voorraad en bestellingen" actions={addButton} />

      <div className="w-full min-w-0 p-4 lg:p-8 pb-28 md:pb-8">
        <Tabs defaultValue="products" className="w-full min-w-0">
          <TabsList className="w-full grid grid-cols-2 md:inline-flex md:w-auto">
            <TabsTrigger value="products">Producten</TabsTrigger>
            <TabsTrigger value="orders">Bestellingen</TabsTrigger>
          </TabsList>

          {/* ── PRODUCTEN ─────────────────────────────────────────── */}
          <TabsContent value="products" className="mt-6 min-w-0">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px] gap-6 min-w-0">
              {/* Lijst */}
              <div className="min-w-0 space-y-4">
                <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                  <div className="relative flex-1 min-w-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Zoek op naam of categorie…"
                      className="pl-9 h-11 rounded-xl"
                    />
                  </div>
                  <Button className="h-11 w-full sm:w-auto md:hidden" onClick={() => openEditor(emptyProduct())}>
                    <Plus className="h-4 w-4 mr-1" /> Nieuw product
                  </Button>
                </div>

                {/* Mobiel: dropdown i.p.v. chip-rij die buiten beeld valt */}
                <div className="md:hidden">
                  <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
                    <SelectTrigger className="h-11 w-full min-w-0 rounded-xl bg-card border-border text-xs">
                      <SelectValue placeholder="Alle producten" />
                    </SelectTrigger>
                    <SelectContent>
                      {filters.map((f) => (
                        <SelectItem key={f.key} value={f.key}>
                          {f.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Tablet/desktop: volledige chip-rij */}
                <div className="hidden md:flex flex-wrap gap-2">
                  {filters.map((f) => (
                    <button
                      key={f.key}
                      onClick={() => setStatusFilter(f.key)}
                      className={cn(
                        "shrink-0 rounded-full border px-3.5 h-9 text-xs font-medium press",
                        statusFilter === f.key
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border bg-card text-muted-foreground",
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>


                {load === "loading" && <ProductListSkeleton />}

                {load === "error" && (
                  <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-center space-y-3">
                    <div className="mx-auto h-12 w-12 rounded-full bg-destructive/15 grid place-items-center text-destructive">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold">Producten konden niet geladen worden</div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Controleer je verbinding en probeer het opnieuw.
                      </p>
                    </div>
                    <Button variant="outline" className="h-10" onClick={() => setLoad("ready")}>
                      <RotateCcw className="h-4 w-4 mr-1.5" /> Opnieuw proberen
                    </Button>
                  </div>
                )}

                {load === "ready" && filtered.length === 0 && (
                  <EmptyState
                    icon={PackageSearch}
                    title={products.length === 0 ? "Nog geen producten" : "Geen resultaten"}
                    description={
                      products.length === 0
                        ? "Voeg je eerste product toe om de webshop te vullen."
                        : "Pas je zoekopdracht of filter aan om producten te zien."
                    }
                    action={
                      products.length === 0 ? (
                        <Button className="h-10" onClick={() => openEditor(emptyProduct())}>
                          <Plus className="h-4 w-4 mr-1" /> Product toevoegen
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          className="h-10"
                          onClick={() => {
                            setSearch("");
                            setStatusFilter("all");
                          }}
                        >
                          Filters wissen
                        </Button>
                      )
                    }
                  />
                )}

                {load === "ready" && filtered.length > 0 && (
                  <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3 min-w-0">
                    {filtered.map((p) => {
                      const stock = stockState(p);
                      const status = statusState(p);
                      const selected = editing?.id === p.id;
                      return (
                        <li key={p.id} className="min-w-0">
                          <button
                            onClick={() => openEditor(p)}
                            className={cn(
                              "w-full text-left rounded-2xl border bg-card p-3 flex gap-3 items-start press min-w-0 min-h-[84px] transition-colors",
                              selected ? "border-primary" : "border-border hover:border-primary/40",
                            )}
                          >
                            <div className="h-16 w-16 shrink-0 rounded-xl bg-gradient-to-br from-muted to-secondary grid place-items-center">
                              <ImageIcon className="h-5 w-5 text-muted-foreground/60" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex items-start gap-2 min-w-0">
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold leading-tight break-words">
                                    {p.name}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground truncate">
                                    {categoryLabel(p.category)}
                                  </div>
                                </div>
                                <div className="text-sm font-bold shrink-0">{formatPrice(p.price)}</div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <GenericBadge tone={stock.tone}>{stock.label}</GenericBadge>
                                <GenericBadge tone={status.tone}>{status.label}</GenericBadge>
                              </div>
                            </div>
                            <Pencil className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Editor paneel — desktop */}
              <aside className="hidden lg:block min-w-0">
                <div className="sticky top-24 rounded-2xl border border-border bg-card p-4 min-w-0">
                  {form ? (
                    <>
                      <div className="mb-4">
                        <h2 className="text-sm font-semibold">
                          {editing?.id === "new" ? "Nieuw product" : "Product bewerken"}
                        </h2>
                        <p className="text-[11px] text-muted-foreground">
                          Wijzigingen worden pas opgeslagen na klikken op Opslaan.
                        </p>
                      </div>
                      <ProductForm
                        form={form}
                        onChange={setForm}
                        onSubmit={save}
                        onCancel={closeEditor}
                        onDelete={editing && editing.id !== "new" ? () => setConfirmDelete(editing) : undefined}
                        saving={saving}
                        categories={categories}
                      />
                    </>
                  ) : (
                    <div className="py-10 text-center space-y-3">
                      <div className="mx-auto h-12 w-12 rounded-full bg-muted grid place-items-center text-muted-foreground">
                        <ShoppingBag className="h-5 w-5" />
                      </div>
                      <div className="text-sm font-semibold">Geen product geselecteerd</div>
                      <p className="text-xs text-muted-foreground">
                        Kies een product uit de lijst om te bewerken, of maak een nieuw product aan.
                      </p>
                      <Button className="h-10" onClick={() => openEditor(emptyProduct())}>
                        <Plus className="h-4 w-4 mr-1" /> Product toevoegen
                      </Button>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </TabsContent>

          {/* ── BESTELLINGEN ──────────────────────────────────────── */}
          <TabsContent value="orders" className="mt-5 min-w-0">
            {/* Mobile + tablet cards */}
            <ul className="lg:hidden space-y-3 min-w-0">
              {orders.map((o) => {
                const s = orderStatusTone[o.status];
                return (
                  <li key={o.id} className="rounded-2xl border border-border bg-card p-3 min-w-0">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold break-words">{o.customerName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {new Date(o.date).toLocaleDateString("nl-NL")}
                        </div>
                      </div>
                      <div className="text-sm font-bold shrink-0">{formatPrice(o.total)}</div>
                    </div>
                    <div className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground min-w-0">
                      <Package className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span className="min-w-0 break-words">
                        {o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <GenericBadge tone={s.tone}>{s.label}</GenericBadge>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9"
                        onClick={() => toast.success("Status bijgewerkt")}
                      >
                        Status bijwerken
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop table */}
            <div className="hidden lg:block rounded-2xl border border-border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Klant</TableHead>
                    <TableHead>Producten</TableHead>
                    <TableHead>Totaal</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Datum</TableHead>
                    <TableHead className="w-32">Acties</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((o) => {
                    const s = orderStatusTone[o.status];
                    return (
                      <TableRow key={o.id}>
                        <TableCell className="font-medium">{o.customerName}</TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          <div className="flex items-center gap-1.5">
                            <Package className="h-3 w-3 shrink-0" />
                            {o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}
                          </div>
                        </TableCell>
                        <TableCell>{formatPrice(o.total)}</TableCell>
                        <TableCell>
                          <GenericBadge tone={s.tone}>{s.label}</GenericBadge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {new Date(o.date).toLocaleDateString("nl-NL")}
                        </TableCell>
                        <TableCell>
                          <Button variant="outline" size="sm" onClick={() => toast.success("Status bijgewerkt")}>
                            Bijwerken
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Editor sheet — mobile + tablet */}
      <Sheet open={!!form} onOpenChange={(v) => !v && closeEditor()}>
        <SheetContent
          side="bottom"
          className="lg:hidden rounded-t-3xl max-h-[92svh] overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="text-left">
            <SheetTitle>{editing?.id === "new" ? "Nieuw product" : "Product bewerken"}</SheetTitle>
          </SheetHeader>
          {form && (
            <div className="mt-4 min-w-0">
              <ProductForm
                form={form}
                onChange={setForm}
                onSubmit={save}
                onCancel={closeEditor}
                onDelete={editing && editing.id !== "new" ? () => setConfirmDelete(editing) : undefined}
                saving={saving}
                categories={categories}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Product verwijderen?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete?.name} wordt uit de webshop verwijderd. Dit kan niet ongedaan gemaakt worden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuleren</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => confirmDelete && remove(confirmDelete)}
            >
              Verwijderen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ProductListSkeleton() {
  return (
    <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="rounded-2xl border border-border bg-card p-3 flex gap-3">
          <Skeleton className="h-16 w-16 rounded-xl shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        </li>
      ))}
    </ul>
  );
}
