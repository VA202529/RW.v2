import { Link } from "@tanstack/react-router";
import { Instagram } from "lucide-react";
import { INSTAGRAM_URL, TIKTOK_URL, OPENING_HOURS, ADDRESS } from "@/lib/env";

export function SiteFooter() {
  return (
    <footer className="mt-16 md:mt-24 bg-brand-dark text-white/80">
      <div className="max-w-7xl mx-auto px-5 sm:px-6 py-12 md:py-16 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="font-display text-2xl font-extrabold tracking-tighter text-white">
            RW <span className="text-brand-accent">CUTZZ</span>
          </p>
          <p className="text-[11px] mt-2 tracking-widest uppercase text-white/60">
            Fresher Than Clean
          </p>
          <p className="text-xs mt-3 text-white/50">KVK: [KVK-NUMMER]</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-white/50 mb-3">
            Openingstijden
          </p>
          <p className="text-sm whitespace-pre-line">{OPENING_HOURS}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-white/50 mb-3">
            Adres
          </p>
          <p className="text-sm whitespace-pre-line">
            {ADDRESS}
            {"\n"}Nederland
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-white/50 mb-3">
            Volg ons
          </p>
          <div className="flex gap-3">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-10 h-10 border border-white/20 flex items-center justify-center hover:bg-brand-accent hover:border-brand-accent transition rounded"
              aria-label="Instagram"
            >
              <Instagram className="w-4 h-4" />
            </a>
            <a
              href={TIKTOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-10 h-10 border border-white/20 flex items-center justify-center hover:bg-brand-accent hover:border-brand-accent transition text-xs font-bold rounded"
              aria-label="TikTok"
            >
              TT
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 py-6 flex flex-col md:flex-row md:justify-between md:items-center gap-4 text-xs text-white/50">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/voorwaarden" className="hover:text-white">
              Voorwaarden
            </Link>
            <Link to="/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link to="/cookies" className="hover:text-white">
              Cookies
            </Link>
            <Link to="/contact" className="hover:text-white">
              Contact
            </Link>
            <a
              href="https://ec.europa.eu/consumers/odr"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white"
            >
              ODR-platform EU
            </a>
          </div>
          <div className="flex flex-col md:items-end gap-1">
            <p>© {new Date().getFullYear()} RW CUTZZ · KVK: [KVK-NUMMER]</p>
            <p className="text-white/60">
              Website door{" "}
              <a
                href="https://geheeldigitaal.nl/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-accent font-semibold hover:underline"
              >
                Geheel Digitaal
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
