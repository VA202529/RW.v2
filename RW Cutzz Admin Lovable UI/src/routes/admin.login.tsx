import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Scissors, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/login")({
  head: () => ({
    meta: [
      { title: "Inloggen — RW CUTZZ Admin" },
      { name: "description", content: "Log in op het RW CUTZZ beheerdersportaal." },
      { property: "og:title", content: "Inloggen — RW CUTZZ Admin" },
      { property: "og:description", content: "Toegang tot agenda, boekingen en webshopbeheer." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const [loading, setLoading] = useState(false);

  return (
    <div className="min-h-svh w-full grid place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <div className="h-14 w-14 rounded-2xl bg-primary grid place-items-center">
            <Scissors className="h-6 w-6 text-primary-foreground" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">RW CUTZZ Admin</h1>
          <p className="mt-1 text-sm text-muted-foreground">Log in om je dashboard te beheren.</p>
        </div>

        <form
          className="mt-8 space-y-4 rounded-2xl border border-border bg-card p-5"
          onSubmit={(e) => {
            e.preventDefault();
            setLoading(true);
            setTimeout(() => {
              setLoading(false);
              toast.success("Demo-login — auth wordt later aangesloten");
            }, 900);
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="email">E-mailadres</Label>
            <Input id="email" type="email" autoComplete="email" placeholder="owner@rwcutzz.nl" className="h-11" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="password">Wachtwoord</Label>
            <Input id="password" type="password" autoComplete="current-password" placeholder="••••••••" className="h-11" />
          </div>
          <Button type="submit" className="w-full h-11" disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Inloggen
          </Button>
          <div className="text-center">
            <Link to="/admin/reset-password" className="text-xs text-primary hover:underline">
              Wachtwoord vergeten?
            </Link>
          </div>
        </form>

        <p className="mt-6 text-center text-[11px] text-muted-foreground">
          Alleen voor beheerders van RW CUTZZ.
        </p>
      </div>
    </div>
  );
}
