export type BookingStatus = "confirmed" | "pending" | "cancelled" | "completed";

export interface Service {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  price: number;
  depositType: "fixed" | "percentage";
  depositValue: number;
  active: boolean;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  visits: number;
  lastVisit: string;
  blocked: boolean;
  notes: string;
}

export interface Booking {
  id: string;
  customerId: string;
  customerName: string;
  serviceId: string;
  serviceName: string;
  start: string; // ISO
  durationMin: number;
  status: BookingStatus;
  deposit: number;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  category: string;
  active: boolean;
}

export interface Order {
  id: string;
  customerName: string;
  items: { name: string; qty: number }[];
  total: number;
  status: "processing" | "ready" | "picked_up" | "cancelled";
  date: string;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  date: string;
  status: "draft" | "sent";
  channels: ("whatsapp" | "email")[];
}

export interface Review {
  id: string;
  customerName: string;
  rating: number;
  text: string;
  date: string;
  visible: boolean;
}

export interface OpeningHour {
  day: "Ma" | "Di" | "Wo" | "Do" | "Vr" | "Za" | "Zo";
  open: boolean;
  opensAt: string;
  closesAt: string;
  maxBookings: number;
}

export interface DayOverride {
  id: string;
  date: string; // yyyy-mm-dd
  closed: boolean;
  opensAt?: string;
  closesAt?: string;
  note?: string;
}

export interface Blockade {
  id: string;
  reason: string;
  start: string;
  end: string;
  allDay?: boolean;
  type?: "vakantie" | "cursus" | "prive" | "overig";
}

export const dayOverrides: DayOverride[] = [
  { id: "do1", date: "2026-07-27", closed: false, opensAt: "10:00", closesAt: "15:00", note: "Korte dag — leverancier" },
  { id: "do2", date: "2026-08-01", closed: true, note: "Nationale feestdag" },
];

export const services: Service[] = [
  { id: "s1", name: "Classic Cut", description: "Klassieke knipbeurt met styling", durationMin: 30, price: 25, depositType: "fixed", depositValue: 5, active: true },
  { id: "s2", name: "Fade + Baard", description: "Skin fade en baardtrim", durationMin: 45, price: 35, depositType: "percentage", depositValue: 20, active: true },
  { id: "s3", name: "Kids Cut", description: "Voor kinderen t/m 12", durationMin: 20, price: 18, depositType: "fixed", depositValue: 5, active: true },
  { id: "s4", name: "Beard Sculpt", description: "Complete baardstyling", durationMin: 25, price: 20, depositType: "fixed", depositValue: 5, active: true },
  { id: "s5", name: "VIP Package", description: "Cut, baard, wax en hoofdmassage", durationMin: 75, price: 60, depositType: "percentage", depositValue: 25, active: false },
  { id: "s6", name: "Line Up", description: "Snelle contour trim", durationMin: 15, price: 12, depositType: "fixed", depositValue: 3, active: true },
];

export const customers: Customer[] = [
  { id: "c1", name: "Jayden de Vries", email: "jayden@example.com", phone: "+31 6 1234 5678", visits: 14, lastVisit: "2026-07-18", blocked: false, notes: "Voorkeur voor fade 1." },
  { id: "c2", name: "Mo El Amrani", email: "mo@example.com", phone: "+31 6 2233 4455", visits: 22, lastVisit: "2026-07-15", blocked: false, notes: "Altijd op tijd." },
  { id: "c3", name: "Ricardo Silva", email: "ricardo@example.com", phone: "+31 6 3344 5566", visits: 6, lastVisit: "2026-07-10", blocked: false, notes: "" },
  { id: "c4", name: "Sam Bakker", email: "sam@example.com", phone: "+31 6 4455 6677", visits: 3, lastVisit: "2026-06-30", blocked: true, notes: "Meerdere no-shows." },
  { id: "c5", name: "Lucas Janssen", email: "lucas@example.com", phone: "+31 6 5566 7788", visits: 9, lastVisit: "2026-07-12", blocked: false, notes: "Wilt altijd espresso." },
  { id: "c6", name: "Tariq Yildiz", email: "tariq@example.com", phone: "+31 6 6677 8899", visits: 18, lastVisit: "2026-07-19", blocked: false, notes: "" },
  { id: "c7", name: "Noah van Dijk", email: "noah@example.com", phone: "+31 6 7788 9900", visits: 2, lastVisit: "2026-05-22", blocked: false, notes: "Nieuwe klant." },
  { id: "c8", name: "Kevin Meijer", email: "kevin@example.com", phone: "+31 6 8899 0011", visits: 11, lastVisit: "2026-07-14", blocked: false, notes: "" },
];

