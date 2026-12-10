import assert from "node:assert/strict";
import test from "node:test";
import { modelObject } from "../supabase/functions/_shared/ai/model.ts";

const options = {
  endpoint: "https://provider.invalid", apiKey: "fixture", model: "fixture",
  instructions: "Return a fixture label", question: "fixture", fields: { intent: { type: "string" } }, required: ["intent"],
};
const mock = (content) => async (_url, init) => {
  const body = JSON.parse(init.body);
  assert.equal(body.max_tokens, 300);
  assert.equal(body.response_format.json_schema.strict, true);
  assert.equal("tools" in body, false);
  return Response.json({ choices: [{ message: { content } }] });
};

test("provider gateway accepts only the expected structured keys", async () => {
  assert.deepEqual(await modelObject(options, mock('{"intent":"hours"}')), { intent: "hours" });
  await assert.rejects(modelObject(options, mock('{"intent":"hours","customer_id":"forged"}')), /INVALID_MODEL_OUTPUT/);
  await assert.rejects(modelObject(options, mock('{"intent":42}')), /INVALID_MODEL_OUTPUT/);
  await assert.rejects(modelObject(options, async () => new Response(null, { status: 503 })), /AI_PROVIDER_ERROR/);
});
