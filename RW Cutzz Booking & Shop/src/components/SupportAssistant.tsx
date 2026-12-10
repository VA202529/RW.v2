import { useId, useState } from "react";
import { askSupport, type SupportReply } from "@/lib/api/client";

export function SupportAssistant({ authenticated = false }: { authenticated?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState<SupportReply>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <section className="mx-auto max-w-7xl px-5 py-10 sm:px-6" aria-label="AI-klantenservice">
      <button type="button" className="min-h-11 rounded border px-4 font-semibold"
        aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {authenticated ? "Vraag de AI over je afspraken" : "Vraag aan de AI-klantenservice"}
      </button>
      {open && <div id={id} className="mt-4 max-w-xl rounded-lg border border-brand-text/15 bg-brand-surface p-4">
        <p className="text-sm text-brand-muted">{authenticated ? "Vraag naar je afspraken of betalingen. Deel geen persoonsgegevens."
          : "Stel een vraag over diensten, prijzen, openingstijden of boeken. Deel geen persoonsgegevens."}</p>
        <form className="mt-3 grid gap-2" onSubmit={async (event) => {
          event.preventDefault();
          if (!message.trim() || busy) return;
          setBusy(true);
          setFailed(false);
          setAnswer(undefined);
          try {
            setAnswer(await askSupport(message.trim(), authenticated));
          } catch {
            setFailed(true);
          } finally {
            setBusy(false);
          }
        }}>
          <label htmlFor={`${id}-question`} className="text-sm font-semibold">Je vraag</label>
          <textarea id={`${id}-question`} maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)}
            className="min-h-20 w-full rounded border border-brand-text/25 bg-brand-bg p-2" />
          <button type="submit" disabled={busy || !message.trim()}
            className="min-h-11 justify-self-start rounded bg-brand-accent px-4 text-white disabled:opacity-50">
            {busy ? "Antwoord ophalen…" : "Vraag stellen"}
          </button>
        </form>
        <div className="mt-3 break-words text-sm" aria-live="polite">
          {answer && <p className="whitespace-pre-line">{answer.answer}</p>}
          {answer?.links.map((link) => <a className="mr-3 underline" key={link.href} href={link.href}>{link.label}</a>)}
          {failed && <p>De assistent is even niet bereikbaar. <a className="underline" href="/contact">Neem contact op</a>.</p>}
        </div>
      </div>}
    </section>
  );
}
