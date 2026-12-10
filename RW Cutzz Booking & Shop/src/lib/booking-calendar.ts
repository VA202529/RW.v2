const encoder = new TextEncoder();

function escapeText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

function timestamp(value: string | Date) {
  return new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, "");
}

function fold(line: string) {
  let chunks = "";
  let bytes = 0;
  for (const character of line) {
    const length = encoder.encode(character).length;
    if (bytes + length > 75) {
      chunks += "\r\n ";
      bytes = 1;
    }
    chunks += character;
    bytes += length;
  }
  return chunks;
}

export function bookingCalendar(input: {
  id: string;
  startsAt: string;
  endsAt: string;
  service: string;
  location: string;
}, generatedAt = new Date()) {
  if (!/^[\da-f-]{36}$/i.test(input.id) ||
      !(Date.parse(input.endsAt) > Date.parse(input.startsAt))) {
    throw new Error("Ongeldige afspraakgegevens");
  }

  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RW CUTZZ//Afspraak//NL", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT", `UID:${input.id}@rwcutzz.com`, `DTSTAMP:${timestamp(generatedAt)}`,
    `DTSTART:${timestamp(input.startsAt)}`, `DTEND:${timestamp(input.endsAt)}`,
    `SUMMARY:${escapeText(input.service)}`, `LOCATION:${escapeText(input.location)}`,
    "STATUS:CONFIRMED", "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
