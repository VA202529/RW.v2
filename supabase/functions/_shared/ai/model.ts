export type ModelOptions = {
  endpoint: string;
  apiKey: string;
  model: string;
  instructions: string;
  question: string;
  fields: Record<string, unknown>;
  required: string[];
};

export async function modelObject(options: ModelOptions, request = fetch) {
  const response = await request(options.endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${options.apiKey}`,
      "x-title": "RWFlow AI Gateway",
    },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      model: options.model,
      max_tokens: 300,
      temperature: 0,
      provider: { require_parameters: true, data_collection: "deny" },
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "rwflow_response",
          strict: true,
          schema: { type: "object", properties: options.fields, required: options.required, additionalProperties: false },
        },
      },
      messages: [
        { role: "system", content: options.instructions },
        { role: "user", content: options.question.slice(0, 4000) },
      ],
    }),
  });
  if (!response.ok) throw Error("AI_PROVIDER_ERROR");
  const envelope = await response.json();
  const content = envelope?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.length > 3000) throw Error("INVALID_MODEL_OUTPUT");
  const result = JSON.parse(content);
  if (!result || typeof result !== "object" || Array.isArray(result) ||
      !Object.keys(result).every((key) => options.required.includes(key)) ||
      !options.required.every((key) => typeof result[key] === "string")) {
    throw Error("INVALID_MODEL_OUTPUT");
  }
  return result as Record<string, string>;
}
