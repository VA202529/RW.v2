import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

export async function readXlsxWorkbook(filePath) {
  const entries = readZipEntries(await readFile(filePath));
  const sharedStrings = parseSharedStrings(xmlText(entries, "xl/sharedStrings.xml") ?? "");
  const workbookXml = xmlText(entries, "xl/workbook.xml") ?? "";
  const relsXml = xmlText(entries, "xl/_rels/workbook.xml.rels") ?? "";
  const rels = parseRelationships(relsXml);
  const sheets = [];

  for (const sheet of parseWorkbookSheets(workbookXml)) {
    const target = rels.get(sheet.rid);
    if (!target) continue;
    const normalizedTarget = target.startsWith("/") ? target.slice(1) : `xl/${target}`.replace("xl//", "xl/");
    const rows = parseWorksheet(xmlText(entries, normalizedTarget) ?? "", sharedStrings);
    sheets.push({ name: sheet.name, rows });
  }

  return { sheets };
}

function readZipEntries(buffer) {
  const entries = new Map();
  const eocdOffset = findEndOfCentralDirectory(buffer);
  const centralDirectorySize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirectoryOffset = buffer.readUInt32LE(eocdOffset + 16);
  let cursor = centralDirectoryOffset;
  const end = centralDirectoryOffset + centralDirectorySize;

  while (cursor < end) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const compression = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.subarray(cursor + 46, cursor + 46 + fileNameLength).toString("utf8");

    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    const data = compression === 0 ? compressed : inflateRawSync(compressed);
    entries.set(name, data);

    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return entries;
}

function findEndOfCentralDirectory(buffer) {
  for (let index = buffer.length - 22; index >= 0; index -= 1) {
    if (buffer.readUInt32LE(index) === 0x06054b50) return index;
  }
  throw new Error("XLSX_ZIP_EOCD_NOT_FOUND");
}

function xmlText(entries, name) {
  return entries.get(name)?.toString("utf8") ?? null;
}

function parseSharedStrings(xml) {
  const strings = [];
  for (const match of xml.matchAll(/<si\b[\s\S]*?<\/si>/g)) {
    const textParts = [...match[0].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((part) => decodeXml(part[1]));
    strings.push(textParts.join(""));
  }
  return strings;
}

function parseRelationships(xml) {
  const rels = new Map();
  for (const match of xml.matchAll(/<Relationship\b([^>]*)\/>/g)) {
    const attrs = attributes(match[1]);
    if (attrs.Id && attrs.Target) rels.set(attrs.Id, attrs.Target);
  }
  return rels;
}

function parseWorkbookSheets(xml) {
  return [...xml.matchAll(/<sheet\b([^>]*)\/>/g)].map((match) => {
    const attrs = attributes(match[1]);
    return { name: attrs.name, rid: attrs["r:id"] };
  });
}

function parseWorksheet(xml, sharedStrings) {
  const rows = [];
  for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = attributes(cellMatch[1]);
      const columnIndex = columnToIndex((attrs.r ?? "").replace(/\d+/g, ""));
      cells[columnIndex] = parseCell(cellMatch[2], attrs, sharedStrings);
    }
    rows.push(cells);
  }
  return rows;
}

function parseCell(xml, attrs, sharedStrings) {
  if (attrs.t === "inlineStr") {
    return decodeXml([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((match) => match[1]).join(""));
  }

  const value = xml.match(/<v>([\s\S]*?)<\/v>/)?.[1];
  if (value === undefined) return "";
  if (attrs.t === "s") return sharedStrings[Number(value)] ?? "";
  if (attrs.t === "str") return decodeXml(value);
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : decodeXml(value);
}

function attributes(raw) {
  return Object.fromEntries([...raw.matchAll(/([:\w]+)="([^"]*)"/g)].map((match) => [match[1], decodeXml(match[2])]));
}

function columnToIndex(column) {
  if (!column) return 0;
  let index = 0;
  for (const char of column) index = index * 26 + char.charCodeAt(0) - 64;
  return index - 1;
}

function decodeXml(value) {
  return String(value)
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}
