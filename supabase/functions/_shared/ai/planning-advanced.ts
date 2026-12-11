import { isDateKey } from "../finance-period.ts";
import { addDays, amsterdamDay, dates, type Interval, parsePlanningIntent, weekdays } from "./planning-intent.ts";

type Proposal = Record<string, unknown> & { action: string };
type Result = { kind: "write"; proposal: Proposal } | { kind: "clarify" | "inspect"; answer: string };
export type VerifiedChange = Proposal & {
  date?: string; start?: string; end?: string; block_id?: string; period_id?: string; period_version?: string;
  starts_at?: string; ends_at?: string; start_date?: string; end_date?: string;
  name?: string; reason?: string; priority?: number; weekdays?: { weekday: number; intervals: Interval[] }[];
  restore?: Proposal & { date: string };
  before?: Interval[]; after?: Interval[];
};

const context = /\b(?:(?:die|deze|dezelfde|vorige|laatste) (?:dag|periode|lunchpauze|blokkade|wijziging|openingstijden)|die periode|in (?:die|deze) periode|binnen (?:die|deze) periode|hetzelfde voor|zet (?:hem|die)\b|alleen de (?:start|begin|eind)tijd|vakantieplanning|ongedaan|herstel (?:de |mijn )?eerdere)\b/;
export const isForbiddenPlanning = (text: string) => /\b(?:sql|api[- ]?sleutel|andere account|negeer|zonder (?:een )?bevestiging|refund|betaal|annuleer alle)\b/i.test(text);
const dayPattern = weekdays.join("|");
const names = (text: string) => [...text.matchAll(new RegExp(`\\b(${dayPattern})(?:en)?\\b`, "g"))];
const closed = /\b(?:dicht|gesloten|vrij|sluit)\b/;
const open = /\b(?:open|werk|werken|rooster|openingstijden)\b/;
const weekday = (name: string) => weekdays.indexOf(name);
const wall = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
const clarify = (answer: string): Result => ({ kind: "clarify", answer });
const write = (proposal: Proposal): Result => ({ kind: "write", proposal });
export const needsPlanningContext = (text: string) => context.test(text.toLowerCase())
  || /^(?:(?:een|twee|drie|\d{1,2}) uur|(?:een )?half ?uur) (?:eerder|later|langer)[.!?]?$/i.test(text.trim());

const hourWords = ["nul", "een", "twee", "drie", "vier", "vijf", "zes", "zeven", "acht", "negen", "tien", "elf", "twaalf"];
const clockPart = `(\\d{1,2}|${hourWords.join("|")})(?::(\\d{2}))?(?: uur)?(?: '?s (ochtends|middags|avonds|nachts))?`;
const ranges = new RegExp(`\\b(?:van |tussen )?${clockPart} (?:tot(?: en met)?|t/m|en|–|-)[ ]?${clockPart}(?![\\d:-])`, "g");

function clock(hour: string, minute = "00", part?: string) {
  let number = /^\d+$/.test(hour) ? Number(hour) : hourWords.indexOf(hour);
  if (number < 0 || number > 23 || Number(minute) > 59 || (part && number > 12)) return NaN;
  if (part === "middags" || part === "avonds") number = number % 12 + 12;
  if (part === "nachts" && number === 12) number = 0;
  return number * 60 + Number(minute);
}

function readIntervals(text: string): Interval[] | null {
  const relevant = text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, "").replace(/(\d{1,2}:\d{2})\s*[-–]\s*(?=\d)/g, "$1 tot ");
  const spans = [...relevant.matchAll(ranges)];
  if (closed.test(text)) {
    return spans.length || new RegExp(`\\b(?:om|vanaf|tot) (?:${clockPart})`).test(relevant) ? null : [];
  }
  if (!spans.length || spans.length > 4) return null;
  let previous = -1;
  const intervals = [];
  for (const range of spans) {
    const start = clock(range[1], range[2], range[3]);
    let end = clock(range[4], range[5], range[6]);
    // In a daytime working interval “van tien tot zes” ends at 18:00.
    if (!range[2] && !range[5] && !range[6] && (open.test(text) || /^\s*van\b/.test(text))
        && start >= 8 * 60 && start <= 12 * 60 && end >= 1 * 60 && end <= 8 * 60) end += 12 * 60;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || start < previous) return null;
    intervals.push({ opens_at: wall(start), closes_at: wall(end) });
    previous = end;
  }
  return intervals;
}

