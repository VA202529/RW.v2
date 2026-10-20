#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { buildSetmoreImportPlan } from "./setmore-importer.mjs";

const [csvPath, ...flags] = process.argv.slice(2);

if (!csvPath || flags.includes("--help")) {
  console.log("Usage: node scripts/setmore-import-dry-run.mjs <setmore-export.csv> [--services-json services.json] [--existing-json bookings.json]");
  process.exit(csvPath ? 0 : 1);
}

const servicesJson = valueAfter(flags, "--services-json");
const existingJson = valueAfter(flags, "--existing-json");

const [csvText, services, existingBookings] = await Promise.all([
  readFile(csvPath, "utf8"),
  servicesJson ? readJson(servicesJson) : [],
  existingJson ? readJson(existingJson) : [],
]);

const plan = buildSetmoreImportPlan({ csvText, services, existingBookings });

console.log(JSON.stringify(plan, null, 2));
process.exit(plan.status === "ready" ? 0 : 2);

function valueAfter(values, flag) {
  const index = values.indexOf(flag);
  return index >= 0 ? values[index + 1] : null;
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}
