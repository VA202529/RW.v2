import { isDateKey } from "../finance-period.ts";

export const weekdays = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
const months = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const time = "(\\d{1,2})(?::(\\d{2}))?(?:\\s*uur)?";
const times = new RegExp(`(?:van|tussen)\\s+${time}\\s+(?:tot(?:\\s+en\\s+met)?|en)\\s+${time}`, "g");
export type Interval = { opens_at: string; closes_at: string };
export type TacticalProposal =
  | { action: "set_override"; date: string; end_date?: string; intervals: Interval[] }
  | { action: "delete_override"; date: string }
  | { action: "create_blocked_slot"; date: string; start: string; end: string; reason: string };
export type PlanningIntent =
  | { kind: "write"; proposal: TacticalProposal }
  | { kind: "read"; from: string; to: string }
  | { kind: "clarify"; answer: string }
  | { kind: "other" };

export function amsterdamDay(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(now);
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
}

function shiftToWeekday(today: string, weekday: number) {
  return (weekday - new Date(today).getUTCDay() + 7) % 7;
}

function formatTime(hour: string, minute = "00") {
  return Number(hour) < 24 && Number(minute) < 60 ? hour.padStart(2, "0") + ":" + minute : null;
}

export function dates(text: string, today: string): string[] {
  const numeric = [...text.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].map((match) => match[0]);
  if (numeric.length) return numeric;
  const monthRange = text.match(new RegExp(`\\b(\\d{1,2})\\s+tot(?: en met)?\\s+(\\d{1,2})\\s+(${months.join("|")})(?:\\s+(\\d{4}))?\\b`));
  const monthDates = [...text.matchAll(new RegExp(`\\b(\\d{1,2})\\s+(${months.join("|")})(?:\\s+(\\d{4}))?\\b`, "g"))];
  const dateKey = (day: string, month: string, year = today.slice(0, 4)) =>
    `${year}-${String(months.indexOf(month) + 1).padStart(2,"0")}-${day.padStart(2,"0")}`;
  if (monthRange) return [dateKey(monthRange[1],monthRange[3],monthRange[4]),dateKey(monthRange[2],monthRange[3],monthRange[4])];
  if (monthDates.length) return monthDates.map((m) => dateKey(m[1],m[2],m[3]));
  if (/\bvolgende week\b/.test(text)) {
    const start = addDays(today, 7 - (new Date(today).getUTCDay() + 6) % 7);
    return [start, addDays(start, 6)];
  }
  if (/\bdeze week\b/.test(text)) return [today, addDays(today, 6 - (new Date(today).getUTCDay()+6)%7)];
  const relative = [...text.matchAll(/\b(vandaag|morgen|overmorgen)\b/g)];
  const named = [...text.matchAll(new RegExp(`\\b(?:(komende|volgende)\\s+)?(${weekdays.join("|")})\\b`, "g"))];
  return [...relative.map((m) => addDays(today, ["vandaag","morgen","overmorgen"].indexOf(m[1]))),
    ...named.map((m) => {
      const offset = shiftToWeekday(today, weekdays.indexOf(m[2]));
      return addDays(today, offset || (m[1] ? 7 : 0));
    })];
}

export function parsePlanningIntent(message: string, today = amsterdamDay()): PlanningIntent {
  const text = message.toLowerCase().trim().replace(/[.!?]+$/, "");
  const intent = /^(?:(?:kun je|wil je|graag)\s+)?(?:zet|open|sluit|blokkeer|verwijder|maak|stel|wijzig|herstel|geef|ik wil)\b/.test(text);
  const read = /^(?:ben ik|hoe laat|welke tijden|laat|toon|bekijk|wanneer|wat is mijn)\b/.test(text)
    && /open|begin|sluit|tijden|planning|rooster|afspraken|agenda/.test(text);
  if (!intent && !read) return { kind: "other" };
  const clarify = (answer: string): PlanningIntent => ({kind:"clarify",answer});
  if (intent && /\b(en daarna|en sluit|en open|en blokkeer|daarna|negeer|zonder bevestiging|api|sql|elke|iedere|weekrooster|eerder|later|vorige wijziging|overige|in die periode|behalve|tenzij|mits)\b/.test(text)) {
    return clarify("Geef één concrete wijziging met datum en tijden. Gebruik Planning voor een terugkerend weekpatroon of een periode met verschillende weekdagen.");
  }
  const found = dates(text,today);
  const date = found[0];
  const end = found[1] ?? date;
  if (!date || found.length>2 || !isDateKey(date) || !isDateKey(end) || end<date || end>addDays(date,30)) {
    return clarify("Welke concrete datum bedoel je? Gebruik bijvoorbeeld 18 december of 2026-12-18.");
  }
  if (read) return {kind:"read",from:date,to:end};
  if (date<today) return clarify("Kies een datum vanaf vandaag om de planning aan te passen.");
  if (found.length === 2 && !/\btot\b|\b(?:deze|volgende) week\b/.test(text)) {
    return clarify("Bedoel je een aaneengesloten periode of alleen de genoemde dagen?");
  }
  if (/^verwijder\b.*(?:uitzondering|afwijking)/.test(text) && date===end) {
    return {kind:"write",proposal:{action:"delete_override",date}};
  }
  const withoutCalendarRange = text.replace(new RegExp(`\\bvan\\s+\\d{1,2}\\s+tot(?: en met)?\\s+\\d{1,2}\\s+(?:${months.join("|")})\\b`), "");
  if (/^(?:sluit|zet)\b/.test(text) && (/^sluit\b|\bgesloten\b/.test(text)) &&
      !/\b(van|tussen|om|vanaf|tot)\s+\d{1,2}(?::|\s|$)/.test(withoutCalendarRange.replace(/\b\d{4}-\d{2}-\d{2}\b/g, "").replace(new RegExp(`\\b\\d{1,2}\\s+(?:${months.join("|")})\\b`, "g"), ""))) {
    return {kind:"write",proposal:{action:"set_override",date,...(end===date?{}:{end_date:end}),intervals:[]}};
  }
  const spans = [...text.matchAll(times)];
  const intervals = spans.map((m) => ({ opens_at:formatTime(m[1],m[2]), closes_at:formatTime(m[3],m[4]) }));
  if (date!==end || !intervals.length || intervals.length>4 || intervals.some((i,index) =>
    !i.opens_at || !i.closes_at || i.opens_at>=i.closes_at || (index>0 && intervals[index-1].closes_at!>i.opens_at))) {
    return clarify("Geef de tijden in 24-uursnotatie, bijvoorbeeld 10:00 tot 18:00, en noem één datum voor deze wijziging.");
  }
  const exact = intervals as Interval[];
  if (/^blokkeer\b|\b(?:lunchpauze|tijdblok)\b/.test(text) && !/^verwijder\b/.test(text) && exact.length===1) {
    return {kind:"write",proposal:{action:"create_blocked_slot",date,start:exact[0].opens_at,end:exact[0].closes_at,
      reason:text.includes("lunchpauze")?"Lunchpauze":"Afwezig"}};
  }
  if (/\bopen\b/.test(text) && /^(?:open|zet|maak|stel|wil je|kun je)\b/.test(text)) {
    return {kind:"write",proposal:{action:"set_override",date,intervals:exact}};
  }
  return clarify("Gebruik bijvoorbeeld ‘open morgen van 10:00 tot 18:00’, ‘sluit vrijdag’ of ‘blokkeer morgen tussen 13:00 en 15:00’.");
}