// Build bookings across the current week
function buildBookings(): Booking[] {
  const now = new Date("2026-07-21T09:00:00");
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);

  const slots: [number, number, number, string, string, BookingStatus][] = [
    // [dayOffset, hour, minute, customerId, serviceId, status]
    [0, 9, 0, "c1", "s1", "confirmed"],
    [0, 10, 30, "c2", "s2", "confirmed"],
    [0, 13, 0, "c3", "s6", "pending"],
    [0, 15, 30, "c5", "s1", "completed"],
    [1, 9, 30, "c6", "s2", "confirmed"],
    [1, 11, 0, "c4", "s1", "cancelled"],
    [1, 14, 0, "c7", "s3", "confirmed"],
    [2, 10, 0, "c8", "s4", "confirmed"],
    [2, 12, 30, "c1", "s6", "pending"],
    [2, 16, 0, "c2", "s1", "confirmed"],
    [3, 9, 0, "c5", "s2", "confirmed"],
    [3, 11, 30, "c6", "s1", "confirmed"],
    [3, 15, 0, "c3", "s4", "pending"],
    [4, 10, 0, "c8", "s2", "confirmed"],
    [4, 14, 30, "c7", "s1", "confirmed"],
    [5, 11, 0, "c1", "s2", "confirmed"],
    [5, 13, 30, "c2", "s6", "confirmed"],
    [5, 16, 0, "c6", "s1", "pending"],
  ];

  return slots.map((s, i) => {
    const [dayOffset, hour, minute, cid, sid, status] = s;
    const start = new Date(monday);
    start.setDate(monday.getDate() + dayOffset);
    start.setHours(hour, minute, 0, 0);
    const cust = customers.find((c) => c.id === cid)!;
    const svc = services.find((x) => x.id === sid)!;
    return {
      id: `b${i + 1}`,
      customerId: cid,
      customerName: cust.name,
      serviceId: sid,
      serviceName: svc.name,
      start: start.toISOString(),
      durationMin: svc.durationMin,
      status,
      deposit:
        svc.depositType === "fixed"
          ? svc.depositValue
          : Math.round((svc.price * svc.depositValue) / 100),
    };
  });
}

export const bookings: Booking[] = buildBookings();

export const products: Product[] = [
  { id: "p1", name: "Pomade Strong Hold", description: "Waterbasis, matte finish", price: 18, stock: 12, category: "Styling", active: true },
  { id: "p2", name: "Baardolie 30ml", description: "Sandelhout aroma", price: 14, stock: 4, category: "Baard", active: true },
  { id: "p3", name: "RW CUTZZ Cap", description: "Zwarte snapback met logo", price: 25, stock: 0, category: "Merch", active: true },
  { id: "p4", name: "Shampoo 250ml", description: "Voor dagelijks gebruik", price: 12, stock: 20, category: "Verzorging", active: true },
  { id: "p5", name: "Baardkam", description: "Handgemaakt hout", price: 9, stock: 15, category: "Baard", active: true },
  { id: "p6", name: "Sea Salt Spray", description: "Natuurlijke textuur", price: 16, stock: 7, category: "Styling", active: false },
];

export const orders: Order[] = [
  { id: "o1", customerName: "Jayden de Vries", items: [{ name: "Pomade Strong Hold", qty: 1 }], total: 18, status: "ready", date: "2026-07-20" },
  { id: "o2", customerName: "Mo El Amrani", items: [{ name: "Baardolie 30ml", qty: 2 }, { name: "Baardkam", qty: 1 }], total: 37, status: "processing", date: "2026-07-21" },
  { id: "o3", customerName: "Tariq Yildiz", items: [{ name: "RW CUTZZ Cap", qty: 1 }], total: 25, status: "picked_up", date: "2026-07-18" },
  { id: "o4", customerName: "Lucas Janssen", items: [{ name: "Shampoo 250ml", qty: 1 }], total: 12, status: "cancelled", date: "2026-07-17" },
  { id: "o5", customerName: "Kevin Meijer", items: [{ name: "Sea Salt Spray", qty: 1 }, { name: "Pomade Strong Hold", qty: 1 }], total: 34, status: "ready", date: "2026-07-21" },
];

export const announcements: Announcement[] = [
  { id: "a1", title: "Zomeractie: 10% korting op alle producten", message: "De hele maand augustus krijg je 10% korting in de webshop met code ZOMER10.", date: "2026-07-19", status: "sent", channels: ["whatsapp", "email"] },
  { id: "a2", title: "Nieuwe openingstijden", message: "Vanaf 1 augustus zijn we ook op zondag open van 11-16.", date: "2026-07-20", status: "draft", channels: ["email"] },
  { id: "a3", title: "Feestdagen sluiting", message: "Op 5 augustus zijn we gesloten.", date: "2026-07-15", status: "sent", channels: ["whatsapp"] },
];

