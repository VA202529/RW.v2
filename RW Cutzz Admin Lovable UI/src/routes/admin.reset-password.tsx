import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { KeyRound, ArrowLeft, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/admin/reset-password")({
  head: () => ({
    meta: [
      { title: "Wachtwoord herstellen — RW CUTZZ Admin" },
      { name: "description", content: "Vraag een herstel-link aan voor je RW CUTZZ beheerdersaccount." },
      { property: "og:title", content: "Wachtwoord herstellen — RW CUTZZ Admin" },
      { property: "og:description", content: "Herstel de toegang tot je beheerdersaccount." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [sent, setSent] = useState(false);

  return (
    <div className="min-h-svh w-full grid place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <div className="h-14 w-14 rounded-2xl bg-primary/15 grid place-items-center">
            {sent ? <MailCheck className="h-6 w-6 text-primary" /> : <KeyRound className="h-6 w-6 text-primary" />}
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            {sent ? "Check je mail" : "Wachtwoord herstellen"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {sent
              ? "We hebben een herstel-link gestuurd als dit e-mailadres bekend is."
              : "Vul je e-mailadres in en je ontvangt een herstel-link."}
          </p>
        </div>

        {!sent && (
          <form
            className="mt-8 space-y-4 rounded-2xl border border-border bg-card p-5"
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="reset-email">E-mailadres</Label>
              <Input id="reset-email" type="email" autoComplete="email" placeholder="owner@rwcutzz.nl" className="h-11" />
            </div>
            <Button type="submit" className="w-full h-11">
              Stuur herstel-link
            </Button>
          </form>
        )}

        <div className="mt-6 text-center">
          <Link to="/admin/login" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> Terug naar inloggen
          </Link>
        </div>
      </div>
    </div>
  );
}
