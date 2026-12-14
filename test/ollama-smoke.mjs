import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../src/config.js";
import { buildDraftMessages } from "../src/prompt.js";
import { sanitizeDraft } from "../src/sanitize.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtures = JSON.parse(await readFile(path.join(__dirname, "..", "eval", "fixtures.json"), "utf8"));
const fixture = fixtures.find((f) => f.id === "reply-long-thread") || fixtures[0];

const messages = buildDraftMessages({
  kind: fixture.kind,
  subject: fixture.subject,
  messages: fixture.messages,
  intent: fixture.intent,
  maxContextTokens: CONFIG.maxContextTokens,
});

const started = Date.now();
const res = await fetch(`${CONFIG.ollamaUrl}/api/chat`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    origin: "chrome-extension://smoke-test",
  },
  body: JSON.stringify({
    model: CONFIG.model,
    stream: true,
    think: CONFIG.think,
    keep_alive: CONFIG.keepAlive,
    options: {
      num_ctx: CONFIG.numCtx,
      temperature: CONFIG.temperature,
      top_p: CONFIG.topP,
      num_predict: CONFIG.numPredict,
    },
    messages,
  }),
});

if (!res.ok) {
  console.error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  if (res.status === 403) {
    console.error("Set OLLAMA_ORIGINS to the extension origin and restart Ollama.");
  }
  process.exit(1);
}

let ttft = null;
let text = "";
let stats = {};
const reader = res.body.getReader();
const dec = new TextDecoder();
let buf = "";
for (;;) {
  const { done, value } = await reader.read();
  if (done) break;
  buf += dec.decode(value, { stream: true });
  const lines = buf.split("\n");
  buf = lines.pop();
  for (const line of lines) {
    if (!line.trim()) continue;
    const j = JSON.parse(line);
    if (j.message?.content) {
      if (ttft === null) ttft = Date.now() - started;
      text += j.message.content;
    }
    if (j.done) {
      stats = {
        promptEvalCount: j.prompt_eval_count,
        promptEvalCachedCount: j.prompt_eval_cached_count,
        promptEvalMs: j.prompt_eval_duration ? Math.round(j.prompt_eval_duration / 1e6) : null,
        evalCount: j.eval_count,
        evalMs: j.eval_duration ? Math.round(j.eval_duration / 1e6) : null,
        loadMs: j.load_duration ? Math.round(j.load_duration / 1e6) : null,
        tokPerSec: j.eval_count && j.eval_duration ? j.eval_count / (j.eval_duration / 1e9) : null,
      };
    }
  }
}

const clean = sanitizeDraft(text, {
  sourceText: [...fixture.messages.map((m) => m.text), fixture.intent].join("\n"),
  intent: fixture.intent,
});

console.log(`model: ${CONFIG.model} | ctx: ${CONFIG.numCtx}`);
console.log(`fixture: ${fixture.id}`);
console.log(`ttft: ${ttft} ms | total: ${Date.now() - started} ms | tok/s: ${stats.tokPerSec?.toFixed(1)}`);
console.log(`prompt tokens: ${stats.promptEvalCount} (cached ${stats.promptEvalCachedCount ?? 0}) | load: ${stats.loadMs} ms`);
if (clean.warnings.length) console.log(`warnings: ${clean.warnings.join("; ")}`);
console.log("");
console.log(clean.text);
