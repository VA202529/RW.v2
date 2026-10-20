import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (...parts) => readFileSync(join(root, ...parts), "utf8");

test("AI gateway exposes only the Phase 1 read-only admin tools", () => {
  const permissions = read("supabase", "functions", "_shared", "ai", "permissions.ts");
  const expected = [
    "get_today_schedule",
    "get_next_booking",
    "get_services",
    "get_business_hours",
  ];

  for (const tool of expected) assert.match(permissions, new RegExp(`"${tool}"`));
  assert.doesNotMatch(permissions, /cancel|create|update|delete|refund|credit|sql|rpc_executor|query_database/i);
});

test("AI gateway avoids generic execution surfaces", () => {
  const gateway = read("supabase", "functions", "ai-gateway", "index.ts");
  const adminTools = read("supabase", "functions", "_shared", "ai", "tools", "admin.ts");

  assert.doesNotMatch(gateway, /execute_sql|query_database|run_rpc|eval\(|Function\(/i);
  assert.doesNotMatch(adminTools, /execute_sql|query_database|run_rpc|eval\(|Function\(/i);
});

test("AI gateway uses OpenRouter server-side configuration", () => {
  const gateway = read("supabase", "functions", "ai-gateway", "index.ts");

  assert.match(gateway, /OPENROUTER_API_KEY/);
  assert.match(gateway, /OPENROUTER_MODEL/);
  assert.match(gateway, /https:\/\/openrouter\.ai\/api\/v1\/chat\/completions/);
  assert.doesNotMatch(gateway, /OPENAI_API_KEY|OPENAI_MODEL|api\.openai\.com/);
});

test("AI audit migration creates the required audit tables", () => {
  const migration = read("supabase", "migrations", "20261002090000_ai_foundation.sql");

  assert.match(migration, /create table if not exists public\.ai_conversations/i);
  assert.match(migration, /create table if not exists public\.ai_messages/i);
  assert.match(migration, /create table if not exists public\.ai_tool_calls/i);
  assert.match(migration, /alter table public\.ai_conversations enable row level security/i);
});

test("canonical admin UI contains the Phase 1 RWFlow assistant entry points", () => {
  const main = read("src", "main.tsx");

  assert.match(main, /Vraag RWFlow/);
  assert.match(main, /Wie komt vandaag\?/);
  assert.match(main, /Wat is mijn volgende afspraak\?/);
  assert.match(main, /Welke diensten bied ik aan\?/);
  assert.match(main, /Wanneer ben ik vandaag open\?/);
});
