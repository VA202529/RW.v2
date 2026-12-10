import React from "react";
import ReactDOM from "react-dom/client";
import { createClient, type User } from "@supabase/supabase-js";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  FileText,
  ImageIcon,
  Inbox,
  Loader2,
  LockKeyhole,
  Mail,
  Megaphone,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  ShoppingBag,
  Star,
  Users,
} from "lucide-react";
import { AppHeader } from "./components/app-header";
import { AvatarInitials } from "./components/avatar-initials";
import { BottomTabBar } from "./components/bottom-tab-bar";
import { FilterChips } from "./components/filter-chips";
import { FullSidebar, SideRail } from "./components/full-sidebar";
import { KPICard } from "./components/kpi-card";
import { PageHeader } from "./components/page-header";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { StatusBadge } from "./components/status-badge";
import { askRwFlowAi, type AiGatewayResponse } from "./lib/ai/client";
import "./styles.css";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? "";
const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
  },
});

const CACHE_TTL_MS = 5 * 60_000;
const LOGIN_ROUTE = "/admin/login";
const RESET_ROUTE = "/admin/reset-password";
const ADMIN_HOME = "/admin";

type Service = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  duration_minutes: number;
  deposit_type: "fixed" | "percentage";
  deposit_value: number;
};

type Product = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  stock: number;
  image_paths: string[] | null;
  category: "general" | "sealed_cosmetics";
  is_active?: boolean;
};

type AdminBooking = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  source: string;
  deposit_cents: number;
  customer_name: string | null;
  customer_email: string;
  phone_e164: string | null;
  service_id: string;
  service_name: string;
  price_cents: number;
  has_paid_payment?: boolean;
  payment_count?: number;
  booking_data_classification?: "REAL_PRESERVE" | "TEST_LEGACY" | "UNCERTAIN_PRESERVE" | string;
  booking_visibility_bucket?: "setmore_import" | "manual" | "real_paid_online" | "legacy_test" | "uncertain_preserve" | string;
  booking_visibility_reason?: string;
};

type CacheEntry<T> = {
  data: T;
  fetchedAt: number;
};

type InvoiceSummary = {
  periodLabel: string;
  bookingCount: number;
  depositsCents: number;
  feeExVatCents: number;
  vatCents: number;
  totalInclVatCents: number;
};

type MollieAdminPayment = {
  id: string;
  booking_id: string;
  mollie_payment_id: string | null;
  payment_mode: "test" | "live" | string | null;
  status: string;
  provider_status: string | null;
  amount_cents: number;
  platform_fee_cents: number;
  paid_at: string | null;
  created_at: string;
  customer_name: string | null;
  customer_email: string | null;
  service_name: string | null;
};

type PlatformInvoice = {
  id: string;
  period_start: string;
  period_end: string;
  payment_mode: "test" | "live" | string;
  total_fee_cents: number;
  total_deposits_ex_vat: number;
  platform_fee_ex_vat: number;
  vat_amount: number;
  total_inc_vat: number;
  status: string;
  created_at: string;
  stripe_invoice_id?: string | null;
  invoice_number?: string | null;
  pdf_url?: string | null;
};

const sectionCache = new Map<string, CacheEntry<unknown>>();
const eur = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
const ADMIN_TIME_ZONE = "Europe/Amsterdam";

function cents(value: number) {
  return eur.format(value / 100);
}

function isoDate(date = new Date()) {
  return amsterdamDateKey(date);
}

function amsterdamDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ADMIN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function dateKeyToUtcNoon(dateKey: string) {
  return new Date(`${dateKey}T12:00:00.000Z`);
}

function addDaysToDateKey(dateKey: string, days: number) {
  const date = dateKeyToUtcNoon(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function addMonthsToDateKey(dateKey: string, months: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + months, Math.min(day, 28), 12));
  return date.toISOString().slice(0, 10);
}

function addYearsToDateKey(dateKey: string, years: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return `${year + years}-${String(month).padStart(2, "0")}-${String(Math.min(day, 28)).padStart(2, "0")}`;
}

function startOfAmsterdamWeekKey(dateKey: string) {
  const date = dateKeyToUtcNoon(dateKey);
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - mondayOffset);
  return date.toISOString().slice(0, 10);
}

function startOfAmsterdamMonthKey(dateKey: string) {
  return `${dateKey.slice(0, 7)}-01`;
}

function amsterdamDateTimeToUtcIso(dateKey: string, time = "00:00") {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute || 0));
  const offset = timeZoneOffsetMs(utcGuess);
  let utc = new Date(utcGuess.getTime() - offset);
  const nextOffset = timeZoneOffsetMs(utc);
  if (nextOffset !== offset) utc = new Date(utcGuess.getTime() - nextOffset);
  return utc.toISOString();
}

function timeZoneOffsetMs(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ADMIN_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
  return asUtc - date.getTime();
}

function formatDateKey(dateKey: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("nl-NL", { ...options, timeZone: "UTC" }).format(dateKeyToUtcNoon(dateKey));
}

function amsterdamMonthRangeKeys(date = new Date()) {
  const key = amsterdamDateKey(date);
  const start = startOfAmsterdamMonthKey(key);
  return { start, end: addMonthsToDateKey(start, 1) };
}

