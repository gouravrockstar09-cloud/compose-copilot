import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../src/config.js";
import { buildDraftMessages } from "../src/prompt.js";
import { formatThread, truncateMessages } from "../src/context.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.join("=")];
  })
);
const model = args.model || "gemma3:4b";
const ctx = Number(args.ctx || 4096);
const predict = Number(args.predict || 350);
const mode = args.mode || "full";
const runs = Number(args.runs || 2);
const fixtures = JSON.parse(await readFile(path.join(__dirname, "..", "eval", "fixtures.json"), "utf8"));
const fixture = fixtures.find((f) => f.id === (args.fixture || "reply-long-thread"));

const compactSystem = `You write complete, professional email replies. Use only facts present in the thread and intent. Never invent names, dates, formats, attachments, prior discussions or commitments. Answer the latest message, use 2-3 short paragraphs, 80-140 words, include a greeting and a sign-off such as "Best,". Do not add your own name. No subject line, markdown or commentary. Output only the body.`;

function compactMessages() {
  const { messages, truncated } = truncateMessages(fixture.messages, 3000);
  const marker = truncated ? "[... older messages truncated ...]\n\n" : "";
  return [
    { role: "system", content: compactSystem },
    {
      role: "user",
      content: `THREAD (chronological; the last message is the one to answer):\n\n${marker}${formatThread(messages)}\n\nINTENT:\n${fixture.intent}`,
    },
  ];
}

async function run(mode, messages, warm = false) {
  const t = Date.now();
  let ttft = null;
  let text = "";
  let stats = {};
  const res = await fetch(`${CONFIG.ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      think: false,
      keep_alive: "10m",
      options: {
        num_ctx: ctx,
        num_predict: predict,
        num_gpu: 0,
        temperature: 0.3,
        top_p: 0.9,
      },
      messages,
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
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
        if (ttft === null) ttft = Date.now() - t;
        text += j.message.content;
      }
      if (j.done) {
        stats = {
          loadMs: j.load_duration ? Math.round(j.load_duration / 1e6) : 0,
          promptEvalCount: j.prompt_eval_count,
          promptEvalMs: j.prompt_eval_duration ? Math.round(j.prompt_eval_duration / 1e6) : null,
          evalCount: j.eval_count,
          evalMs: j.eval_duration ? Math.round(j.eval_duration / 1e6) : null,
          tokPerSec: j.eval_count && j.eval_duration ? j.eval_count / (j.eval_duration / 1e9) : null,
        };
      }
    }
  }
  const words = (text.match(/\S+/g) || []).length;
  console.log(`\n=== ${mode}${warm ? " (warm)" : ""} ===`);
  console.log(JSON.stringify({ ttftMs: ttft, totalMs: Date.now() - t, words, ...stats }));
  console.log(text);
  return { text, words, ttft, total: Date.now() - t, stats };
}

const full = buildDraftMessages({
  kind: fixture.kind,
  subject: fixture.subject,
  messages: fixture.messages,
  intent: fixture.intent,
  maxContextTokens: ctx,
});

console.log(`model=${model} ctx=${ctx} predict=${predict} fixture=${fixture.id} mode=${mode} runs=${runs}`);
if (mode === "full" || mode === "both") {
  for (let i = 0; i < runs; i += 1) await run("full detailed prompt", full, i > 0);
}
if (mode === "compact" || mode === "both") {
  for (let i = 0; i < runs; i += 1) await run("compact CPU prompt", compactMessages(), i > 0);
}
