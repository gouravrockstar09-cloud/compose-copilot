import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../src/config.js";
import { buildDraftMessages, buildGroundMessages } from "../src/prompt.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtures = JSON.parse(await readFile(path.join(__dirname, "..", "eval", "fixtures.json"), "utf8"));
const fixture = fixtures.find((f) => f.id === "reply-scheduling-yes");

async function chat(messages) {
  const r = await fetch(`${CONFIG.ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: CONFIG.model,
      stream: false,
      think: "medium",
      keep_alive: CONFIG.keepAlive,
      options: { num_ctx: CONFIG.numCtx, temperature: 0.3, top_p: 0.9, num_predict: 700 },
      messages,
    }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return j.message?.content || "";
}

const first = await chat(
  buildDraftMessages({
    kind: fixture.kind,
    subject: fixture.subject,
    messages: fixture.messages,
    intent: fixture.intent,
    maxContextTokens: 8000,
  })
);
console.log("=== FIRST DRAFT ===");
console.log(first);

const grounded = await chat(
  buildGroundMessages({
    kind: fixture.kind,
    subject: fixture.subject,
    messages: fixture.messages,
    intent: fixture.intent,
    maxContextTokens: 8000,
    draft: first,
  })
);
console.log("=== GROUNDED ===");
console.log(JSON.stringify(grounded));
console.log(grounded);