export const reviews: Review[] = [
  { id: "r1", customerName: "Mo El Amrani", rating: 5, text: "Beste barber van de stad, always on point.", date: "2026-07-15", visible: true },
  { id: "r2", customerName: "Jayden de Vries", rating: 5, text: "Fade zit perfect, sfeer top.", date: "2026-07-18", visible: true },
  { id: "r3", customerName: "Ricardo Silva", rating: 4, text: "Netjes gedaan, iets langer wachttijd.", date: "2026-07-10", visible: true },
  { id: "r4", customerName: "Sam Bakker", rating: 2, text: "Niet mijn beste ervaring.", date: "2026-06-30", visible: false },
  { id: "r5", customerName: "Lucas Janssen", rating: 5, text: "Professioneel en snel. Aanrader!", date: "2026-07-12", visible: true },
  { id: "r6", customerName: "Tariq Yildiz", rating: 5, text: "Al jaren mijn vaste plek.", date: "2026-07-19", visible: true },
];

export const openingHours: OpeningHour[] = [
  { day: "Ma", open: true, opensAt: "09:00", closesAt: "18:00", maxBookings: 16 },
  { day: "Di", open: true, opensAt: "09:00", closesAt: "18:00", maxBookings: 16 },
  { day: "Wo", open: true, opensAt: "09:00", closesAt: "20:00", maxBookings: 20 },
  { day: "Do", open: true, opensAt: "09:00", closesAt: "20:00", maxBookings: 20 },
  { day: "Vr", open: true, opensAt: "09:00", closesAt: "18:00", maxBookings: 18 },
  { day: "Za", open: true, opensAt: "08:00", closesAt: "17:00", maxBookings: 22 },
  { day: "Zo", open: false, opensAt: "10:00", closesAt: "16:00", maxBookings: 10 },
];

export const blockades: Blockade[] = [
  { id: "bl1", reason: "Zomervakantie", start: "2026-08-05T00:00:00", end: "2026-08-12T23:59:00", allDay: true, type: "vakantie" },
  { id: "bl2", reason: "Barber cursus Amsterdam", start: "2026-07-28T13:00:00", end: "2026-07-28T17:00:00", type: "cursus" },
  { id: "bl3", reason: "Tandarts", start: "2026-08-03T10:00:00", end: "2026-08-03T12:00:00", type: "prive" },
];

export const stats = {
  bookingsThisMonth: 148,
  revenueThisMonth: 4720,
  noShowPercent: 4.2,
  newCustomers: 23,
  weeklyBookings: [
    { week: "W23", count: 32 },
    { week: "W24", count: 28 },
    { week: "W25", count: 35 },
    { week: "W26", count: 41 },
    { week: "W27", count: 38 },
    { week: "W28", count: 44 },
    { week: "W29", count: 39 },
    { week: "W30", count: 46 },
  ],
  revenueByService: [
    { name: "Classic Cut", value: 1250 },
    { name: "Fade + Baard", value: 1820 },
    { name: "Kids Cut", value: 380 },
    { name: "Beard Sculpt", value: 640 },
    { name: "Line Up", value: 630 },
  ],
  activity: [
    { id: 1, text: "Nieuwe boeking van Tariq Yildiz — Fade + Baard", time: "2 min geleden" },
    { id: 2, text: "Bestelling #o5 klaar voor Kevin Meijer", time: "18 min geleden" },
    { id: 3, text: "Review 5★ ontvangen van Mo El Amrani", time: "1 uur geleden" },
    { id: 4, text: "Boeking geannuleerd door Sam Bakker", time: "3 uur geleden" },
    { id: 5, text: "Nieuwe klant geregistreerd: Noah van Dijk", time: "gisteren" },
  ],
};

/* ── Facturen / platform fees ───────────────────────────────────────────────
   Shapes mirror the production data contracts exactly. All money in cents,
   server-side authoritative — the UI only formats and displays. */

export interface MollieAdminPayment {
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
}

export interface PlatformInvoice {
  id: string;
  period_start: string;
  period_end: string;
  status: string; // production status, currently "open"
  fee_ex_vat_cents: number;
  vat_cents: number;
  total_cents: number;
  transaction_count: number;
  sent_at: string | null;
}

function mkPayment(
  n: number,
  day: number,
  name: string,
  email: string,
  service: string,
  amount: number,
  opts: Partial<MollieAdminPayment> = {},
): MollieAdminPayment {
  const iso = `2026-08-${String(day).padStart(2, "0")}T10:${String((n * 7) % 60).padStart(2, "0")}:00Z`;
  return {
    id: `pay_${n}`,
    booking_id: `bk_${1000 + n}`,
    mollie_payment_id: `tr_${Math.random().toString(36).slice(2, 12)}`,
    payment_mode: "live",
    status: "paid",
    provider_status: "paid",
    amount_cents: amount,
    platform_fee_cents: Math.round(amount * 0.1),
    paid_at: iso,
    created_at: iso,
    customer_name: name,
    customer_email: email,
    service_name: service,
    ...opts,
  };
}