const AGENDA_DAYS = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
const AGENDA_MONTHS = ["Jan", "Feb", "Mrt", "Apr", "Mei", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dec"];
const AGENDA_HOURS = Array.from({ length: 12 }, (_, index) => 8 + index);
const AGENDA_HOUR_PX = 64;
type AgendaView = "day" | "week" | "month" | "year";

function startOfWeek(date: Date) {
  return dateKeyToUtcNoon(startOfAmsterdamWeekKey(amsterdamDateKey(date)));
}

function startOfMonth(date: Date) {
  return dateKeyToUtcNoon(startOfAmsterdamMonthKey(amsterdamDateKey(date)));
}

function sameDay(first: Date, second: Date) {
  return amsterdamDateKey(first) === amsterdamDateKey(second);
}

function sameMonth(first: Date, second: Date) {
  return amsterdamDateKey(first).slice(0, 7) === amsterdamDateKey(second).slice(0, 7);
}

function normalizePath(pathname: string) {
  if (pathname === "/") return ADMIN_HOME;
  if (!pathname.startsWith("/admin")) return ADMIN_HOME;
  return pathname;
}

function readCache<T>(key: string) {
  return sectionCache.get(key) as CacheEntry<T> | undefined;
}

function writeCache<T>(key: string, data: T) {
  sectionCache.set(key, { data, fetchedAt: Date.now() });
}

function isCacheFresh(entry?: CacheEntry<unknown>) {
  return Boolean(entry && Date.now() - entry.fetchedAt < CACHE_TTL_MS);
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function monthRange(date = new Date()) {
  return amsterdamMonthRangeKeys(date);
}

function buildInvoiceSummary(payments: Array<{ status: string; amount_cents?: number; platform_fee_cents?: number }>, date = new Date()): InvoiceSummary {
  const paidPayments = payments.filter((payment) => payment.status === "paid");
  const depositsCents = paidPayments.reduce((sum, payment) => sum + (payment.amount_cents ?? 0), 0);
  const feeExVatCents = paidPayments.reduce((sum, payment) => sum + (payment.platform_fee_cents ?? 0), 0);
  const vatCents = Math.round(feeExVatCents * 0.21);
  const formatter = new Intl.DateTimeFormat("nl-NL", { month: "long", year: "numeric" });

  return {
    periodLabel: formatter.format(date),
    bookingCount: paidPayments.length,
    depositsCents,
    feeExVatCents,
    vatCents,
    totalInclVatCents: feeExVatCents + vatCents,
  };
}

function App() {
  const [path, setPath] = React.useState(() => normalizePath(window.location.pathname));

  React.useEffect(() => {
    const normalized = normalizePath(window.location.pathname);
    if (normalized !== window.location.pathname) {
      window.history.replaceState({}, "", normalized);
      setPath(normalized);
    }

    const onPop = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function navigate(nextPath: string, replace = false) {
    const normalized = normalizePath(nextPath);
    if (normalized === path) return;
    window.history[replace ? "replaceState" : "pushState"]({}, "", normalized);
    setPath(normalized);
  }

  return <AdminPage path={path} navigate={navigate} />;
}

function AdminPage({ path, navigate }: { path: string; navigate: (nextPath: string, replace?: boolean) => void }) {
  const section = path.split("/")[2] || "agenda";
  const isLoginRoute = path === LOGIN_ROUTE;
  const isResetRoute = path === RESET_ROUTE;
  const [allowed, setAllowed] = React.useState(false);
  const [checking, setChecking] = React.useState(true);
  const [denied, setDenied] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [resetPassword, setResetPassword] = React.useState("");
  const [confirmResetPassword, setConfirmResetPassword] = React.useState("");
  const [authError, setAuthError] = React.useState("");
  const [authMessage, setAuthMessage] = React.useState("");
  const [authLoading, setAuthLoading] = React.useState(false);

  React.useEffect(() => {
    let active = true;

    function applyUser(user: User | null) {
      if (!active) return;
      if (!user) {
        setAllowed(false);
        setDenied(false);
        setChecking(false);
        return;
      }

      const role = (user.app_metadata as { app_role?: string } | undefined)?.app_role;
      if (role === "admin") {
        setAllowed(true);
        setDenied(false);
        if (isLoginRoute) navigate(ADMIN_HOME, true);
      } else {
        setAllowed(false);
        setDenied(true);
      }
      setChecking(false);
    }

    supabase.auth.getUser().then(({ data }) => applyUser(data.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user ?? null);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [isLoginRoute, navigate]);

  async function signInWithPassword() {
    setAuthLoading(true);
    setAuthError("");
    setAuthMessage("");
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { persistSession: true },
    } as any);
    if (error) {
      setAuthError("Inloggen mislukt. Controleer e-mailadres en wachtwoord.");
    }
    setAuthLoading(false);
  }

  async function sendResetEmail() {
    if (!email) {
      setAuthError("Vul eerst je e-mailadres in.");
      return;
    }

    setAuthLoading(true);
    setAuthError("");
    setAuthMessage("");
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: "https://admin.rwcutzz.com/admin/reset-password",
    });
    if (error) {
      setAuthError("Resetlink verzenden is niet gelukt.");
    } else {
      setAuthMessage("We hebben een resetlink gestuurd naar dit e-mailadres.");
    }
    setAuthLoading(false);
  }

  async function updatePassword() {
    if (!resetPassword || resetPassword.length < 8) {
      setAuthError("Gebruik een wachtwoord van minimaal 8 tekens.");
      return;
    }
    if (resetPassword !== confirmResetPassword) {
      setAuthError("De wachtwoorden komen niet overeen.");
      return;
    }

    setAuthLoading(true);
    setAuthError("");
    setAuthMessage("");
    const { error } = await supabase.auth.updateUser({ password: resetPassword });
    if (error) {
      setAuthError("Wachtwoord bijwerken is niet gelukt.");
    } else {
      setAuthMessage("Wachtwoord bijgewerkt. Log opnieuw in.");
      await supabase.auth.signOut();
      navigate(LOGIN_ROUTE, true);
      setAllowed(false);
      setPassword("");
      setResetPassword("");
      setConfirmResetPassword("");
    }
    setAuthLoading(false);
  }

  async function logout() {
    await supabase.auth.signOut();
    setAllowed(false);
    setDenied(false);
    setPassword("");
    navigate(LOGIN_ROUTE, true);
  }

  if (checking && !isResetRoute) {
    return <AuthShell title="Bezig met controleren" subtitle="Even je sessie ophalen." loading />;
  }

  if (isResetRoute) {
    return (
      <ResetPasswordScreen
        password={resetPassword}
        confirmPassword={confirmResetPassword}
        error={authError}
        message={authMessage}
        loading={authLoading}
        onPasswordChange={setResetPassword}
        onConfirmPasswordChange={setConfirmResetPassword}
        onSubmit={updatePassword}
        onBack={() => navigate(LOGIN_ROUTE, true)}
      />
    );
  }

  if (denied || !allowed || isLoginRoute) {
    return (
      <AdminLogin
        email={email}
        password={password}
        error={denied ? "Dit account heeft geen admin-toegang." : authError}
        message={authMessage}
        loading={authLoading}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onSubmit={signInWithPassword}
        onForgotPassword={sendResetEmail}
      />
    );
  }

  return (
    <AdminFrame path={path} onNavigate={navigate} onLogout={logout}>
      {(section === "agenda" || section === "boekingen") && <AdminAgenda mode={section === "boekingen" ? "bookings" : "agenda"} />}
      {section === "beschikbaarheid" && <AdminAvailability />}
      {section === "diensten" && <AdminServices />}
      {section === "klanten" && <AdminClients />}
      {section === "aankondigingen" && <AdminAnnouncements />}
      {section === "reviews" && <AdminReviews />}
      {section === "statistieken" && <AdminStats />}
      {section === "facturen" && <AdminInvoices />}
      {section === "webshop" && <AdminWebshop />}
    </AdminFrame>
  );
}

function AuthShell({
  title,
  subtitle,
  children,
  loading,
}: {
  title: string;
  subtitle: string;
  children?: React.ReactNode;
  loading?: boolean;
}) {
  return (
    <main className="h-[100dvh] overflow-hidden bg-background text-foreground grid place-items-center p-4 adminAuthShell">
      <section className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-2xl adminAuthCard">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-primary/15 text-primary grid place-items-center mb-4">
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <LockKeyhole className="h-5 w-5" />}
        </div>
        <h1 className="text-2xl font-black tracking-tight text-center">{title}</h1>
        <p className="text-sm text-muted-foreground mt-2 text-center">{subtitle}</p>
        {children}
      </section>
    </main>
  );
}

function AdminLogin({
  email,
  password,
  error,
  message,
  loading,
  onEmailChange,
  onPasswordChange,
  onSubmit,
  onForgotPassword,
}: {
  email: string;
  password: string;
  error: string;
  message: string;
  loading: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: () => void;
  onForgotPassword: () => void;
}) {
  return (
    <AuthShell title="BarberFlow Admin" subtitle="Log in met e-mailadres en wachtwoord.">
      {error ? <div className="notice dangerNotice mt-5">{error}</div> : null}
      {message ? <div className="notice successNotice mt-5">{message}</div> : null}
      <div className="grid gap-3 mt-5 adminAuthForm">
        <Input value={email} onChange={(event) => onEmailChange(event.target.value)} type="email" placeholder="owner@rwcutzz.nl" />
        <Input value={password} onChange={(event) => onPasswordChange(event.target.value)} type="password" placeholder="Wachtwoord" />
        <Button disabled={!email || !password || loading} onClick={onSubmit}>
          {loading ? "Bezig met inloggen..." : "Inloggen"}
        </Button>
        <button type="button" className="secondary w-full" onClick={onForgotPassword} disabled={loading}>
          Wachtwoord vergeten?
        </button>
      </div>
    </AuthShell>
  );
}

function ResetPasswordScreen({
  password,
  confirmPassword,
  error,
  message,
  loading,
  onPasswordChange,
  onConfirmPasswordChange,
  onSubmit,
  onBack,
}: {
  password: string;
  confirmPassword: string;
  error: string;
  message: string;
  loading: boolean;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onSubmit: () => void;
  onBack: () => void;
}) {
  return (
    <AuthShell title="Nieuw wachtwoord" subtitle="Stel direct een nieuw admin-wachtwoord in.">
      {error ? <div className="notice dangerNotice mt-5">{error}</div> : null}
      {message ? <div className="notice successNotice mt-5">{message}</div> : null}
      <div className="grid gap-3 mt-5 adminAuthForm">
        <Input value={password} onChange={(event) => onPasswordChange(event.target.value)} type="password" placeholder="Nieuw wachtwoord" />
        <Input value={confirmPassword} onChange={(event) => onConfirmPasswordChange(event.target.value)} type="password" placeholder="Herhaal wachtwoord" />
        <Button disabled={!password || !confirmPassword || loading} onClick={onSubmit}>
          {loading ? "Bezig met opslaan..." : "Wachtwoord opslaan"}
        </Button>
        <button type="button" className="secondary w-full" onClick={onBack}>
          Terug naar login
        </button>
      </div>
    </AuthShell>
  );
}

function AdminFrame({
  path,
  onNavigate,
  onLogout,
  children,
}: {
  path: string;
  onNavigate: (to: string, replace?: boolean) => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [aiOpen, setAiOpen] = React.useState(false);
  return (
    <div className="h-[100dvh] overflow-hidden bg-background text-foreground flex">
      <FullSidebar path={path} onNavigate={onNavigate} onLogout={onLogout} />
      <SideRail path={path} onNavigate={onNavigate} />
      <main className="flex-1 min-w-0 flex flex-col h-[100dvh] overflow-hidden">
        <BookingToggle />
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-[calc(82px+env(safe-area-inset-bottom))] md:pb-0">
          <div className="min-h-full animate-page-in">{children}</div>
        </div>
      </main>
      <button type="button" className="rwAiLauncher" onClick={() => setAiOpen(true)}>
        Vraag RWFlow
      </button>
      {aiOpen && <RwFlowAiPanel path={path} onClose={() => setAiOpen(false)} />}
      <BottomTabBar path={path} onNavigate={onNavigate} />
    </div>
  );
}

function RwFlowAiPanel({ path, onClose }: { path: string; onClose: () => void }) {
  const [conversationId, setConversationId] = React.useState<string | undefined>();
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [messages, setMessages] = React.useState<Array<{ role: "user" | "assistant"; text: string; tool?: string }>>([
    { role: "assistant", text: "Waarmee kan ik je helpen in RWFlow?" },
  ]);

  const quickQuestions = [
    "Wie komt vandaag?",
    "Wat is mijn volgende afspraak?",
    "Welke diensten bied ik aan?",
    "Wanneer ben ik vandaag open?",
  ];

  async function ask(message: string) {
    const trimmed = message.trim();
    if (!trimmed || loading) return;
    setInput("");
    setMessages((current) => [...current, { role: "user", text: trimmed }]);
    setLoading(true);
    try {
      const result: AiGatewayResponse = await askRwFlowAi(supabase, {
        message: trimmed,
        conversation_id: conversationId,
        page_context: { route: path },
      });
      if (result.conversation_id) setConversationId(result.conversation_id);
      setMessages((current) => [
        ...current,
        { role: "assistant", text: result.answer ?? "Ik kreeg geen antwoord terug van RWFlow AI.", tool: result.tool },
      ]);
    } catch (error) {
      const text = error instanceof Error && error.message === "AI_PROVIDER_NOT_CONFIGURED"
        ? "De AI-provider is nog niet geconfigureerd, maar de gateway is bereikbaar."
        : `RWFlow AI kan nu geen antwoord ophalen.${error instanceof Error ? ` (${error.message})` : ""}`;
      setMessages((current) => [...current, { role: "assistant", text }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rwAiOverlay" role="dialog" aria-modal="true" aria-label="Vraag RWFlow">
      <section className="rwAiPanel">
        <header className="rwAiHeader">
          <div>
            <h2>Vraag RWFlow</h2>
            <p>Alleen read-only adminvragen in deze fase.</p>
          </div>
          <button type="button" className="secondary" onClick={onClose}>Sluiten</button>
        </header>
        <div className="rwAiQuick">
          {quickQuestions.map((question) => (
            <button key={question} type="button" className="secondary" onClick={() => void ask(question)} disabled={loading}>
              {question}
            </button>
          ))}
        </div>
        <div className="rwAiMessages">
          {messages.map((message, index) => (
            <div key={`${message.role}-${index}`} className={`rwAiMessage ${message.role}`}>
              <p>{message.text}</p>
              {message.tool && <small>Tool: {message.tool}</small>}
            </div>
          ))}
          {loading && <div className="rwAiMessage assistant"><p>RWFlow zoekt dit op...</p></div>}
        </div>
        <form
          className="rwAiForm"
          onSubmit={(event) => {
            event.preventDefault();
            void ask(input);
          }}
        >
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Vraag iets over RWFlow..."
            disabled={loading}
          />
          <button type="submit" className="primary" disabled={!input.trim() || loading}>Vraag</button>
        </form>
      </section>
    </div>
  );
}

function BookingToggle() {
  const [open, setOpen] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  React.useEffect(() => {
    supabase.functions.invoke("admin-system-settings", { body: { action: "get" } }).then(({ data }) => {
      if (typeof data?.booking_open === "boolean") setOpen(data.booking_open);
      setLoaded(true);
    });
  }, []);
  async function toggle() {
    setBusy(true);
    const next = !open;
    const { error } = await supabase.functions.invoke("admin-system-settings", { body: { action: "set_booking_open", booking_open: next } });
    if (!error) setOpen(next);
    setBusy(false);
  }
  if (!loaded) return null;
  return <div className="sticky top-0 z-30 flex items-center justify-end border-b border-border bg-card/95 px-4 py-2 backdrop-blur lg:px-8"><button type="button" className={open ? "secondary" : "primary"} onClick={() => void toggle()} disabled={busy}>{busy ? "Bezig..." : open ? "Boeken sluiten" : "Boeken openen"}</button></div>;
}

function PagePanel({
  title,
  subtitle,
  actions,
  mobileActionBar = false,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  mobileActionBar?: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      <AppHeader title={title} large subtitle={subtitle} action={mobileActionBar ? undefined : actions} />
      <PageHeader title={title} description={subtitle} actions={actions} />
      {mobileActionBar && actions && <div className="mobilePanelActions">{actions}</div>}
      <div className="adminPanelContent p-4 lg:p-8 space-y-4">{children}</div>
    </>
  );
}

function EmptyPanel({ children = "Geen gegevens gevonden." }: { children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/50 p-10 flex flex-col items-center justify-center text-center gap-3">
      <div className="h-12 w-12 rounded-full bg-muted grid place-items-center text-muted-foreground">
        <Inbox className="h-5 w-5" />
      </div>
      <div className="text-sm font-semibold">{children}</div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  return <StatusBadge status={status} />;
}

function RefreshButton({ loading, onClick }: { loading?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="secondary" onClick={onClick} disabled={loading}>
      <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
      Vernieuwen
    </button>
  );
}

function MobileSelectFilter({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string; count?: number }>;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <label className={`mobileSelectFilter ${className ?? ""}`.trim()}>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option value={option.value} key={option.value}>
            {option.label}{option.count !== undefined ? ` (${option.count})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

function AdminAgenda({ mode = "agenda" }: { mode?: "agenda" | "bookings" }) {
  const [view, setView] = React.useState<AgendaView>("day");
  const [date, setDate] = React.useState(isoDate());
  const fetchView = mode === "bookings" ? "year" : view;
  const cacheKey = `agenda:${mode}:${fetchView}:${date}`;
  const cached = readCache<{ bookings: AdminBooking[]; blocked_slots: any[]; services: Service[] }>(cacheKey);
  const [data, setData] = React.useState<{ bookings: AdminBooking[]; blocked_slots: any[]; services: Service[] }>(
    () => cached?.data ?? { bookings: [], blocked_slots: [], services: [] },
  );
  const [detail, setDetail] = React.useState<AdminBooking | null>(null);
  const [manual, setManual] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [lastLoadedAt, setLastLoadedAt] = React.useState(cached?.fetchedAt ?? 0);
  const [bookingSearch, setBookingSearch] = React.useState("");
  const [bookingStatus, setBookingStatus] = React.useState("all");
  const [bookingScope, setBookingScope] = React.useState("operational");
  const [bookingDateFilter, setBookingDateFilter] = React.useState("");
  const [showLegacyOnAgenda, setShowLegacyOnAgenda] = React.useState(false);
  const viewOptions = [
    { value: "day", label: "Dag" },
    { value: "week", label: "Week" },
    { value: "month", label: "Maand" },
    { value: "year", label: "Jaar" },
  ];
  const statusOptions = [
    { value: "all", label: "Alle statussen" },
    { value: "pending_payment", label: "In afwachting" },
    { value: "confirmed", label: "Bevestigd" },
    { value: "completed", label: "Voltooid" },
    { value: "cancelled", label: "Geannuleerd" },
    { value: "no_show", label: "No-show" },
    { value: "superseded", label: "Vervangen" },
  ];
  const scopeOptions = [
    { value: "operational", label: "Operationeel", count: data.bookings.filter(isOperationalBooking).length },
    { value: "setmore", label: "Setmore", count: data.bookings.filter((booking) => booking.source === "setmore_import").length },
    { value: "online", label: "Online/preserve", count: data.bookings.filter((booking) => booking.source === "online" && isOperationalBooking(booking)).length },
    { value: "uncertain", label: "Te controleren", count: data.bookings.filter((booking) => booking.booking_visibility_bucket === "uncertain_preserve").length },
    { value: "legacy", label: "Legacy/test", count: data.bookings.filter((booking) => booking.booking_visibility_bucket === "legacy_test").length },
    { value: "all", label: "Alles", count: data.bookings.length },
  ];
  const selectedDate = dateKeyToUtcNoon(date);
  const rangeLabel = getAgendaRangeLabel(selectedDate, view);
  const agendaBookings = showLegacyOnAgenda ? data.bookings : data.bookings.filter(isOperationalBooking);
  const visibleBookings = data.bookings.filter((booking) => {
    const haystack = `${booking.customer_name ?? ""} ${booking.customer_email ?? ""} ${booking.service_name ?? ""}`.toLowerCase();
    if (bookingSearch && !haystack.includes(bookingSearch.trim().toLowerCase())) return false;
    if (bookingStatus !== "all" && booking.status !== bookingStatus) return false;
    if (!matchesBookingScope(booking, bookingScope)) return false;
    if (bookingDateFilter && amsterdamDateKey(new Date(booking.starts_at)) !== bookingDateFilter) return false;
    return true;
  });

  React.useEffect(() => {
    const entry = readCache<typeof data>(cacheKey);
    if (entry) {
      setData(entry.data);
      setLastLoadedAt(entry.fetchedAt);
    }
    void load(false);
  }, [cacheKey]);

  async function load(force = false) {
    const entry = readCache<typeof data>(cacheKey);
    if (!force && isCacheFresh(entry)) return;
    setLoading(true);
    try {
      const range = getAgendaFetchRange(date, fetchView);
      const { data: payload } = await supabase.functions.invoke("admin-dashboard-data", {
        body: { from: range.from, to: range.to },
      });
      if (payload?.status === 200) {
        const nextData = {
          bookings: payload.bookings ?? [],
          blocked_slots: payload.blocked_slots ?? [],
          services: payload.services ?? [],
        };
        setData(nextData);
        writeCache(cacheKey, nextData);
        setLastLoadedAt(Date.now());
      }
    } finally {
      setLoading(false);
    }
  }

  async function updateStatus(booking: AdminBooking, newStatus: string, refundPolicy = "none") {
    const { data: result } = await supabase.functions.invoke("admin-update-booking-status", {
      body: { booking_id: booking.id, new_status: newStatus, refund_policy: refundPolicy },
    });
    setMessage(result?.status === 200 ? "Boeking bijgewerkt." : "Bijwerken lukte niet.");
    setDetail(null);
    await load(true);
  }

  if (mode === "bookings") {
    return (
      <PagePanel
        title="Boekingen"
        subtitle={`${visibleBookings.length} boekingen zichtbaar · ${data.bookings.length} productieboekingen in ${selectedDate.getUTCFullYear()}${lastLoadedAt ? ` · laatst bijgewerkt ${new Intl.DateTimeFormat("nl-NL", { timeStyle: "short", timeZone: ADMIN_TIME_ZONE }).format(lastLoadedAt)}` : ""}.`}
        mobileActionBar
        actions={
          <>
            <div className="relative bookingSearchControl">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input className="pl-10" placeholder="Zoek klant of dienst" value={bookingSearch} onChange={(event) => setBookingSearch(event.target.value)} />
            </div>
            <MobileSelectFilter label="Scope" value={bookingScope} options={scopeOptions} onChange={setBookingScope} className="mobileOnlyControl" />
            <FilterChips chips={scopeOptions} value={bookingScope} onChange={setBookingScope} className="adminChips desktopActionOnly" />
            <MobileSelectFilter label="Status" value={bookingStatus} options={statusOptions} onChange={setBookingStatus} className="mobileOnlyControl" />
            <FilterChips chips={statusOptions} value={bookingStatus} onChange={setBookingStatus} className="adminChips desktopActionOnly" />
            <input
              className="dateActionControl"
              type="date"
              value={bookingDateFilter}
              onChange={(event) => setBookingDateFilter(event.target.value)}
              aria-label="Boekingen filteren op datum"
            />
            <button
              type="button"
              className={bookingDateFilter === isoDate() ? "primary" : "secondary"}
              onClick={() => setBookingDateFilter((value) => (value === isoDate() ? "" : isoDate()))}
            >
              Vandaag
            </button>
            {bookingDateFilter && (
              <button type="button" className="secondary" onClick={() => setBookingDateFilter("")}>
                Alle datums
              </button>
            )}
            <RefreshButton loading={loading} onClick={() => void load(true)} />
          </>
        }
      >
        {message && <div className="notice">{message}</div>}
        <div className="bookingCardsGrid">
          {visibleBookings.length === 0 ? <EmptyPanel>Geen boekingen gevonden.</EmptyPanel> : visibleBookings.map((booking) => (
            <BookingCard key={booking.id} booking={booking} onSelect={setDetail} />
          ))}
        </div>
        {detail && <BookingDetailModal detail={detail} onClose={() => setDetail(null)} onUpdateStatus={updateStatus} />}
      </PagePanel>
    );
  }

  return (
    <PagePanel
      title="Agenda"
      subtitle={`${rangeLabel} · ${agendaBookings.length} operationele items${showLegacyOnAgenda ? " incl. legacy/test" : ""}${lastLoadedAt ? ` · laatst bijgewerkt ${new Intl.DateTimeFormat("nl-NL", { timeStyle: "short", timeZone: ADMIN_TIME_ZONE }).format(lastLoadedAt)}` : ""}.`}
      mobileActionBar
      actions={
        <>
          <MobileSelectFilter
            label="Weergave"
            value={view}
            options={viewOptions}
            onChange={(next) => setView(next as AgendaView)}
            className="mobileOnlyControl"
          />
          <FilterChips
            chips={viewOptions}
            value={view}
            onChange={(next) => setView(next as AgendaView)}
            className="adminChips desktopActionOnly"
          />
          <input className="dateActionControl" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          <button className="secondary" onClick={() => setDate(isoDate())}>Vandaag</button>
          <button className={showLegacyOnAgenda ? "primary" : "secondary"} onClick={() => setShowLegacyOnAgenda((value) => !value)}>
            Legacy/test
          </button>
          <div className="flex items-center gap-1 dateStepper">
            <button className="secondary iconButton" aria-label="Vorige periode" onClick={() => setDate(shiftAgendaDate(date, view, -1))}><ChevronLeft className="h-4 w-4" /></button>
            <button className="secondary iconButton" aria-label="Volgende periode" onClick={() => setDate(shiftAgendaDate(date, view, 1))}><ChevronRight className="h-4 w-4" /></button>
          </div>
          <RefreshButton loading={loading} onClick={() => void load(true)} />
          <button className="primary agendaPrimaryAction" onClick={() => setManual(true)}><Plus className="h-4 w-4" /> Handmatige boeking</button>
        </>
      }
    >
      {message && <div className="notice">{message}</div>}
      {view === "week" ? (
        <AgendaWeekCanvas bookings={agendaBookings} blockedSlots={data.blocked_slots} date={selectedDate} onSelect={setDetail} />
      ) : view === "month" ? (
        <AgendaMonthGrid
          bookings={agendaBookings}
          blockedSlots={data.blocked_slots}
          date={selectedDate}
          onPickDay={(nextDate) => {
            setDate(isoDate(nextDate));
            setView("day");
          }}
        />
      ) : view === "year" ? (
        <AgendaYearGrid
          bookings={agendaBookings}
          blockedSlots={data.blocked_slots}
          date={selectedDate}
          onPickMonth={(nextDate) => {
            setDate(isoDate(nextDate));
            setView("month");
          }}
        />
      ) : (
        <div className="calendarList bookingCardsGrid">
          {data.blocked_slots.map((blocked) => (
            <div className="blockedBar" key={blocked.id}>
              {formatLocal(blocked.starts_at)} - blokkade: {blocked.reason}
            </div>
          ))}
          {agendaBookings.length === 0 && data.blocked_slots.length === 0 ? <EmptyPanel>Geen boekingen of blokkades in deze periode.</EmptyPanel> : null}
          {agendaBookings.map((booking) => <BookingCard key={booking.id} booking={booking} onSelect={setDetail} />)}
        </div>
      )}

      <button className="primary agendaQuickBookingButton" onClick={() => setManual(true)}>
        <Plus className="h-4 w-4" /> Nieuwe afspraak
      </button>

      {detail && <BookingDetailModal detail={detail} onClose={() => setDetail(null)} onUpdateStatus={updateStatus} />}

      {manual && (
        <ManualBooking
          services={data.services}
          onClose={() => setManual(false)}
          onDone={() => {
            setManual(false);
            void load(true);
          }}
        />
      )}
    </PagePanel>
  );
}

function isOperationalBooking(booking: AdminBooking) {
  return booking.booking_visibility_bucket !== "legacy_test";
}

function matchesBookingScope(booking: AdminBooking, scope: string) {
  if (scope === "all") return true;
  if (scope === "legacy") return booking.booking_visibility_bucket === "legacy_test";
  if (scope === "setmore") return booking.source === "setmore_import";
  if (scope === "online") return booking.source === "online" && isOperationalBooking(booking);
  if (scope === "uncertain") return booking.booking_visibility_bucket === "uncertain_preserve";
  return isOperationalBooking(booking);
}

function getAgendaFetchRange(dateKey: string, view: AgendaView) {
  if (view === "week") {
    const weekStart = startOfAmsterdamWeekKey(dateKey);
    return {
      from: amsterdamDateTimeToUtcIso(weekStart),
      to: amsterdamDateTimeToUtcIso(addDaysToDateKey(weekStart, 7)),
    };
  }

  if (view === "month") {
    const monthStart = startOfAmsterdamMonthKey(dateKey);
    return {
      from: amsterdamDateTimeToUtcIso(monthStart),
      to: amsterdamDateTimeToUtcIso(addMonthsToDateKey(monthStart, 1)),
    };
  }

  if (view === "year") {
    const year = dateKey.slice(0, 4);
    return {
      from: amsterdamDateTimeToUtcIso(`${year}-01-01`),
      to: amsterdamDateTimeToUtcIso(`${Number(year) + 1}-01-01`),
    };
  }

  return {
    from: amsterdamDateTimeToUtcIso(dateKey),
    to: amsterdamDateTimeToUtcIso(addDaysToDateKey(dateKey, 1)),
  };
}

function getAgendaRangeLabel(date: Date, view: AgendaView) {
  const dateKey = amsterdamDateKey(date);
  if (view === "week") {
    const startKey = startOfAmsterdamWeekKey(dateKey);
    const endKey = addDaysToDateKey(startKey, 6);
    const start = dateKeyToUtcNoon(startKey);
    const end = dateKeyToUtcNoon(endKey);
    return `${start.getUTCDate()} ${AGENDA_MONTHS[start.getUTCMonth()]} - ${end.getUTCDate()} ${AGENDA_MONTHS[end.getUTCMonth()]} ${end.getUTCFullYear()}`;
  }
  if (view === "month") {
    return formatDateKey(startOfAmsterdamMonthKey(dateKey), { month: "long", year: "numeric" });
  }
  if (view === "year") {
    return dateKey.slice(0, 4);
  }
  return formatDateKey(dateKey, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function shiftAgendaDate(date: string, view: AgendaView, step: number) {
  if (view === "week") return addDaysToDateKey(date, step * 7);
  if (view === "month") return addMonthsToDateKey(date, step);
  if (view === "year") return addYearsToDateKey(date, step);
  return addDaysToDateKey(date, step);
}

function BookingCard({ booking, onSelect }: { booking: AdminBooking; onSelect: (booking: AdminBooking) => void }) {
  const name = booking.customer_name || booking.customer_email;
  const sourceLabel =
    booking.booking_visibility_bucket === "legacy_test"
      ? "Legacy/test"
      : booking.source === "setmore_import"
        ? "Setmore"
        : booking.booking_visibility_bucket === "uncertain_preserve"
          ? "Te controleren"
          : booking.has_paid_payment
            ? "Betaald online"
            : booking.source;
  return (
    <button className="bookingBlock lovableBookingCard lovableBookingRow adminBookingCard" key={booking.id} onClick={() => onSelect(booking)}>
      <AvatarInitials name={name} />
      <span className="bookingCopy">
        <strong>{name}</strong>
        <small>{booking.service_name}</small>
        <small>{formatLocal(booking.starts_at)}</small>
        <small>{sourceLabel}</small>
      </span>
      <span className="bookingStatusSlot"><StatusBadge status={booking.status} /></span>
    </button>
  );
}

function BookingDetailModal({
  detail,
  onClose,
  onUpdateStatus,
}: {
  detail: AdminBooking;
  onClose: () => void;
  onUpdateStatus: (booking: AdminBooking, newStatus: string, refundPolicy?: string) => void | Promise<void>;
}) {
  return (
    <div className="modal">
      <div className="modalPanel adminDetailSheet">
        <div className="flex items-start gap-3">
          <AvatarInitials name={detail.customer_name || detail.customer_email} size="lg" />
          <div className="min-w-0">
            <h2>{detail.customer_name || detail.customer_email}</h2>
            <p className="truncateSafe">{detail.service_name} - {formatLocal(detail.starts_at)}</p>
          </div>
        </div>
        <div className="detailTiles">
          <div><span>Aanbetaling</span><strong>{cents(detail.deposit_cents)}</strong></div>
          <div><span>Restbedrag</span><strong>{cents(Math.max(detail.price_cents - detail.deposit_cents, 0))}</strong></div>
          <div><span>Bron</span><strong>{detail.source}</strong></div>
          <div><span>Classificatie</span><strong>{detail.booking_data_classification ?? "REAL_PRESERVE"}</strong></div>
        </div>
        <StatusBadge status={detail.status} />
        <div className="actions">
          <button className="primary" onClick={() => void onUpdateStatus(detail, "completed")}>Afgerond</button>
          <button className="secondary" onClick={() => void onUpdateStatus(detail, "no_show")}>No-show</button>
          <button className="danger" onClick={() => void onUpdateStatus(detail, "cancelled", detail.source === "manual" ? "none" : "credit")}>Annuleren</button>
          <button className="secondary" onClick={onClose}>Sluiten</button>
        </div>
      </div>
    </div>
  );
}

function AgendaWeekCanvas({
  bookings,
  blockedSlots,
  date,
  onSelect,
}: {
  bookings: AdminBooking[];
  blockedSlots: any[];
  date: Date;
  onSelect: (booking: AdminBooking) => void;
}) {
  const weekStart = startOfWeek(date);
  const days = Array.from({ length: 7 }, (_, index) => {
    const next = new Date(weekStart);
    next.setDate(weekStart.getDate() + index);
    return next;
  });
  const today = new Date();

  return (
    <div className="agendaWeekShell">
      {blockedSlots.length > 0 && (
        <div className="blockedStack">
          {blockedSlots.map((blocked) => (
            <div className="blockedBar" key={blocked.id}>
              {formatLocal(blocked.starts_at)} - blokkade: {blocked.reason}
            </div>
          ))}
        </div>
      )}
      <div className="agendaWeekCard">
        <div className="agendaWeekScroller no-scrollbar">
          <div className="agendaWeekGrid">
            <div className="agendaWeekCorner" />
            {days.map((day, index) => {
              const isToday = sameDay(day, today);
              return (
                <div className={isToday ? "agendaDayHeader today" : "agendaDayHeader"} key={day.toISOString()}>
                  <span>{AGENDA_DAYS[index]}</span>
                  <strong>{day.getDate()} {AGENDA_MONTHS[day.getMonth()].toLowerCase()}</strong>
                </div>
              );
            })}
            <div className="agendaTimeGutter">
              {AGENDA_HOURS.map((hour) => (
                <div className="agendaHourLabel" key={hour}>{String(hour).padStart(2, "0")}:00</div>
              ))}
            </div>
            {days.map((day) => (
              <div className="agendaDayColumn" key={day.toISOString()}>
                {AGENDA_HOURS.map((hour) => <div className="agendaHourCell" key={hour} />)}
                {bookings.filter((booking) => sameDay(new Date(booking.starts_at), day)).map((booking) => {
                  const start = new Date(booking.starts_at);
                  const end = new Date(booking.ends_at);
                  const startMin = start.getHours() * 60 + start.getMinutes() - AGENDA_HOURS[0] * 60;
                  const duration = Math.max(15, (end.getTime() - start.getTime()) / 60000);
                  const top = (startMin / 60) * AGENDA_HOUR_PX;
                  const height = Math.max(34, (duration / 60) * AGENDA_HOUR_PX - 2);
                  return (
                    <button
                      key={booking.id}
                      className={`agendaWeekBooking status-${booking.status}`}
                      style={{ top, height }}
                      onClick={() => onSelect(booking)}
                    >
                      <strong>{booking.customer_name || booking.customer_email}</strong>
                      <span>{booking.service_name}</span>
                      {height > 76 && <small>{start.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}</small>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function AgendaMonthGrid({
  bookings,
  blockedSlots,
  date,
  onPickDay,
}: {
  bookings: AdminBooking[];
  blockedSlots: any[];
  date: Date;
  onPickDay: (date: Date) => void;
}) {
  const monthStart = startOfMonth(date);
  const gridStart = startOfWeek(monthStart);
  const today = new Date();
  const cells = Array.from({ length: 42 }, (_, index) => {
    const next = new Date(gridStart);
    next.setDate(gridStart.getDate() + index);
    return next;
  });
  const counts = React.useMemo(() => countAgendaItemsByDay(bookings, blockedSlots), [bookings, blockedSlots]);

  return (
    <div className="agendaMonthShell">
      <div className="agendaMonthCard">
        <div className="agendaMonthWeekdays">
          {AGENDA_DAYS.map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="agendaMonthGrid">
          {cells.map((cell) => {
            const key = amsterdamDateKey(cell);
            const count = counts.get(key) ?? 0;
            const inMonth = cell.getMonth() === date.getMonth();
            const isToday = sameDay(cell, today);
            return (
              <button
                type="button"
                className={[
                  "agendaMonthCell",
                  inMonth ? "" : "outside",
                  isToday ? "today" : "",
                  count > 0 ? "hasItems" : "",
                ].filter(Boolean).join(" ")}
                key={key}
                onClick={() => onPickDay(cell)}
              >
                <span className="agendaMonthDayNumber">{cell.getDate()}</span>
                {count > 0 && (
                  <span className="agendaMonthCount">
                    {count} {count === 1 ? "item" : "items"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function AgendaYearGrid({
  bookings,
  blockedSlots,
  date,
  onPickMonth,
}: {
  bookings: AdminBooking[];
  blockedSlots: any[];
  date: Date;
  onPickMonth: (date: Date) => void;
}) {
  const year = date.getFullYear();
  const today = new Date();
  const daysWithItems = React.useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((booking) => {
      const next = new Date(booking.starts_at);
      const key = amsterdamDateKey(next);
      if (key.slice(0, 4) === String(year)) set.add(key);
    });
    blockedSlots.forEach((blocked) => {
      const next = new Date(blocked.starts_at);
      const key = amsterdamDateKey(next);
      if (key.slice(0, 4) === String(year)) set.add(key);
    });
    return set;
  }, [bookings, blockedSlots, year]);

  return (
    <div className="agendaYearGrid">
      {Array.from({ length: 12 }, (_, monthIndex) => {
        const monthDate = new Date(year, monthIndex, 1);
        const gridStart = startOfWeek(monthDate);
        const cells = Array.from({ length: 42 }, (_, index) => {
          const next = new Date(gridStart);
          next.setDate(gridStart.getDate() + index);
          return next;
        });
        const monthKey = String(monthIndex + 1).padStart(2, "0");
        const yearMonthKey = `${year}-${monthKey}`;
        const monthBookings = bookings.filter((booking) => amsterdamDateKey(new Date(booking.starts_at)).startsWith(yearMonthKey)).length;
        const monthBlocks = blockedSlots.filter((blocked) => amsterdamDateKey(new Date(blocked.starts_at)).startsWith(yearMonthKey)).length;
        const isCurrentMonth = sameMonth(monthDate, today);

        return (
          <button type="button" className={isCurrentMonth ? "agendaYearMonth current" : "agendaYearMonth"} key={monthDate.toISOString()} onClick={() => onPickMonth(monthDate)}>
            <span className="agendaYearMonthHeader">
              <strong>{AGENDA_MONTHS[monthIndex]}</strong>
              {(monthBookings + monthBlocks) > 0 && <small>{monthBookings + monthBlocks}</small>}
            </span>
            <span className="agendaYearMiniWeekdays">
              {AGENDA_DAYS.map((day) => <i key={day}>{day.slice(0, 1)}</i>)}
            </span>
            <span className="agendaYearMiniGrid">
              {cells.map((cell) => {
                const inMonth = cell.getMonth() === monthIndex;
                const isToday = sameDay(cell, today);
                const hasItems = daysWithItems.has(amsterdamDateKey(cell));
                return (
                  <span
                    className={[
                      "agendaYearMiniDay",
                      inMonth ? "" : "outside",
                      isToday ? "today" : "",
                      hasItems && !isToday ? "hasItems" : "",
                    ].filter(Boolean).join(" ")}
                    key={`${monthIndex}-${cell.toISOString()}`}
                  >
                    {cell.getDate()}
                  </span>
                );
              })}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function countAgendaItemsByDay(bookings: AdminBooking[], blockedSlots: any[]) {
  const counts = new Map<string, number>();
  bookings.forEach((booking) => {
    const key = amsterdamDateKey(new Date(booking.starts_at));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  blockedSlots.forEach((blocked) => {
    const key = amsterdamDateKey(new Date(blocked.starts_at));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return counts;
}

function ManualBooking({ services, onClose, onDone }: { services: Service[]; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = React.useState({
    service_id: services[0]?.id ?? "",
    starts_at: "",
    full_name: "",
    email: "",
    phone_e164: "",
  });
  const [message, setMessage] = React.useState("");

  async function createManual() {
    const { data } = await supabase.functions.invoke("admin-manual-booking", { body: form });
    if (data?.status === 201) onDone();
    else setMessage("Tijdstip is al bezet");
  }

  return (
    <div className="modal">
      <div className="modalPanel lovableSheet">
        <h2>Handmatige boeking</h2>
        {message && <div className="notice">{message}</div>}
        <select value={form.service_id} onChange={(event) => setForm({ ...form, service_id: event.target.value })}>
          {services.map((service) => (
            <option value={service.id} key={service.id}>{service.name}</option>
          ))}
        </select>
        <input
          type="datetime-local"
          onChange={(event) => {
            const [datePart, timePart] = event.target.value.split("T");
            setForm({ ...form, starts_at: datePart && timePart ? amsterdamDateTimeToUtcIso(datePart, timePart) : "" });
          }}
        />
        <input placeholder="Naam" onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
        <input placeholder="E-mail" onChange={(event) => setForm({ ...form, email: event.target.value })} />
        <input placeholder="Telefoon" onChange={(event) => setForm({ ...form, phone_e164: event.target.value })} />
        <div className="actions">
          <button className="secondary" onClick={onClose}>Sluiten</button>
          <button className="primary" onClick={() => void createManual()}>Opslaan</button>
        </div>
      </div>
    </div>
  );
}

function AdminAvailability() {
  const cacheKey = "availability";
  const cached = readCache<{ rules: any[]; blocked_slots: any[]; day_overrides: any[] }>(cacheKey);
  const [data, setData] = React.useState(() => cached?.data ?? { rules: [], blocked_slots: [], day_overrides: [] });
  const [rule, setRule] = React.useState({ id: "", weekday: 1, opens_at: "09:00", closes_at: "18:00", is_active: true, max_bookings_per_day: "" });
  const [block, setBlock] = React.useState({ date: isoDate(), start_time: "", end_time: "", note: "" });
  const [override, setOverride] = React.useState({ date: isoDate(), is_closed: false, opens_at: "", closes_at: "", max_bookings: "", note: "" });
  const [range, setRange] = React.useState({ date_from: isoDate(), date_to: addDaysToDateKey(isoDate(), 60) });
  const [conflicts, setConflicts] = React.useState<any[]>([]);
  const [yearSummary, setYearSummary] = React.useState<Array<{ year: number; closed: number; mondaysClosed: number; total: number }>>([]);
  const [scheduleMessage, setScheduleMessage] = React.useState("");
  const [blockMessage, setBlockMessage] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [lastLoadedAt, setLastLoadedAt] = React.useState(cached?.fetchedAt ?? 0);
  const weekdays = ["Zo", "Ma", "Di", "Wo", "Do", "Vr", "Za"];
  const blockCutoff = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const upcomingBlocks = data.blocked_slots.filter((item) => new Date(item.starts_at).getTime() <= blockCutoff);
  const rulesByWeekday = weekdays.map((day, weekday) => ({
    day,
    weekday,
    rules: data.rules
      .filter((currentRule) => currentRule.weekday === weekday)
      .sort((a, b) => String(a.opens_at).localeCompare(String(b.opens_at))),
  }));

  React.useEffect(() => {
    const entry = readCache<typeof data>(cacheKey);
    if (entry) {
      setData(entry.data);
      setLastLoadedAt(entry.fetchedAt);
    }
    void load(false);
    void loadYearSummary();
  }, []);

  async function load(force = false) {
    const entry = readCache<typeof data>(cacheKey);
    if (!force && isCacheFresh(entry)) return;
    setLoading(true);
    try {
      const { data: payload } = await supabase.functions.invoke("admin-manage-availability", { body: { action: "list", payload: range } });
      if (payload?.status === 200) {
        const nextData = {
          rules: payload.rules ?? [],
          blocked_slots: payload.blocked_slots ?? [],
          day_overrides: payload.day_overrides ?? [],
        };
        setData(nextData);
        writeCache(cacheKey, nextData);
        setLastLoadedAt(Date.now());
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadYearSummary() {
    const years = [2026, 2027];
    const summary = await Promise.all(years.map(async (year) => {
      const { data: result } = await supabase.functions.invoke("admin-manage-availability", {
        body: { action: "preview_range", payload: { date_from: `${year}-01-01`, date_to: `${year}-12-31` } },
      });
      const days = Array.isArray(result?.days) ? result.days : [];
      return {
        year,
        total: days.length,
        closed: days.filter((day: any) => !Array.isArray(day.intervals) || day.intervals.length === 0).length,
        mondaysClosed: days.filter((day: any) => {
          const date = new Date(`${day.date}T12:00:00`);
          return date.getDay() === 1 && (!Array.isArray(day.intervals) || day.intervals.length === 0);
        }).length,
      };
    }));
    setYearSummary(summary);
  }

  async function saveRule() {
    setScheduleMessage("");
    if (rule.opens_at >= rule.closes_at) {
      setScheduleMessage("De eindtijd moet na de begintijd liggen.");
      return;
    }
    const existing = data.rules.find((item) => item.id === rule.id);
    const payload = {
      ...rule,
      id: existing?.id ?? rule.id,
      max_bookings_per_day: rule.max_bookings_per_day === "" ? null : Number(rule.max_bookings_per_day),
    };
    const { data: result } = await supabase.functions.invoke("admin-manage-availability", {
      body: { action: existing ? "update_rule" : "create_rule", payload },
    });
    if (result?.status !== 200) {
      setScheduleMessage(result?.code === "INVALID_TIME_RANGE" ? "De eindtijd moet na de begintijd liggen." : "Roosterregel opslaan is niet gelukt.");
      return;
    }
    setRule({ id: "", weekday: 1, opens_at: "09:00", closes_at: "18:00", is_active: true, max_bookings_per_day: "" });
    setScheduleMessage(existing ? "Werkblok bijgewerkt." : "Werkblok toegevoegd.");
    await load(true);
  }

  async function setMaxBookings(weekday: number, value: string) {
    await supabase.functions.invoke("admin-manage-availability", {
      body: {
        action: "set_max_bookings",
        payload: { weekday, max_bookings_per_day: value === "" ? null : Number(value) },
      },
    });
    await load(true);
  }

  async function setWeekdayActive(weekday: number, isActive: boolean) {
    const dayRules = data.rules.filter((item) => item.weekday === weekday);
    if (isActive && dayRules.length === 0) {
      await supabase.functions.invoke("admin-manage-availability", {
        body: {
          action: "create_rule",
          payload: { weekday, opens_at: "09:00", closes_at: "18:00", is_active: true, max_bookings_per_day: null },
        },
      });
    } else {
      await supabase.functions.invoke("admin-manage-availability", {
        body: { action: "set_weekday_active", payload: { weekday, is_active: isActive } },
      });
    }
    setScheduleMessage(isActive ? "Dag opengezet." : "Dag gesloten.");
    await load(true);
  }

  async function deleteRule(id: string) {
    await supabase.functions.invoke("admin-manage-availability", { body: { action: "delete_rule", payload: { id } } });
    if (rule.id === id) setRule({ id: "", weekday: 1, opens_at: "09:00", closes_at: "18:00", is_active: true, max_bookings_per_day: "" });
    setScheduleMessage("Werkblok verwijderd.");
    await load(true);
  }

  async function addBlock() {
    setBlockMessage("");
    if (!block.date || !block.start_time || !block.end_time) {
      setBlockMessage("Vul een datum, begintijd en eindtijd in.");
      return;
    }
    const { data: result, error } = await supabase.functions.invoke("admin-manage-availability", {
      body: {
        action: "create_blocked_slot",
        payload: {
          starts_at: amsterdamDateTimeToUtcIso(block.date, block.start_time),
          ends_at: amsterdamDateTimeToUtcIso(block.date, block.end_time),
          reason: block.note || "Blokkade",
        },
      },
    });
    if (error || result?.status !== 201) {
      setBlockMessage(result?.code === "INVALID_TIME_RANGE" ? "De eindtijd moet na de begintijd liggen." : "Blokkade opslaan is niet gelukt.");
      return;
    }
    setConflicts(result.conflicts ?? []);
    setBlock({ date: isoDate(), start_time: "", end_time: "", note: "" });
    setBlockMessage("Tijdslot geblokkeerd.");
    await load(true);
  }

  async function deleteBlock(id: string) {
    await supabase.functions.invoke("admin-manage-availability", { body: { action: "delete_blocked_slot", payload: { id } } });
    await load(true);
  }

  async function saveOverride() {
    await supabase.functions.invoke("admin-manage-availability", {
      body: {
        action: "set_override",
        payload: {
          date: override.date,
          is_closed: override.is_closed,
          opens_at: override.opens_at || undefined,
          closes_at: override.closes_at || undefined,
          max_bookings: override.max_bookings === "" ? null : Number(override.max_bookings),
          note: override.note || undefined,
        },
      },
    });
    await load(true);
  }

  async function deleteOverride(date: string) {
    await supabase.functions.invoke("admin-manage-availability", { body: { action: "delete_override", payload: { date } } });
    await load(true);
  }

  return (
    <PagePanel
      title="Beschikbaarheid"
      subtitle={`Beheer weekrooster, dag-overrides, maximale boekingen per dag en blokkades${lastLoadedAt ? ` · laatst bijgewerkt ${new Intl.DateTimeFormat("nl-NL", { timeStyle: "short" }).format(lastLoadedAt)}` : ""}.`}
      actions={<RefreshButton loading={loading} onClick={() => { void load(true); void loadYearSummary(); }} />}
    >
      <section className="availabilitySection">
        <h2>Jaarblokkades</h2>
        <p className="text-muted-foreground">Deze controle gebruikt dezelfde backend-resolver als de klantboeking. Een gesloten dag heeft geen boekbare intervallen; bestaande afspraken worden niet automatisch geannuleerd.</p>
        <div className="availabilityRuleGrid">
          {yearSummary.length === 0 ? (
            <EmptyPanel>Jaaroverzicht laden…</EmptyPanel>
          ) : yearSummary.map((summary) => (
            <div className="availabilityDayCard" key={summary.year}>
              <div className="availabilityDayHeader"><span className="availabilityDayName">{summary.year}</span><StatusPill status={summary.closed === summary.total ? "cancelled" : "confirmed"} /></div>
              <strong>{summary.closed}/{summary.total} dagen gesloten</strong>
              <span className="text-muted-foreground">Maandagen gesloten: {summary.mondaysClosed}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="availabilitySection">
      <h2>Weekrooster</h2>
      <p className="text-muted-foreground">Voeg meerdere werkblokken per dag toe, bijvoorbeeld ochtend, middag en avond. Dag-overrides vervangen deze blokken alleen voor die specifieke datum.</p>
      {scheduleMessage && <div className="notice">{scheduleMessage}</div>}
      <div className="actions availabilityForm">
        <select value={rule.weekday} onChange={(event) => setRule({ ...rule, weekday: Number(event.target.value) })}>
          {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}
        </select>
        <input type="time" value={rule.opens_at} onChange={(event) => setRule({ ...rule, opens_at: event.target.value })} />
        <input type="time" value={rule.closes_at} onChange={(event) => setRule({ ...rule, closes_at: event.target.value })} />
        <input type="number" min="0" placeholder="Max boekingen/dag" value={rule.max_bookings_per_day} onChange={(event) => setRule({ ...rule, max_bookings_per_day: event.target.value })} />
        <label><input type="checkbox" checked={rule.is_active} onChange={(event) => setRule({ ...rule, is_active: event.target.checked })} /> Actief</label>
        <button className="primary" onClick={() => void saveRule()}>{rule.id ? "Werkblok bijwerken" : "Werkblok toevoegen"}</button>
        {rule.id && <button className="secondary" onClick={() => setRule({ id: "", weekday: 1, opens_at: "09:00", closes_at: "18:00", is_active: true, max_bookings_per_day: "" })}>Nieuw blok</button>}
      </div>

      <div className="availabilityRuleGrid">
        {rulesByWeekday.map(({ day, weekday, rules }) => {
          const isOpen = rules.some((currentRule) => currentRule.is_active);
          const dayLimit = rules.find((currentRule) => currentRule.max_bookings_per_day !== null && currentRule.max_bookings_per_day !== undefined)?.max_bookings_per_day ?? "";
          return (
          <div className="availabilityDayCard" key={day}>
            <div className="availabilityDayHeader">
              <span className="availabilityDayName">{day}</span>
              <StatusPill status={isOpen ? "confirmed" : "cancelled"} />
            </div>
            <button className={isOpen ? "secondary" : "primary"} onClick={() => void setWeekdayActive(weekday, !isOpen)}>
              {isOpen ? "Dag sluiten" : "Dag openen"}
            </button>
            <div className="availabilityRuleList">
              {rules.length === 0 ? (
                <span className="text-muted-foreground">Geen werkblokken ingesteld.</span>
              ) : rules.map((currentRule) => (
                <div className="availabilityRuleItem" key={currentRule.id}>
                  <strong>{currentRule.opens_at?.slice(0, 5)} - {currentRule.closes_at?.slice(0, 5)}</strong>
                  <span className="text-muted-foreground">Max: {currentRule.max_bookings_per_day ?? "geen limiet"}</span>
                  <span className="text-muted-foreground">{currentRule.is_active ? "Actief" : "Inactief"}</span>
                  <div className="actions">
                    <button className="secondary" onClick={() => setRule({ id: currentRule.id, weekday: currentRule.weekday, opens_at: currentRule.opens_at?.slice(0, 5), closes_at: currentRule.closes_at?.slice(0, 5), is_active: currentRule.is_active, max_bookings_per_day: currentRule.max_bookings_per_day ?? "" })}>Bewerk</button>
                    <button className="danger" onClick={() => void deleteRule(currentRule.id)}>Verwijder</button>
                  </div>
                </div>
              ))}
            </div>
            <input type="number" min="0" placeholder="Max voor hele dag" defaultValue={dayLimit} onBlur={(event) => void setMaxBookings(weekday, event.target.value)} />
            <button className="secondary" onClick={() => setRule({ id: "", weekday, opens_at: "09:00", closes_at: "18:00", is_active: true, max_bookings_per_day: dayLimit })}>Blok toevoegen</button>
          </div>
          );
        })}
      </div>
      </section>

      <section className="availabilitySection">
      <h2>Dag-overrides</h2>
      <div className="actions">
        <input type="date" value={range.date_from} onChange={(event) => setRange({ ...range, date_from: event.target.value })} />
        <input type="date" value={range.date_to} onChange={(event) => setRange({ ...range, date_to: event.target.value })} />
        <button className="secondary" onClick={() => void load(true)}>Periode laden</button>
      </div>

      <div className="formGrid">
        <input type="date" value={override.date} onChange={(event) => setOverride({ ...override, date: event.target.value })} />
        <input type="time" value={override.opens_at} disabled={override.is_closed} onChange={(event) => setOverride({ ...override, opens_at: event.target.value })} />
        <input type="time" value={override.closes_at} disabled={override.is_closed} onChange={(event) => setOverride({ ...override, closes_at: event.target.value })} />
        <input type="number" min="0" placeholder="Max boekingen" value={override.max_bookings} onChange={(event) => setOverride({ ...override, max_bookings: event.target.value })} />
        <input placeholder="Notitie" value={override.note} onChange={(event) => setOverride({ ...override, note: event.target.value })} />
        <label><input type="checkbox" checked={override.is_closed} onChange={(event) => setOverride({ ...override, is_closed: event.target.checked })} /> Gesloten</label>
      </div>
      <button className="primary" onClick={() => void saveOverride()}>Override opslaan</button>

      <div className="table">
        {data.day_overrides.length === 0 ? <EmptyPanel>Geen dag-overrides in deze periode.</EmptyPanel> : data.day_overrides.map((currentOverride) => (
          <div className="tableRow lovableDataRow" key={currentOverride.id}>
            <span>{currentOverride.override_date}</span>
            <span>{currentOverride.is_closed ? "Gesloten" : `${currentOverride.opens_at ?? "-"} - ${currentOverride.closes_at ?? "-"}`}</span>
            <span>Max: {currentOverride.max_bookings ?? "geen limiet"}</span>
            <span>{currentOverride.note ?? ""}</span>
            <button className="danger" onClick={() => void deleteOverride(currentOverride.override_date)}>Verwijder</button>
          </div>
        ))}
      </div>
      </section>

      <section className="availabilitySection">
      <h2>Tijdslot blokkeren</h2>
      <div className="formGrid">
        <input aria-label="Datum" type="date" value={block.date} onChange={(event) => setBlock({ ...block, date: event.target.value })} />
        <input aria-label="Begintijd" type="time" value={block.start_time} onChange={(event) => setBlock({ ...block, start_time: event.target.value })} />
        <input aria-label="Eindtijd" type="time" value={block.end_time} onChange={(event) => setBlock({ ...block, end_time: event.target.value })} />
        <input aria-label="Notitie" placeholder="Notitie, bijvoorbeeld Pauze" value={block.note} onChange={(event) => setBlock({ ...block, note: event.target.value })} />
      </div>
      <button className="primary" onClick={() => void addBlock()}>Tijdslot opslaan</button>
      {blockMessage && <div className="notice">{blockMessage}</div>}
      {conflicts.length > 0 && <div className="notice">Conflicten gevonden: {conflicts.map((conflict) => conflict.customer_name).join(", ")}. Los deze op via boekingsdetails.</div>}

      <h3>Blokkades komende 30 dagen</h3>
      <div className="table">
        {upcomingBlocks.length === 0 ? <EmptyPanel>Geen blokkades in de komende 30 dagen.</EmptyPanel> : upcomingBlocks.map((blocked) => (
          <div className="tableRow lovableDataRow" key={blocked.id}>
            <span>{formatLocal(blocked.starts_at)}</span>
            <span>{formatLocal(blocked.ends_at)}</span>
            <span>{blocked.reason || "Geen notitie"}</span>
            <button className="danger" onClick={() => void deleteBlock(blocked.id)}>Verwijder</button>
          </div>
        ))}
      </div>
      </section>
    </PagePanel>
  );
}

function AdminServices() {
  const cacheKey = "services";
  const cached = readCache<any[]>(cacheKey);
  const [services, setServices] = React.useState<any[]>(() => cached?.data ?? []);
  const [form, setForm] = React.useState<any>({ name: "", description: "", price_cents: 0, duration_minutes: 30, buffer_minutes: 0, deposit_type: "fixed", deposit_value: 0, is_active: true });
  const [loading, setLoading] = React.useState(false);
  const [lastLoadedAt, setLastLoadedAt] = React.useState(cached?.fetchedAt ?? 0);

  React.useEffect(() => {
    const entry = readCache<any[]>(cacheKey);
    if (entry) {
      setServices(entry.data);
      setLastLoadedAt(entry.fetchedAt);
    }
    void load(false);
  }, []);

  async function load(force = false) {
    const entry = readCache<any[]>(cacheKey);
    if (!force && isCacheFresh(entry)) return;
    setLoading(true);
    try {
      const { data } = await supabase.functions.invoke("admin-manage-services", { body: { action: "list" } });
      if (data?.status === 200) {
        setServices(data.services);
        writeCache(cacheKey, data.services);
        setLastLoadedAt(Date.now());
      }
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    await supabase.functions.invoke("admin-manage-services", { body: { action: "upsert", payload: form } });
    setForm({ name: "", description: "", price_cents: 0, duration_minutes: 30, buffer_minutes: 0, deposit_type: "fixed", deposit_value: 0, is_active: true });
    await load(true);
  }

  return (
    <PagePanel title="Diensten" subtitle={`Beheer behandelingen, prijzen en aanbetalingen${lastLoadedAt ? ` · laatst bijgewerkt ${new Intl.DateTimeFormat("nl-NL", { timeStyle: "short" }).format(lastLoadedAt)}` : ""}.`} actions={<><RefreshButton loading={loading} onClick={() => void load(true)} /><button className="primary" onClick={() => setForm({ name: "", description: "", price_cents: 0, duration_minutes: 30, buffer_minutes: 0, deposit_type: "fixed", deposit_value: 0, is_active: true })}><Plus className="h-4 w-4" /> Nieuwe dienst</button></>}>
      <div className="adminTwoColumn servicesLayout">
        <div className="serviceCardsGrid">
          {services.length === 0 ? <EmptyPanel>Geen diensten gevonden.</EmptyPanel> : services.map((service) => (
            <button className="serviceAdminCard" key={service.id} onClick={() => setForm(service)}>
              <div className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-3 min-w-0">
                  <span className="h-10 w-10 shrink-0 rounded-xl bg-primary/15 text-primary grid place-items-center"><Scissors className="h-4 w-4" /></span>
                  <span className="min-w-0">
                    <strong className="block truncateSafe">{service.name}</strong>
                    <small className="block truncateSafe text-muted-foreground">{service.description || `${service.upcoming_count ?? 0} aankomend`}</small>
                  </span>
                </span>
                <StatusPill status={service.is_active ? "confirmed" : "cancelled"} />
              </div>
              <div className="serviceMetricGrid">
                <span><small>Duur</small><strong>{service.duration_minutes} min</strong></span>
                <span><small>Prijs</small><strong>{cents(service.price_cents)}</strong></span>
                <span><small>Aanbetaling</small><strong>{service.deposit_type === "fixed" ? cents(service.deposit_value) : `${service.deposit_value}%`}</strong></span>
              </div>
              <span className="secondary w-full">Bewerken</span>
            </button>
          ))}
        </div>
        <aside className="adminEditorPanel">
          <h2>{form.id ? "Dienst bewerken" : "Nieuwe dienst"}</h2>
          <p>Production velden voor prijs, duur, aanbetaling en actief-status blijven behouden.</p>
          <div className="formGrid">
            <input placeholder="Naam" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            <input placeholder="Prijs in centen" type="number" value={form.price_cents} onChange={(event) => setForm({ ...form, price_cents: Number(event.target.value) })} />
            <input placeholder="Duur" type="number" value={form.duration_minutes} onChange={(event) => setForm({ ...form, duration_minutes: Number(event.target.value) })} />
          </div>
          <div className="actions">
            <select value={form.deposit_type} onChange={(event) => setForm({ ...form, deposit_type: event.target.value })}>
              <option value="fixed">Vast</option>
              <option value="percentage">Percentage</option>
            </select>
            <input placeholder="Aanbetaling" type="number" value={form.deposit_value} onChange={(event) => setForm({ ...form, deposit_value: Number(event.target.value) })} />
            <label><input type="checkbox" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} /> Actief</label>
            <button className="primary" onClick={() => void save()}>Opslaan</button>
          </div>
        </aside>
      </div>
    </PagePanel>
  );
}

function AdminClients() {
  const [q, setQ] = React.useState("");
  const cacheKey = `clients:${q.trim().toLowerCase()}`;
  const cached = readCache<any[]>(cacheKey);
  const [customers, setCustomers] = React.useState<any[]>(() => cached?.data ?? []);
  const [loading, setLoading] = React.useState(false);
  const [lastLoadedAt, setLastLoadedAt] = React.useState(cached?.fetchedAt ?? 0);

  React.useEffect(() => {
    const entry = readCache<any[]>(cacheKey);
    if (entry) {
      setCustomers(entry.data);
      setLastLoadedAt(entry.fetchedAt);
    }
    void load(false, q);
  }, [cacheKey]);

  async function load(force = false, nextQ = q) {
    const nextKey = `clients:${nextQ.trim().toLowerCase()}`;
    const entry = readCache<any[]>(nextKey);
    if (!force && isCacheFresh(entry)) return;
    setLoading(true);
    try {
      const { data } = await supabase.functions.invoke("admin-client-data", {
        body: { action: "list", payload: { q: nextQ } },
      });
      if (data?.status === 200) {
        setCustomers(data.customers);
        writeCache(nextKey, data.customers);
        setLastLoadedAt(Date.now());
      }
    } finally {
      setLoading(false);
    }
  }

  async function update(customer: any, patch: any) {
    await supabase.functions.invoke("admin-client-data", { body: { action: "update", payload: { id: customer.id, ...patch } } });
    await load(true);
  }

  return (
    <PagePanel title="Klanten" subtitle={`Zoek klanten, tegoeden, notities en blokkades${lastLoadedAt ? ` · laatst bijgewerkt ${new Intl.DateTimeFormat("nl-NL", { timeStyle: "short" }).format(lastLoadedAt)}` : ""}.`} mobileActionBar actions={<><div className="relative bookingSearchControl"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input className="pl-10" placeholder="Zoek klant of e-mail" value={q} onChange={(event) => setQ(event.target.value)} /></div><RefreshButton loading={loading} onClick={() => void load(true)} /></>}>
      <div className="table">
        {customers.length === 0 ? <EmptyPanel>Geen klanten gevonden.</EmptyPanel> : customers.map((customer) => {
          const name = customer.full_name || customer.email;
          return (
            <div className="tableRow clientRow lovableDataRow" key={customer.id}>
              <span className="clientIdentity"><AvatarInitials name={name} size="sm" /><strong>{name}</strong></span>
              <span className="truncateSafe">{customer.email}</span>
              <span className="truncateSafe">{customer.phone_e164 || "-"}</span>
              <span>{customer.visit_count} bezoeken</span>
              <span>{customer.last_visit_at ? formatLocal(customer.last_visit_at) : "-"}</span>
              <span>{cents(customer.credit_cents)}</span>
              <label><input type="checkbox" checked={customer.is_blocked} onChange={(event) => void update(customer, { is_blocked: event.target.checked })} /> Geblokkeerd</label>
              <input defaultValue={customer.notes || ""} onBlur={(event) => void update(customer, { notes: event.target.value })} />
            </div>
          );
        })}
      </div>
    </PagePanel>
  );
}

function AdminAnnouncements() {
  const month = new Intl.DateTimeFormat("nl-NL", { month: "long" }).format(new Date());
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [message, setMessage] = React.useState("");

  async function send(action: "test" | "send") {
    if (action === "send" && !window.confirm("Deze aankondiging naar klanten met marketingtoestemming versturen?")) return;
    const { data, error } = await supabase.functions.invoke("send-broadcast", {
      body: { action, title, body, ...(action === "send" ? { confirm_send: true } : {}) },
    });
    setMessage(error
      ? getErrorMessage(error, "De aankondiging kon niet worden verzonden.")
      : `Verzonden: ${data?.sent ?? 0}, mislukt: ${data?.failed ?? 0}`);
  }

  return (
    <PagePanel title="Aankondigingen" subtitle="Maak broadcasts met preview en stuur naar opt-in klanten." actions={<button className="secondary" onClick={() => { setTitle(`De agenda voor ${month} staat open`); setBody(`Je kunt nu boeken via ${window.location.origin}`); }}>Agenda open</button>}>
      {message && <div className="notice">{message}</div>}
      <div className="adminTwoColumn announcementsLayout">
        <section className="adminEditorPanel">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2>Nieuwe aankondiging</h2>
              <p>Versturen gebruikt de bestaande `send-broadcast` function.</p>
            </div>
            <Megaphone className="h-5 w-5 text-primary" />
          </div>
          <input placeholder="Titel" value={title} onChange={(event) => setTitle(event.target.value)} />
          <div className="editorToolbar">
            <button type="button" onClick={() => document.execCommand("bold")}>B</button>
            <button type="button" onClick={() => document.execCommand("italic")}>I</button>
          </div>
          <div className="editor" contentEditable onInput={(event) => setBody(event.currentTarget.innerHTML)}>{body}</div>
          <div className="actions">
            <RefreshButton onClick={() => setMessage("")} />
            <button className="secondary" onClick={() => void send("test")}>Testmail versturen</button>
            <button className="primary" onClick={() => void send("send")}>Broadcast versturen</button>
          </div>
        </section>
        <section className="adminEditorPanel">
          <h2>Preview</h2>
          <div className="preview lovablePreview">
            <h3>{title || "Titel"}</h3>
            <div dangerouslySetInnerHTML={{ __html: body || "Je bericht verschijnt hier..." }} />
          </div>
        </section>
      </div>
    </PagePanel>
  );
}

function AdminReviews() {
  const [reviews, setReviews] = React.useState<any[]>([]);
  const [filter, setFilter] = React.useState("all");
  const [loading, setLoading] = React.useState(false);
  const cacheKey = `reviews:${filter}`;
  const cached = readCache<any[]>(cacheKey);
  const [lastLoadedAt, setLastLoadedAt] = React.useState(cached?.fetchedAt ?? 0);

  React.useEffect(() => {
    const entry = readCache<any[]>(cacheKey);
    if (entry) {
      setReviews(entry.data);
      setLastLoadedAt(entry.fetchedAt);
    }
    void load(false);
  }, [cacheKey]);

  async function load(force = false) {
    const entry = readCache<any[]>(cacheKey);
    if (!force && isCacheFresh(entry)) return;
    setLoading(true);
    try {
      const payload = filter === "all" ? {} : { is_visible: filter === "visible" };
      const { data } = await supabase.functions.invoke("admin-manage-reviews", { body: { action: "list", payload } });
      if (data?.status === 200) {
        setReviews(data.reviews);
        writeCache(cacheKey, data.reviews);
        setLastLoadedAt(Date.now());
      }
    } finally {
      setLoading(false);
    }
  }

  async function toggle(review: any) {
    await supabase.functions.invoke("admin-manage-reviews", {
      body: { action: "toggle", payload: { id: review.id, is_visible: !review.is_visible } },
    });
    await load(true);
  }

  return (
    <PagePanel title="Reviews" subtitle={`Publiceer of verberg klantbeoordelingen${lastLoadedAt ? ` · laatst bijgewerkt ${new Intl.DateTimeFormat("nl-NL", { timeStyle: "short" }).format(lastLoadedAt)}` : ""}.`} actions={<><FilterChips chips={[{ value: "all", label: "Alle reviews" }, { value: "visible", label: "Gepubliceerd" }, { value: "hidden", label: "In behandeling" }]} value={filter} onChange={setFilter} className="adminChips" /><RefreshButton loading={loading} onClick={() => void load(true)} /></>}>
      <div className="reviewCardsGrid">
        {reviews.length === 0 ? <EmptyPanel>Geen reviews gevonden.</EmptyPanel> : reviews.map((review) => (
          <div className="reviewAdminCard" key={review.id}>
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <strong className="block truncateSafe">{review.full_name || review.email}</strong>
                <small className="block truncateSafe text-muted-foreground">
                  {review.starts_at
                    ? `${review.service_name ?? "Afspraak"} - ${formatLocal(review.starts_at)}`
                    : `Historische review${review.historical_period ? ` - ${review.historical_period}` : ""}`}
                </small>
              </span>
              <Stars value={review.rating} />
            </div>
            <p>{review.body}</p>
            <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">{review.is_visible ? "Zichtbaar op site" : "Verborgen"}</span>
              <label><input type="checkbox" checked={review.is_visible} onChange={() => void toggle(review)} /> Gepubliceerd</label>
            </div>
          </div>
        ))}
      </div>
    </PagePanel>
  );
}

function AdminStats() {
  const now = new Date();
  const defaultRange = monthRange(now);
  const [from, setFrom] = React.useState(defaultRange.start);
  const [to, setTo] = React.useState(defaultRange.end);
  const cacheKey = `stats:${from}:${to}`;
  const cached = readCache<{ stats: any; mollie: any }>(cacheKey);
  const [stats, setStats] = React.useState<any>(cached?.data?.stats ?? null);
  const [mollie, setMollie] = React.useState<any>(cached?.data?.mollie ?? null);
  const [loading, setLoading] = React.useState(false);
  const [invoiceSending, setInvoiceSending] = React.useState(false);
  const [invoiceMessage, setInvoiceMessage] = React.useState("");
  const [lastLoadedAt, setLastLoadedAt] = React.useState(cached?.fetchedAt ?? 0);

  React.useEffect(() => {
    const entry = readCache<{ stats: any; mollie: any }>(cacheKey);
    if (entry) {
      setStats(entry.data.stats);
      setMollie(entry.data.mollie);
      setLastLoadedAt(entry.fetchedAt);
    }
    void load(false);
  }, [cacheKey]);

  async function load(force = false) {
    const entry = readCache<{ stats: any; mollie: any }>(cacheKey);
    if (!force && isCacheFresh(entry)) return;
    setLoading(true);
    try {
      const body = { date_from: amsterdamDateTimeToUtcIso(from), date_to: amsterdamDateTimeToUtcIso(to) };
      const [{ data: statsData }, { data: mollieData }] = await Promise.all([
        supabase.functions.invoke("admin-stats", { body }),
        supabase.functions.invoke("admin-mollie-payments", { body }),
      ]);
      if (statsData?.status === 200 || mollieData?.status === 200) {
        const nextData = { stats: statsData, mollie: mollieData };
        if (statsData?.status === 200) setStats(statsData);
        if (mollieData?.status === 200) setMollie(mollieData);
        writeCache(cacheKey, nextData);
        setLastLoadedAt(Date.now());
      }
    } finally {
      setLoading(false);
    }
  }

  async function sendMonthlyInvoice() {
    if (!window.confirm("De maandfactuur per e-mail versturen?")) return;
    setInvoiceSending(true);
    setInvoiceMessage("");
    try {
      const { data, error } = await supabase.functions.invoke("send-monthly-invoice", { body: { action: "send", confirm_send: true } });
      if (error || data?.success !== true) {
        throw error ?? new Error(data?.code ?? "SEND_FAILED");
      }
      setInvoiceMessage(`Maandfactuur verstuurd voor ${data.period_label}.`);
    } catch (error) {
      setInvoiceMessage(getErrorMessage(error, "Versturen van de maandfactuur is niet gelukt."));
    } finally {
      setInvoiceSending(false);
    }
  }

  const paidPayments = (mollie?.payments ?? []).filter((payment: any) => payment.status === "paid");
  const totals = paidPayments.reduce((result: { collected: number; mollieFees: number; platformFees: number }, payment: any) => {
    result.collected += payment.amount_cents ?? 0;
    result.mollieFees += Math.round(29 + (payment.amount_cents ?? 0) * 0.012);
    result.platformFees += payment.platform_fee_cents ?? 0;
    return result;
  }, { collected: 0, mollieFees: 0, platformFees: 0 });
  const netToBarber = Math.max(totals.collected - totals.mollieFees - totals.platformFees, 0);
  const invoiceSummary = buildInvoiceSummary(paidPayments, dateKeyToUtcNoon(from));

  return (
    <PagePanel title="Statistieken" subtitle={`Live omzet, boekingen en klanttrends${lastLoadedAt ? ` · laatst bijgewerkt ${new Intl.DateTimeFormat("nl-NL", { timeStyle: "short" }).format(lastLoadedAt)}` : ""}.`} mobileActionBar actions={<><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /><RefreshButton loading={loading} onClick={() => void load(true)} /></>}>
      {stats ? (
        <div className="metrics adminMetrics lovableMetrics statsKpiGrid">
          <KPICard label="Boekingen" value={String(stats.bookings.total)} icon={CalendarDays} />
          <KPICard label="No-show" value={`${stats.no_show_pct}%`} icon={Clock} positive={false} />
          <KPICard label="Aanbetalingen" value={cents(stats.deposit_revenue_cents)} icon={ShoppingBag} />
          <KPICard label="Platform fee" value={cents(stats.platform_fee_cents)} icon={BarChart3} />
          <KPICard label="Terugkeer" value={`${stats.return_rate_pct}%`} icon={Users} />
          <KPICard label="Nieuwe klanten" value={String(stats.new_customers)} icon={Users} />
        </div>
      ) : <EmptyPanel>Statistieken laden...</EmptyPanel>}

      {mollie ? (
        <>
          <h2 className="sectionTitle">Maandoverzicht Mollie</h2>
          <div className="metrics adminMetrics lovableMetrics">
            <KPICard label="Totaal ontvangen deze maand" value={cents(totals.collected)} icon={ShoppingBag} />
            <KPICard label="Mollie-kosten deze maand" value={cents(totals.mollieFees)} icon={BarChart3} />
            <KPICard label="Van Appiah-fee deze maand" value={cents(totals.platformFees)} icon={BarChart3} />
            <KPICard label="Netto naar kapper deze maand" value={cents(netToBarber)} icon={Users} />
          </div>

          <h2 className="sectionTitle">Maandfactuur</h2>
          <div className="table">
            <div className="tableRow lovableDataRow">
              <span>Periode</span>
              <strong>{invoiceSummary.periodLabel}</strong>
            </div>
            <div className="tableRow lovableDataRow">
              <span>Aantal bevestigde boekingen</span>
              <strong>{invoiceSummary.bookingCount}</strong>
            </div>
            <div className="tableRow lovableDataRow">
              <span>Totale aanbetalingen ontvangen</span>
              <strong>{cents(invoiceSummary.depositsCents)}</strong>
            </div>
            <div className="tableRow lovableDataRow">
              <span>Van Appiah fee excl. BTW</span>
              <strong>{cents(invoiceSummary.feeExVatCents)}</strong>
            </div>
            <div className="tableRow lovableDataRow">
              <span>BTW 21%</span>
              <strong>{cents(invoiceSummary.vatCents)}</strong>
            </div>
            <div className="tableRow lovableDataRow">
              <span>Totaal incl. BTW</span>
              <strong>{cents(invoiceSummary.totalInclVatCents)}</strong>
            </div>
          </div>
          <div className="actions">
            <button className="primary" onClick={() => void sendMonthlyInvoice()} disabled={invoiceSending}>
              {invoiceSending ? "Factuur wordt verstuurd..." : "Verstuur maandfactuur"}
            </button>
          </div>
          {invoiceMessage ? <div className="notice">{invoiceMessage}</div> : null}

          <h2 className="sectionTitle">Mollie-betalingen</h2>
          <div className="table molliePaymentsTable">
            {mollie.payments.length === 0 ? <EmptyPanel>Geen Mollie-betalingen in deze periode.</EmptyPanel> : <>
              <div className="tableRow lovableDataRow molliePaymentRow molliePaymentHeader text-white">
                <span>Klant</span><span>Dienst</span><span>Aanbetaling</span><span>Mollie-kosten</span><span>Van Appiah-fee</span><span>Netto kapper</span><span>Modus</span><span>Status</span>
              </div>
              {mollie.payments.map((payment: any) => {
                const mollieFee = payment.status === "paid" ? Math.round(29 + (payment.amount_cents ?? 0) * 0.012) : 0;
                const platformFee = payment.status === "paid" ? payment.platform_fee_cents ?? 0 : 0;
                const net = Math.max((payment.amount_cents ?? 0) - mollieFee - platformFee, 0);
                return (
                  <div className="tableRow lovableDataRow molliePaymentRow text-white" key={payment.id}>
                    <span>{payment.customer_name || payment.customer_email}</span>
                    <span>{payment.service_name}</span>
                    <span>{cents(payment.amount_cents)}</span>
                    <span>{cents(mollieFee)} <small>(schatting)</small></span>
                    <span>{cents(platformFee)}</span>
                    <span>{cents(net)}</span>
                    <span>{payment.payment_mode === "live" ? "Live" : "Test"}</span>
                    <StatusPill status={payment.status} />
                  </div>
                );
              })}
            </>}
          </div>
        </>
      ) : null}
    </PagePanel>
  );
}

function AdminInvoices() {
  const now = new Date();
  const defaultRange = monthRange(now);
  const [from, setFrom] = React.useState(defaultRange.start);
  const [to, setTo] = React.useState(defaultRange.end);
  const cacheKey = `invoices:${from}:${to}`;
  const cached = readCache<{ mollie: any; invoices: PlatformInvoice[] }>(cacheKey);
  const [mollie, setMollie] = React.useState<any>(cached?.data?.mollie ?? null);
  const [invoices, setInvoices] = React.useState<PlatformInvoice[]>(cached?.data?.invoices ?? []);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [invoiceSending, setInvoiceSending] = React.useState(false);
  const [invoiceMessage, setInvoiceMessage] = React.useState("");
  const [showAllTransactions, setShowAllTransactions] = React.useState(false);
  const [expandedPaymentId, setExpandedPaymentId] = React.useState<string | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = React.useState(cached?.fetchedAt ?? 0);

  React.useEffect(() => {
    const entry = readCache<{ mollie: any; invoices: PlatformInvoice[] }>(cacheKey);
    if (entry) {
      setMollie(entry.data.mollie);
      setInvoices(entry.data.invoices);
      setLastLoadedAt(entry.fetchedAt);
    }
    void load(false);
  }, [cacheKey]);

  async function load(force = false) {
    const entry = readCache<{ mollie: any; invoices: PlatformInvoice[] }>(cacheKey);
    if (!force && isCacheFresh(entry)) return;
    setLoading(true);
    setError("");
    try {
      const body = { date_from: amsterdamDateTimeToUtcIso(from), date_to: amsterdamDateTimeToUtcIso(to) };
      const [{ data: mollieData, error: mollieError }, { data: invoiceData, error: invoiceError }] = await Promise.all([
        supabase.functions.invoke("admin-mollie-payments", { body }),
        supabase.functions.invoke("admin-platform-invoices", { body: { limit: 24 } }),
      ]);
      if (mollieError || mollieData?.status !== 200) throw mollieError ?? new Error(mollieData?.code ?? "MOLLIE_PAYMENTS_FAILED");
      if (invoiceError || invoiceData?.status !== 200) throw invoiceError ?? new Error(invoiceData?.code ?? "INVOICES_FAILED");
      const nextData = { mollie: mollieData, invoices: invoiceData.invoices ?? [] };
      setMollie(nextData.mollie);
      setInvoices(nextData.invoices);
      writeCache(cacheKey, nextData);
      setLastLoadedAt(Date.now());
    } catch (err) {
      setError(getErrorMessage(err, "Factuurgegevens laden is niet gelukt."));
    } finally {
      setLoading(false);
    }
  }

  async function sendMonthlyInvoice() {
    if (!window.confirm("De maandfactuur per e-mail versturen?")) return;
    setInvoiceSending(true);
    setInvoiceMessage("");
    try {
      const { data, error: sendError } = await supabase.functions.invoke("send-monthly-invoice", { body: { action: "send", confirm_send: true } });
      if (sendError || data?.success !== true) throw sendError ?? new Error(data?.code ?? "SEND_FAILED");
      setInvoiceMessage(`Maandfactuur verstuurd voor ${data.period_label}.`);
      await load(true);
    } catch (err) {
      setInvoiceMessage(getErrorMessage(err, "Versturen van de maandfactuur is niet gelukt."));
    } finally {
      setInvoiceSending(false);
    }
  }

  const livePaidPayments: MollieAdminPayment[] = (mollie?.payments ?? []).filter((payment: MollieAdminPayment) => payment.payment_mode === "live" && payment.status === "paid");
  const invoiceSummary = buildInvoiceSummary(livePaidPayments, dateKeyToUtcNoon(from));
  const currentInvoice = invoices.find((invoice) => invoice.payment_mode === "live" && invoice.period_start >= from && invoice.period_start < to);
  const currentStatus = currentInvoice?.status ?? "in_progress";
  const allPayments = ((mollie?.payments ?? []) as MollieAdminPayment[]);
  const visiblePayments = showAllTransactions ? allPayments : allPayments.slice(0, 6);
  const currentPeriodLabel = invoiceSummary.periodLabel;

  return (
    <PagePanel
      title="Facturen"
      subtitle={`Application fees, BTW en maandfacturen${lastLoadedAt ? ` · laatst bijgewerkt ${new Intl.DateTimeFormat("nl-NL", { timeStyle: "short" }).format(lastLoadedAt)}` : ""}.`}
      mobileActionBar
      actions={<><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /><RefreshButton loading={loading} onClick={() => void load(true)} /></>}
    >
      <div className="invoicePage">
        {error ? <div className="dangerNotice invoiceAlert">Factuurgegevens laden is niet gelukt. Probeer opnieuw met Vernieuwen.</div> : null}

        {loading && !mollie ? (
          <InvoiceSkeleton />
        ) : (
          <>
            <section className="invoiceTopGrid">
              <div className="invoiceHeroCard">
                <div className="invoiceHeroTop">
                  <div>
                    <span className="invoiceEyebrow">Huidige factuurperiode</span>
                    <h2>{currentPeriodLabel}</h2>
                  </div>
                  <span className={`invoiceStatusPill ${currentStatus === "open" ? "open" : "progress"}`}>
                    {formatInvoiceStatus(currentStatus)}
                  </span>
                </div>
                <div className="invoiceHeroTotal">
                  <span>Totaal incl. BTW</span>
                  <strong>{cents(invoiceSummary.totalInclVatCents)}</strong>
                  <p>{invoiceSummary.bookingCount} betaalde live transacties · {cents(invoiceSummary.depositsCents)} ontvangen aanbetalingen</p>
                </div>
                <div className="invoiceMetricStrip">
                  <div>
                    <span>Application fees</span>
                    <strong>{cents(invoiceSummary.feeExVatCents)}</strong>
                  </div>
                  <div>
                    <span>BTW 21%</span>
                    <strong>{cents(invoiceSummary.vatCents)}</strong>
                  </div>
                  <div>
                    <span>Transacties</span>
                    <strong>{invoiceSummary.bookingCount}</strong>
                  </div>
                </div>
              </div>

              <aside className="invoiceSideStack">
                <div className="invoiceBreakdownCard">
                  <div className="invoiceCardHeader">
                    <h3>Opbouw factuurbedrag</h3>
                    <span>{currentInvoice ? formatInvoicePeriod(currentInvoice) : "Nog geen record"}</span>
                  </div>
                  <dl className="invoiceBreakdownList">
                    <div><dt>Application fees excl. BTW</dt><dd>{cents(invoiceSummary.feeExVatCents)}</dd></div>
                    <div><dt>BTW 21%</dt><dd>{cents(invoiceSummary.vatCents)}</dd></div>
                    <div><dt>Betaalde transacties</dt><dd>{invoiceSummary.bookingCount}</dd></div>
                    <div><dt>Ontvangen aanbetalingen</dt><dd>{cents(invoiceSummary.depositsCents)}</dd></div>
                    <div className="total"><dt>Totaal incl. BTW</dt><dd>{cents(invoiceSummary.totalInclVatCents)}</dd></div>
                  </dl>
                </div>

                <div className="invoiceDocumentCard">
                  <div>
                    <h3>Factuurdocument</h3>
                    <p>Er wordt momenteel nog geen PDF gegenereerd.</p>
                  </div>
                  <button type="button" className="secondary" disabled>
                    <Download className="h-4 w-4" />
                    PDF nog niet beschikbaar
                  </button>
                </div>

                <div className="invoiceActionCard">
                  <button className="primary" onClick={() => void sendMonthlyInvoice()} disabled={invoiceSending}>
                    <Mail className={invoiceSending ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
                    {invoiceSending ? "Factuur wordt verstuurd..." : "Verstuur maandfactuur"}
                  </button>
                  {invoiceMessage ? <p>{invoiceMessage}</p> : <p>Verstuurt de bestaande maandelijkse e-mailsamenvatting via de productie-functie.</p>}
                </div>
              </aside>
            </section>

            {invoiceSummary.bookingCount === 0 ? (
              <div className="notice">Geen betaalde live Mollie-transacties in deze periode.</div>
            ) : null}

            <section className="invoiceSection">
              <div className="invoiceSectionHeader">
                <div>
                  <h2>Factuurhistorie</h2>
                  <p>Vastgelegde platformfacturen uit de productie database.</p>
                </div>
              </div>
              {invoices.length === 0 ? (
                <EmptyPanel>Er zijn nog geen platformfacturen vastgelegd.</EmptyPanel>
              ) : (
                <>
                  <div className="invoiceHistoryCards">
                    {invoices.map((invoice) => <InvoiceHistoryCard invoice={invoice} key={invoice.id} />)}
                  </div>
                  <div className="invoiceHistoryTableDesktop">
                    <div className="invoiceTableHeader">
                      <span>Periode</span><span>Fees · BTW</span><span>Totaal</span><span>Status</span><span>Document</span>
                    </div>
                    {invoices.map((invoice) => (
                      <div className="invoiceTableRow" key={invoice.id}>
                        <strong>{formatInvoicePeriod(invoice)}</strong>
                        <span>{cents(invoice.platform_fee_ex_vat)} · {cents(invoice.vat_amount)}</span>
                        <span>{cents(invoice.total_inc_vat)}</span>
                        <span>{formatInvoiceStatus(invoice.status)}</span>
                        <span>{invoice.pdf_url ? "PDF beschikbaar" : "Geen PDF"}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section className="invoiceSection">
              <div className="invoiceSectionHeader">
                <div>
                  <h2>Transactiedetails</h2>
                  <p>Alle betalingen in de geselecteerde periode, rechtstreeks uit de Mollie-admin endpoint.</p>
                </div>
                {allPayments.length > 6 ? (
                  <button type="button" className="secondary" onClick={() => setShowAllTransactions((value) => !value)}>
                    {showAllTransactions ? "Toon minder" : `Toon alle ${allPayments.length}`}
                  </button>
                ) : null}
              </div>

              {allPayments.length === 0 ? (
                <EmptyPanel>Geen Mollie-betalingen in deze periode.</EmptyPanel>
              ) : (
                <>
                  <div className="invoiceTransactionCards">
                    {visiblePayments.map((payment) => (
                      <InvoiceTransactionCard
                        payment={payment}
                        expanded={expandedPaymentId === payment.id}
                        onToggle={() => setExpandedPaymentId((current) => current === payment.id ? null : payment.id)}
                        key={payment.id}
                      />
                    ))}
                  </div>
                  <div className="invoiceTransactionTableDesktop">
                    <div className="invoiceTableHeader">
                      <span>Klant</span><span>Datum</span><span>Dienst</span><span>Bedrag</span><span>Fee</span><span>Status</span>
                    </div>
                    {visiblePayments.map((payment) => (
                      <div className="invoiceTableRow" key={payment.id}>
                        <strong className="truncateSafe">{payment.customer_name || payment.customer_email || "-"}</strong>
                        <span>{formatLocal(payment.paid_at ?? payment.created_at)}</span>
                        <span className="truncateSafe">{payment.service_name || "-"}</span>
                        <span>{cents(payment.amount_cents ?? 0)}</span>
                        <span>{payment.payment_mode === "live" && payment.status === "paid" ? cents(payment.platform_fee_cents ?? 0) : cents(0)}</span>
                        <span>{payment.status}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </PagePanel>
  );
}

function InvoiceSkeleton() {
  return (
    <div className="invoicePage">
      <div className="invoiceTopGrid">
        <div className="invoiceHeroCard skeletonCard">
          <div className="skeletonLine short" />
          <div className="skeletonLine title" />
          <div className="skeletonLine amount" />
          <div className="invoiceMetricStrip">
            <div className="skeletonLine" />
            <div className="skeletonLine" />
            <div className="skeletonLine" />
          </div>
        </div>
        <div className="invoiceSideStack">
          <div className="invoiceBreakdownCard skeletonCard"><div className="skeletonLine title" /><div className="skeletonLine" /><div className="skeletonLine" /></div>
          <div className="invoiceDocumentCard skeletonCard"><div className="skeletonLine title" /><div className="skeletonLine" /></div>
        </div>
      </div>
    </div>
  );
}

function InvoiceHistoryCard({ invoice }: { invoice: PlatformInvoice }) {
  return (
    <article className="invoiceHistoryCard">
      <div>
        <span>{formatInvoicePeriod(invoice)}</span>
        <strong>{cents(invoice.total_inc_vat)}</strong>
      </div>
      <dl>
        <div><dt>Fees · BTW</dt><dd>{cents(invoice.platform_fee_ex_vat)} · {cents(invoice.vat_amount)}</dd></div>
        <div><dt>Status</dt><dd>{formatInvoiceStatus(invoice.status)}</dd></div>
        <div><dt>Document</dt><dd>{invoice.pdf_url ? "PDF beschikbaar" : "Geen PDF"}</dd></div>
      </dl>
    </article>
  );
}

function InvoiceTransactionCard({ payment, expanded, onToggle }: { payment: MollieAdminPayment; expanded: boolean; onToggle: () => void }) {
  const fee = payment.payment_mode === "live" && payment.status === "paid" ? payment.platform_fee_cents ?? 0 : 0;
  return (
    <article className="invoiceTransactionCard">
      <button type="button" onClick={onToggle}>
        <span>
          <strong>{payment.customer_name || payment.customer_email || "-"}</strong>
          <small>{formatLocal(payment.paid_at ?? payment.created_at)} · {payment.service_name || "-"}</small>
        </span>
        <span>
          <strong>{cents(payment.amount_cents ?? 0)}</strong>
          <small>{payment.status}</small>
        </span>
        {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {expanded ? (
        <dl>
          <div><dt>Application fee</dt><dd>{cents(fee)}</dd></div>
          <div><dt>Betaling ID</dt><dd>{payment.mollie_payment_id || "-"}</dd></div>
          <div><dt>Modus</dt><dd>{payment.payment_mode === "live" ? "Live" : "Test"}</dd></div>
          <div><dt>Betaaltijd</dt><dd>{payment.paid_at ? formatLocal(payment.paid_at) : "-"}</dd></div>
          <div><dt>E-mail</dt><dd>{payment.customer_email || "-"}</dd></div>
        </dl>
      ) : null}
    </article>
  );
}

function formatInvoiceStatus(status: string) {
  const labels: Record<string, string> = {
    in_progress: "In opbouw",
    open: "Open",
  };
  return labels[status] ?? status;
}

function formatInvoicePeriod(invoice: PlatformInvoice) {
  const start = new Date(`${invoice.period_start}T00:00:00`);
  const formatter = new Intl.DateTimeFormat("nl-NL", { month: "long", year: "numeric" });
  return Number.isNaN(start.getTime()) ? `${invoice.period_start} - ${invoice.period_end}` : formatter.format(start);
}

function AdminWebshop() {
  const [tab, setTab] = React.useState<"products" | "orders">("products");
  const productsCacheKey = "webshop:products";
  const ordersCacheKey = "webshop:orders";
  const cachedProducts = readCache<Product[]>(productsCacheKey);
  const cachedOrders = readCache<any[]>(ordersCacheKey);
  const [products, setProducts] = React.useState<Product[]>(() => cachedProducts?.data ?? []);
  const [orders, setOrders] = React.useState<any[]>(() => cachedOrders?.data ?? []);
  const [form, setForm] = React.useState<any>({ name: "", description: "", price_cents: 0, stock: 0, stock_adjustment: 0, is_active: true, category: "general", image_paths: [] });
  const [message, setMessage] = React.useState("");
  const [productSearch, setProductSearch] = React.useState("");
  const [productStatus, setProductStatus] = React.useState("all");
  const [loadingProducts, setLoadingProducts] = React.useState(false);
  const [loadingOrders, setLoadingOrders] = React.useState(false);
  const [lastLoadedAt, setLastLoadedAt] = React.useState(Math.max(cachedProducts?.fetchedAt ?? 0, cachedOrders?.fetchedAt ?? 0));

  React.useEffect(() => {
    const productEntry = readCache<Product[]>(productsCacheKey);
    const orderEntry = readCache<any[]>(ordersCacheKey);
    if (productEntry) setProducts(productEntry.data);
    if (orderEntry) setOrders(orderEntry.data);
    if (productEntry || orderEntry) setLastLoadedAt(Math.max(productEntry?.fetchedAt ?? 0, orderEntry?.fetchedAt ?? 0));
    void Promise.all([loadProducts(false), loadOrders(false)]);
  }, []);

  async function loadProducts(force = false) {
    const entry = readCache<Product[]>(productsCacheKey);
    if (!force && isCacheFresh(entry)) return;
    setLoadingProducts(true);
    try {
      const { data } = await supabase.functions.invoke("admin-manage-products", { body: { action: "list" } });
      if (data?.status === 200) {
        setProducts(data.products);
        writeCache(productsCacheKey, data.products);
        setLastLoadedAt(Date.now());
      }
    } finally {
      setLoadingProducts(false);
    }
  }

  async function loadOrders(force = false) {
    const entry = readCache<any[]>(ordersCacheKey);
    if (!force && isCacheFresh(entry)) return;
    setLoadingOrders(true);
    try {
      const { data } = await supabase.functions.invoke("admin-manage-orders", { body: { action: "list", payload: {} } });
      if (data?.status === 200) {
        setOrders(data.orders);
        writeCache(ordersCacheKey, data.orders);
        setLastLoadedAt(Date.now());
      }
    } finally {
      setLoadingOrders(false);
    }
  }

  async function saveProduct() {
    await supabase.functions.invoke("admin-manage-products", { body: { action: "upsert", payload: form } });
    setForm({ name: "", description: "", price_cents: 0, stock: 0, stock_adjustment: 0, is_active: true, category: "general", image_paths: [] });
    await loadProducts(true);
  }

  async function updateOrder(order: any, status: string) {
    await supabase.functions.invoke("admin-manage-orders", { body: { action: "update_status", payload: { order_id: order.id, status } } });
    await loadOrders(true);
  }

  async function cancelOrder(order: any) {
    const { data } = await supabase.functions.invoke("admin-manage-orders", { body: { action: "cancel_order", payload: { order_id: order.id } } });
    setMessage(data?.status === 200 ? "Bestelling geannuleerd." : "Annuleren lukte niet.");
    await loadOrders(true);
  }

  const imagePath = form.image_paths?.[0] ?? "";
  const tabOptions = [
    { value: "products", label: "Producten", count: products.length },
    { value: "orders", label: "Bestellingen", count: orders.length },
  ];
  const productStatusOptions = [
    { value: "all", label: `Alle producten (${products.length})` },
    { value: "active", label: "Actief" },
    { value: "inactive", label: "Inactief" },
    { value: "low", label: "Lage voorraad" },
    { value: "out", label: "Uitverkocht" },
  ];
  const filteredProducts = products.filter((product) => {
    const text = `${product.name} ${product.description ?? ""} ${product.category}`.toLowerCase();
    if (productSearch && !text.includes(productSearch.trim().toLowerCase())) return false;
    if (productStatus === "active" && product.is_active === false) return false;
    if (productStatus === "inactive" && product.is_active !== false) return false;
    if (productStatus === "low" && !(product.stock > 0 && product.stock < 5)) return false;
    if (productStatus === "out" && product.stock > 0) return false;
    return true;
  });

  return (
    <PagePanel title="Webshop" subtitle={`Producten, voorraad en afhaalorders${lastLoadedAt ? ` · laatst bijgewerkt ${new Intl.DateTimeFormat("nl-NL", { timeStyle: "short" }).format(lastLoadedAt)}` : ""}.`} mobileActionBar actions={<><MobileSelectFilter label="Weergave" value={tab} options={tabOptions} onChange={(next) => setTab(next as "products" | "orders")} className="mobileOnlyControl" /><FilterChips chips={tabOptions} value={tab} onChange={(next) => setTab(next as "products" | "orders")} className="adminChips desktopActionOnly" /><RefreshButton loading={loadingProducts || loadingOrders} onClick={() => void Promise.all([loadProducts(true), loadOrders(true)])} /></>}>
      {message && <div className="notice">{message}</div>}
      {tab === "products" ? (
        <div className="webshopProductsLayout">
          <div className="webshopProductList">
            <div className="actions webshopFilters">
              <div className="relative bookingSearchControl">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input className="pl-10" placeholder="Zoek product of categorie" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} />
              </div>
              <MobileSelectFilter label="Status" value={productStatus} options={productStatusOptions} onChange={setProductStatus} className="mobileOnlyControl" />
              <FilterChips chips={productStatusOptions} value={productStatus} onChange={setProductStatus} className="adminChips desktopActionOnly" />
              <button className="primary newProductButton" onClick={() => setForm({ name: "", description: "", price_cents: 0, stock: 0, stock_adjustment: 0, is_active: true, category: "general", image_paths: [] })}><Plus className="h-4 w-4" /> Nieuw product</button>
            </div>
            <div className="table">
              {filteredProducts.length === 0 ? <EmptyPanel>Geen producten gevonden.</EmptyPanel> : filteredProducts.map((product) => (
                <button className="tableRow lovableDataRow productAdminRow" key={product.id} onClick={() => setForm({ ...product, stock_adjustment: 0 })}>
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="h-12 w-12 shrink-0 rounded-xl bg-muted grid place-items-center"><ImageIcon className="h-5 w-5 text-muted-foreground" /></span>
                    <span className="min-w-0">
                      <strong className="block truncateSafe">{product.name}</strong>
                      <small className="block truncateSafe text-muted-foreground">{product.description || product.category}</small>
                    </span>
                  </span>
                  <span>{cents(product.price_cents)}</span>
                  <span><Package className="inline h-3.5 w-3.5" /> Stock {product.stock}</span>
                  <span className="truncateSafe">{product.category}</span>
                  <StatusPill status={product.is_active ? "confirmed" : "cancelled"} />
                  <Pencil className="h-4 w-4 text-muted-foreground" />
                </button>
              ))}
            </div>
          </div>
          <aside className="webshopEditorPanel">
            <h2>{form.id ? "Product bewerken" : "Nieuw product"}</h2>
            <p>Wijzigingen worden opgeslagen via de bestaande production product-handler.</p>
            <div className="formGrid">
              <input placeholder="Naam" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              <input placeholder="Prijs centen" type="number" value={form.price_cents} onChange={(event) => setForm({ ...form, price_cents: Number(event.target.value) })} />
              <input placeholder="Voorraad" type="number" value={form.stock} onChange={(event) => setForm({ ...form, stock: Number(event.target.value) })} />
              <input placeholder="Afbeelding URL of storage-pad" value={imagePath} onChange={(event) => setForm({ ...form, image_paths: event.target.value ? [event.target.value] : [] })} />
            </div>
            <div className="actions">
              <input placeholder="Stock +/-" type="number" value={form.stock_adjustment} onChange={(event) => setForm({ ...form, stock_adjustment: Number(event.target.value) })} />
              <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                <option value="general">Algemeen</option>
                <option value="sealed_cosmetics">Verzegelde cosmetica</option>
              </select>
              <label><input type="checkbox" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} /> Actief</label>
              <button className="primary" onClick={() => void saveProduct()}>Product opslaan</button>
            </div>
          </aside>
        </div>
      ) : (
        <div className="table">
          {orders.length === 0 ? <EmptyPanel>Geen bestellingen gevonden.</EmptyPanel> : orders.map((order) => (
            <div className="tableRow lovableDataRow orderAdminRow" key={order.id}>
              <span className="truncateSafe">{order.email}</span>
              <span className="truncateSafe">{order.items_summary}</span>
              <span>{cents(order.total_cents)}</span>
              <StatusPill status={order.status} />
              <div className="actions">
                {order.status === "paid" && <button className="primary" onClick={() => void updateOrder(order, "ready_for_pickup")}>Klaar voor afhalen</button>}
                {order.status === "ready_for_pickup" && <button className="primary" onClick={() => void updateOrder(order, "picked_up")}>Opgehaald</button>}
                {["paid", "ready_for_pickup"].includes(order.status) && <button className="danger" onClick={() => void cancelOrder(order)}>Annuleren</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </PagePanel>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <div className="stars" aria-label={`${value} van 5 sterren`}>
      {[1, 2, 3, 4, 5].map((star) => <Star key={star} size={18} className={star <= value ? "starIcon active" : "starIcon"} fill="currentColor" />)}
    </div>
  );
}

function formatLocal(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("nl-NL", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: ADMIN_TIME_ZONE,
  }).format(date);
}

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