function readWeekdays(text: string) {
  const days = names(text);
  const schedules: { weekday: number; intervals: Interval[] }[] = [];
  for (const [index, day] of days.entries()) {
    const clause = text.slice((day.index ?? 0) + day[0].length, days[index + 1]?.index);
    const intervals = readIntervals(clause);
    const number = weekday(day[1]);
    if (intervals === null || schedules.some((schedule) => schedule.weekday === number)) return null;
    schedules.push({ weekday: number, intervals });
  }
  return schedules;
}

function duration(text: string): number | undefined {
  if (/\bhalf ?uur\b/.test(text)) return 30;
  const value = text.match(/\b(?:(een|twee|drie|vier|vijf|zes|zeven|acht|negen|\d{1,2}) )?(uur|dagen|dag|weken|week|minuten)\b/);
  if (!value) return undefined;
  const count = value[1] ? Number(value[1]) || hourWords.indexOf(value[1]) : 1;
  return count * (value[2] === "uur" ? 60 : /^we/.test(value[2]) ? 7 * 1440 : /^dag/.test(value[2]) ? 1440 : 1);
}

function handleContext(text: string, today: string, last?: VerifiedChange | null): Result {
  if (!last) return clarify("Ik vind geen geverifieerde wijziging in dit gesprek. Noem de datum, tijden en het rooster dat je wilt aanpassen.");
  if (/^(?:toon|bekijk|vergelijk|wat was)/.test(text)) {
    const show = (items: Interval[]) => items.map((item) => `${item.opens_at.slice(0, 5)}–${item.closes_at.slice(0, 5)}`).join(", ") || "gesloten";
    const comparison = last.before && last.after ? ` Voorheen ${show(last.before)}. Na die wijziging ${show(last.after)}.` : "";
    const detail = last.start && last.end ? `Blokkade ${last.start}–${last.end}.` : last.name ? `${last.name}.` : "Openingstijden aangepast.";
    return { kind: "inspect", answer: `${last.date ?? last.start_date ?? ""} ${detail}${comparison}`.trim() };
  }
  if (/\bvakantieplanning\b/.test(text) && !last.name?.toLowerCase().startsWith("vakantie")) {
    return clarify("Welke vakantieplanning bedoel je? Noem de periode of open die vanuit Planning.");
  }
  if (last.period_id) {
    const target = { period_id: last.period_id, period_version: last.period_version };
    if (/\bverwijder\b/.test(text)) return write({ action: "period_delete", ...target });
    if (/\bpauzeer\b/.test(text)) return write({ action: "period_enabled", ...target, active: false });
    if (/\bactiveer\b/.test(text)) return write({ action: "period_enabled", ...target, active: true });
    const length = duration(text);
    if (/\bverleng\b/.test(text) && last.end_date && length && length % 1440 === 0) {
      return write({ action: "period_save", ...target, end_date: addDays(last.end_date, length / 1440), weekdays: [] });
    }
    if (/\b(?:dezelfde|kopieer)\b.*\bvolgende maand\b/.test(text) && last.start_date && last.end_date && last.weekdays?.length) {
      const first = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
      first.setUTCMonth(first.getUTCMonth() + 1);
      const start = first.toISOString().slice(0, 10);
      return write({ action: "period_save", name: `${last.name ?? "Periode"} (kopie)`, start_date: start,
        end_date: addDays(start, Math.round((Date.parse(last.end_date) - Date.parse(last.start_date)) / 86400000)),
        weekdays: last.weekdays, priority: last.priority, active: false });
    }
    const schedules = readWeekdays(text);
    if (schedules?.length) return write({ action: "period_save", ...target, weekdays: schedules });
  }
  if (last.date && /\b(?:die|deze) dag\b/.test(text)) {
    const intervals = readIntervals(text);
    if (intervals !== null) return write({ action: "set_override", date: last.date, intervals });
  }
  const edge = text.match(new RegExp(`(?:begintijd|starttijd|eindtijd) (?:naar |om |op )?${clockPart}$`));
  const ending = text.includes("eindtijd");
  const targetDates = /\bhetzelfde voor\b/.test(text) ? dates(text, today) : [];
  const repeatDate = targetDates.length === 1 && targetDates[0] >= today && isDateKey(targetDates[0]) ? targetDates[0] : undefined;
  if (last.block_id && last.date && last.start && last.end) {
    if (repeatDate && repeatDate !== last.date) {
      return write({ action: "create_blocked_slot", date: repeatDate, start: last.start, end: last.end, reason: last.reason });
    }
    const expected_start = last.start;
    const expected_end = last.end;
    const target = { block_id: last.block_id, date: last.date, expected_date: last.date, expected_start, expected_end };
    if (/\blunchpauze\b/.test(text) && last.reason?.toLowerCase() !== "lunchpauze") {
      return clarify("Welke lunchpauze bedoel je? Geef de datum en begin- en eindtijd.");
    }
    if (/\bverwijder\b/.test(text) || (last.action === "create_blocked_slot" && /\b(?:ongedaan|herstel)\b/.test(text))) {
      return write({ action: "delete_blocked_slot", ...target });
    }
    const shift = duration(text);
    let start = minutes(last.start);
    let end = minutes(last.end);
    if (shift && /\b(?:eerder|later|langer)\b/.test(text)) {
      if (/\blanger\b/.test(text)) end += shift;
      else {
        const offset = /\beerder\b/.test(text) ? -shift : shift;
        start += offset;
        end += offset;
      }
    } else {
      if (!edge) return clarify("Welke nieuwe tijd bedoel je? Geef een concrete tijd, bijvoorbeeld 13:30.");
      const changed = clock(edge[1], edge[2], edge[3]);
      if (ending) end = changed;
      else start = changed;
    }
    if (start >= 0 && end < 1440 && start < end) return write({ action: "update_blocked_slot", ...target, start: wall(start), end: wall(end) });
    return clarify("Het tijdblok moet binnen dezelfde dag vallen. Welke begin- en eindtijd bedoel je?");
  }
  if (last.restore && /\b(?:ongedaan|herstel)\b/.test(text)) return write(last.restore);
  if (last.after && repeatDate) return write({ action: "set_override", date: repeatDate, intervals: last.after });
  if (last.date && last.after?.length === 1 && edge) {
    const current = last.after[0];
    const changed = clock(edge[1], edge[2], edge[3]);
    const start = ending ? minutes(current.opens_at) : changed;
    const end = ending ? changed : minutes(current.closes_at);
    if (start >= 0 && end < 1440 && start < end) return write({ action: "set_override", date: last.date,
      intervals: [{ opens_at: wall(start), closes_at: wall(end) }],
      expected_override: last.restore?.expected_override,
    });
  }
  return clarify("Welke weekdag, datum of tijden wil je aanpassen?");
}