export const mollieAdminPayments: MollieAdminPayment[] = [
  mkPayment(1, 1, "Mo El Amrani", "mo.elamrani@voorbeeldmail.nl", "Fade + Baard", 1000),
  mkPayment(2, 3, "Jayden de Vries", "jayden.devries@gmail.com", "Classic Cut", 750),
  mkPayment(3, 4, "Ricardo Silva", "ricardo.silva.oliveira@outlook.com", "Line Up", 500),
  mkPayment(4, 6, "Tariq Yildiz", "tariq@yildizbarbershopklant.nl", "Fade + Baard", 1000),
  mkPayment(5, 7, "Lucas Janssen", "lucas.janssen@hotmail.com", "Beard Sculpt", 750),
  mkPayment(6, 8, "Noah van Dijk", "noah.vandijk@gmail.com", "Classic Cut", 750),
  mkPayment(7, 10, "Kevin Meijer", "kevin.meijer@ziggo.nl", "Kids Cut", 400),
  mkPayment(8, 11, "Sam Bakker", "sam.bakker@gmail.com", "Classic Cut", 750, {
    status: "refunded",
    provider_status: "refunded",
  }),
  mkPayment(9, 12, "Youssef Amrani", "youssef.amrani@live.nl", "Fade + Baard", 1000),
  mkPayment(10, 13, "Daan Visser", "daan.visser@gmail.com", "Line Up", 500),
  mkPayment(11, 14, "Bilal Ouazzani", "bilal.ouazzani@gmail.com", "Fade + Baard", 1000),
  mkPayment(12, 15, "Milan Postma", "milan.postma@outlook.com", "Beard Sculpt", 750, {
    status: "failed",
    provider_status: "failed",
    paid_at: null,
  }),
  mkPayment(13, 17, "Adam Chakir", "adam.chakir@gmail.com", "Classic Cut", 750),
  mkPayment(14, 18, "Tim Hofstra", "tim.hofstra@kpnmail.nl", "Fade + Baard", 1000),
  mkPayment(15, 19, "Rayan Bakkali", "rayan.bakkali@gmail.com", "Kids Cut", 400),
  mkPayment(16, 20, "Stef de Boer", "stef.deboer@gmail.com", "Classic Cut", 750, {
    payment_mode: "test",
  }),
  mkPayment(17, 20, "Ilias Mansouri", "ilias.mansouri@gmail.com", "Fade + Baard", 1000),
];

export const platformInvoices: PlatformInvoice[] = [
  { id: "pi_2026_07", period_start: "2026-07-01", period_end: "2026-07-31", status: "open", fee_ex_vat_cents: 1840, vat_cents: 386, total_cents: 2226, transaction_count: 23, sent_at: "2026-08-01T06:00:00Z" },
  { id: "pi_2026_06", period_start: "2026-06-01", period_end: "2026-06-30", status: "open", fee_ex_vat_cents: 1615, vat_cents: 339, total_cents: 1954, transaction_count: 20, sent_at: "2026-07-01T06:00:00Z" },
  { id: "pi_2026_05", period_start: "2026-05-01", period_end: "2026-05-31", status: "open", fee_ex_vat_cents: 1425, vat_cents: 299, total_cents: 1724, transaction_count: 18, sent_at: "2026-06-01T06:00:00Z" },
  { id: "pi_2026_04", period_start: "2026-04-01", period_end: "2026-04-30", status: "open", fee_ex_vat_cents: 1290, vat_cents: 271, total_cents: 1561, transaction_count: 16, sent_at: "2026-05-01T06:00:00Z" },
];

/** Server-provided summary for the running period. The frontend never
    recalculates fees or VAT — these values arrive from the backend. */
export interface PlatformPeriodSummary {
  period_start: string;
  period_end: string;
  invoice_status: string | null; // null = no invoice record yet → "In opbouw"
  fee_ex_vat_cents: number;
  vat_cents: number;
  total_cents: number;
  paid_amount_cents: number;
  transaction_count: number;
}

export const currentPlatformPeriod: PlatformPeriodSummary = {
  period_start: "2026-08-01",
  period_end: "2026-08-31",
  invoice_status: null,
  fee_ex_vat_cents: 1240,
  vat_cents: 260,
  total_cents: 1500,
  paid_amount_cents: 12400,
  transaction_count: 14,
};

export const emptyPlatformPeriod: PlatformPeriodSummary = {
  period_start: "2026-08-01",
  period_end: "2026-08-31",
  invoice_status: null,
  fee_ex_vat_cents: 0,
  vat_cents: 0,
  total_cents: 0,
  paid_amount_cents: 0,
  transaction_count: 0,
};
