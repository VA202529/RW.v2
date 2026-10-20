import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export const MIGRATION_ROOT = path.resolve("migration");
export const INPUT_ROOT = path.join(MIGRATION_ROOT, "input");
export const SETMORE_INPUT_DIR = path.join(INPUT_ROOT, "setmore");
export const REVIEWS_INPUT_DIR = path.join(INPUT_ROOT, "reviews");
export const REPORTS_DIR = path.join(MIGRATION_ROOT, "reports");
export const FIXTURES_DIR = path.join(MIGRATION_ROOT, "fixtures");
export const TIME_ZONE = "Europe/Amsterdam";

export async function loadEnv() {
  const candidates = [".env.local", ".env"];
  const env = {};
  for (const file of candidates) {
    try {
      const text = await readFile(file, "utf8");
      for (const line of text.split(/\r?\n/)) {
        const match = line.match(/^([^#=]+)=(.*)$/);
        if (!match) continue;
        env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
      }
    } catch {
      // Optional env files are allowed to be absent.
    }
  }
  return { ...env, ...process.env };
}

export async function listInputFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith(".")) continue;
    const absolutePath = path.join(directory, entry.name);
    const details = await stat(absolutePath);
    files.push({
      name: entry.name,
      relativePath: path.relative(MIGRATION_ROOT, absolutePath).replaceAll(path.sep, "/"),
      sizeBytes: details.size,
      modifiedAt: details.mtime.toISOString(),
    });
  }

  return files.sort((a, b) => a.name.localeCompare(b.name));
}

export async function writeReport(kind, report) {
  await mkdir(REPORTS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const jsonPath = path.join(REPORTS_DIR, `${stamp}-${kind}.json`);
  const mdPath = path.join(REPORTS_DIR, `${stamp}-${kind}.md`);
  await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  await writeFile(mdPath, renderMarkdownReport(kind, report), "utf8");
  return {
    json: path.relative(process.cwd(), jsonPath),
    markdown: path.relative(process.cwd(), mdPath),
  };
}

export function emptyMigrationCounts() {
  return {
    customers: { found: 0, matched: 0, new: 0, ambiguous: 0, invalid: 0 },
    appointments: {
      found: 0,
      valid: 0,
      invalid: 0,
      duplicate: 0,
      unmatchedCustomers: 0,
      unmatchedServices: 0,
      invalidStatuses: 0,
      timezoneIssues: 0,
      potentialConflicts: 0,
    },
    reviews: {
      found: 0,
      valid: 0,
      invalid: 0,
      customerMatches: 0,
      bookingMatches: 0,
      ambiguousMatches: 0,
    },
  };
}

export function normalizeText(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function normalizePhone(value, countryCode = "31") {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (raw.startsWith("+")) return `+${digits}`;
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (digits.startsWith(countryCode)) return `+${digits}`;
  if (digits.startsWith("0")) return `+${countryCode}${digits.slice(1)}`;
  return `+${countryCode}${digits}`;
}

function renderMarkdownReport(kind, report) {
  return `# RW CUTZZ ${kind} Report

Generated at: ${report.generatedAt}

Mode: ${report.mode}

Timezone: ${report.timezone}

## Setmore Files

${renderFileList(report.inputs?.setmore ?? [])}

## Review Files

${renderFileList(report.inputs?.reviews ?? [])}

## Counts

\`\`\`json
${JSON.stringify(report.counts, null, 2)}
\`\`\`

## Safety

- No production data was mutated by this report.
- Booking hard-delete protection remains respected.
- Real input files are ignored by git by default.
`;
}

function renderFileList(files) {
  if (files.length === 0) return "- No files found.";
  return files.map((file) => `- ${file.relativePath} (${file.sizeBytes} bytes)`).join("\n");
}