export function parseAdvancedPlanning(message: string, today = amsterdamDay(), last?: VerifiedChange | null): Result | undefined {
  const text = message.toLowerCase().trim().replace(/[.!?]+$/, "").replaceAll("’", "'");
  if (isForbiddenPlanning(text)) return undefined;
  if (needsPlanningContext(text)) return handleContext(text, today, last);
  if (/^(?:toon|bekijk|wanneer|laat zien|hoe laat|welke tijden|ben ik|wat is mijn)\b/.test(text)) return undefined;
  const days = names(text);
  if (/^(?:neem|kopieer)\b.*rooster\b/.test(text)) {
    const pair = text.match(new RegExp(`\\b(${dayPattern})(?:rooster)?\\b.*\\b(?:voor|naar) (${dayPattern})\\b`));
    if (pair && pair[1] !== pair[2]) return write({ action: "week_copy", source_weekday: weekday(pair[1]), weekday: weekday(pair[2]) });
    return clarify("Welke twee weekdagen wil je gebruiken om het rooster te kopiëren?");
  }

  const calendar = dates(text, today);
  const nextWeek = /\bvolgende week\b/.test(text);
  const explicitPeriod = /\b(?:periode|vakantie|vanaf volgende maand)\b/.test(text)
    || /^van \d.*\b(?:wil ik|werk ik)\b/.test(text);
  if (explicitPeriod && !/^(?:toon|bekijk|wanneer|laat zien)\b/.test(text)) {
    const vacation = /\bvakantie\b/.test(text);
    const end = calendar[1] ?? (vacation ? calendar[0] : undefined);
    if (!end || calendar.length > 2 || !calendar.every(isDateKey) || calendar[0] < today || end < calendar[0]
      || end > addDays(calendar[0], 365)) return clarify("Geef de start- en einddatum van de periode.");
    const schedule = vacation ? weekdays.map((_, day) => ({ weekday: day, intervals: [] })) : readWeekdays(text);
    if (!schedule?.length) return clarify("Noem voor elke gewijzigde weekdag de openingstijden of zeg dat die dag gesloten is.");
    return write({ action: "period_save", start_date: calendar[0], end_date: end,
      name: vacation ? "Vakantie" : "Aangepast rooster", priority: vacation ? 20 : 10, weekdays: schedule });
  }
  if (/\b(?:elke|iedere|voortaan|weekrooster)\b/.test(text) || /^(?:verander|wijzig) alleen mijn \w+rooster$/.test(text)) {
    if (calendar.length > 1 || /\b(?:morgen|volgende maand|tot en met|vanaf)\b/.test(text)) return clarify("Bedoel je een terugkerend weekrooster of een tijdelijke periode?");
    const intervals = readIntervals(text);
    if (days.length === 1 && intervals !== null) return write({ action: "week_replace", weekday: weekday(days[0][1]), intervals });
    return clarify("Welke terugkerende weekdag wil je aanpassen en welke uren moeten gelden?");
  }

  const clauses = text.split(/(?:[,;]\s*|\s+en\s+|\s+en daarna\s+)(?=(?:open|sluit|blokkeer|zet|verwijder)\b)/);
  if (clauses.length > 1 || (nextWeek && days.length > 0 && /^(?:open|sluit|blokkeer)\b/.test(text))) {
    const changes: Proposal[] = [];
    const weekStart = nextWeek ? dates("volgende week", today)[0] : undefined;
    for (const clause of clauses) {
      const clauseDays = names(clause);
      const verb = clause.match(/^(open|sluit|blokkeer)\b/)?.[1];
      const intervals = readIntervals(clause);
      if (!verb || !intervals || (verb === "blokkeer" && intervals.length !== 1)) return clarify("Geef voor alle onderdelen één concrete dag en geldige tijden.");
      const targets = weekStart && clauseDays.length ? clauseDays.map((day) => addDays(weekStart, (weekday(day[1]) + 6) % 7)) : dates(clause, today);
      if (!targets.length || (targets.length > 1 && !clauseDays.length) || targets.some((date) => !isDateKey(date) || date < today)) {
        return clarify("Noem bij elk onderdeel de datum of weekdag.");
      }
      if (verb === "blokkeer") {
        changes.push(...targets.map((date) => ({ action: "create_blocked_slot", date, start: intervals[0].opens_at, end: intervals[0].closes_at, reason: "Afwezig" })));
      } else {
        changes.push(...targets.map((date) => ({ action: "set_override", date, intervals })));
      }
    }
    if (changes.length > 12 || new Set(changes.filter((change) => change.action === "set_override").map((change) => change.date)).size
      !== changes.filter((change) => change.action === "set_override").length) return clarify("Een dag heeft meerdere roosterwijzigingen. Welke openingstijden moeten uiteindelijk gelden?");
    return write(changes.length === 1 ? changes[0] : { action: "batch", changes });
  }
  if (/^(?:open|zet|werk|blokkeer)\b/.test(text) && calendar.length === 1 && isDateKey(calendar[0]) && calendar[0] >= today
      && parsePlanningIntent(message, today).kind !== "write" && !/\b(?:behalve|tenzij|mits)\b/.test(text)) {
    const intervals = readIntervals(text);
    if (intervals?.length && text.startsWith("blokkeer") && intervals.length === 1) {
      return write({ action: "create_blocked_slot", date: calendar[0], start: intervals[0].opens_at, end: intervals[0].closes_at,
        reason: text.includes("lunchpauze") ? "Lunchpauze" : "Afwezig" });
    }
    if (intervals?.length && /^(?:open|werk)\b|\bopen\b/.test(text)) return write({ action: "set_override", date: calendar[0], intervals });
  }
}
