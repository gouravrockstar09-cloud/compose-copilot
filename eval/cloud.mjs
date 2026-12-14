import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDraftMessages, buildGroundMessages } from "../v2/src/prompt.js";
import { ensureSignoff, sanitizeDraft } from "../v2/src/sanitize.js";
import { reasoningEffortFor } from "../v2/src/config.js";
import { listModels, streamChat } from "../v2/src/providers/openai-compatible.js";
import { friendlyError } from "../v2/src/providers/errors.js";
import { scoreOutput } from "./score.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const GO_BASE = "https://opencode.ai/inference/go/openai/v1";
const ZEN_BASE = "https://opencode.ai/inference/openai/v1";

function parseArgs(argv) {
  const args = {};
  for (const raw of argv.slice(2)) {
    if (!raw.startsWith("--")) continue;
    const [key, ...rest] = raw.slice(2).split("=");
    args[key] = rest.length ? rest.join("=") : true;
  }
  return args;
}

function num(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function wordCount(text) {
  return (String(text || "").match(/\S+/g) || []).length;
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function parseDotEnv(text) {
  const out = {};
  for (const line of String(text || "").split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[match[1]] = value;
  }
  return out;
}

async function readDotEnv() {
  try {
    const text = await readFile(path.join(ROOT, ".env"), "utf8");
    return parseDotEnv(text);
  } catch {
    return {};
  }
}

function safeFileName(value) {
  return String(value || "model").replace(/[^A-Za-z0-9._-]+/g, "_");
}

function sourceText(fixture) {
  return [
    ...(fixture.messages || []).map((m) => m.text),
    fixture.intent || "",
    fixture.subject || "",
  ].join("\n");
}

function pricePerMillion(value) {
  if (value === null || value === undefined) return null;
  return Number(value) * 1e6;
}

function money(value) {
  if (value === null || value === undefined) return "n/a";
  if (value === 0) return "free";
  if (value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}

function cleanDraft(raw, fixture) {
  const clean = sanitizeDraft(raw, {
    sourceText: sourceText(fixture),
    intent: fixture.intent,
    maxWords: 400,
  });
  const text = ensureSignoff(clean.text);
  return {
    text,
    words: wordCount(text),
    warnings: clean.warnings,
  };
}

async function main() {
  const args = parseArgs(process.argv);
  const env = await readDotEnv();
  const apiKey = String(process.env.OPENCODE_API_KEY || env.OPENCODE_API_KEY || "").trim();
  if (!apiKey) {
    console.error(
      "OPENCODE_API_KEY is missing. Put it in .env or set the environment variable.\n" +
        "Do not paste the key into chat."
    );
    process.exit(1);
  }

  const useZen = Boolean(args.zen);
  const baseUrl = String(args.base || (useZen ? ZEN_BASE : GO_BASE)).replace(/\/+$/, "");
  const model = String(args.model || "hy4-flash");
  const maxContextTokens = num(args["max-context"], 8000);
  const maxPredict = num(args["max-predict"], 2000);
  const ground = args.ground === "true" || args.ground === true;
  const reasoningEffort = args.reasoning
    ? String(args.reasoning)
    : reasoningEffortFor(model);
  const extraBody = reasoningEffort ? { reasoning_effort: reasoningEffort } : {};
  const label = String(args.label || `${useZen ? "zen" : "go"}-${model}`);
  const providerLabel = useZen ? "OpenCode Zen" : "OpenCode Go";

  const all = JSON.parse(await readFile(path.join(__dirname, "fixtures.json"), "utf8"));
  const fixtures = Array.isArray(all) ? all : all.fixtures || [];
  const ids = args.ids ? String(args.ids).split(",").map((s) => s.trim()).filter(Boolean) : null;
  const selected = ids ? fixtures.filter((f) => ids.includes(f.id)) : fixtures;
  const limit = num(args.limit, 0);
  const list = limit > 0 ? selected.slice(0, limit) : selected;

  let modelInfo = null;
  try {
    const models = await listModels({
      baseUrl,
      apiKey,
      signal: AbortSignal.timeout(20000),
    });
    modelInfo = models.find((m) => m.id === model) || null;
  } catch (err) {
    console.warn(`model list failed: ${friendlyError(err, providerLabel)}`);
  }

  const started = new Date();
  const stamp = started.toISOString().replace(/[:.]/g, "-");
  const results = [];

  console.log(`Cloud draft lab - ${providerLabel}`);
  console.log(`model: ${model}  base: ${baseUrl}`);
  console.log(`context: ${maxContextTokens}  max_predict: ${maxPredict}  ground: ${ground ? "on" : "off"}  reasoning: ${reasoningEffort || "default"}`);
  console.log("");

  for (let i = 0; i < list.length; i += 1) {
    const fixture = list[i];
    const sessionId = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID()
      : `cloud-${Date.now()}-${i}`;
    const headers = baseUrl.includes("/inference/go/")
      ? { "x-opencode-session": sessionId }
      : {};
    process.stdout.write(`[${i + 1}/${list.length}] ${fixture.id} ... `);

    try {
      const messages = buildDraftMessages({
        kind: fixture.kind,
        subject: fixture.subject,
        messages: fixture.messages || [],
        intent: fixture.intent,
        maxContextTokens,
        replyShape: "cloud",
      });

      let totalMs = 0;
      let promptTokens = 0;
      let completionTokens = 0;
      let ttftMs = null;
      let raw = "";
      let cleaned = null;

      const first = await streamChat({
        baseUrl,
        apiKey,
        model,
        messages,
        signal: AbortSignal.timeout(180000),
        onChunk: () => {},
        onFirstToken: () => {},
        maxTokens: maxPredict,
        temperature: 0.3,
        topP: 0.9,
        extraHeaders: headers,
        extraBody,
      });
      raw = first.text;
      totalMs += first.totalMs;
      promptTokens += first.stats?.promptTokens || 0;
      completionTokens += first.stats?.completionTokens || 0;
      ttftMs = first.ttftMs;
      cleaned = cleanDraft(raw, fixture);
      let groundMs = null;

      if (ground && cleaned.warnings.length) {
        const groundMessages = buildGroundMessages({
          kind: fixture.kind,
          subject: fixture.subject,
          messages: fixture.messages || [],
          intent: fixture.intent,
          maxContextTokens,
          replyShape: "cloud",
          draft: cleaned.text,
        });
        const second = await streamChat({
          baseUrl,
          apiKey,
          model,
          messages: groundMessages,
          signal: AbortSignal.timeout(180000),
          onChunk: () => {},
          onFirstToken: () => {},
          maxTokens: maxPredict,
          temperature: 0.3,
          topP: 0.9,
          extraHeaders: headers,
          extraBody,
        });
        const checked = cleanDraft(second.text, fixture);
        groundMs = second.totalMs;
        totalMs += second.totalMs;
        promptTokens += second.stats?.promptTokens || 0;
        completionTokens += second.stats?.completionTokens || 0;
        if (checked.text && checked.words >= Math.max(20, cleaned.words * 0.5)) {
          raw = second.text;
          cleaned = checked;
        } else {
          cleaned.warnings.push("Fact-check pass returned too little; using the first draft.");
        }
      }

      const score = scoreOutput(
        { raw, text: cleaned.text, warnings: cleaned.warnings },
        fixture
      );
      const cost =
        modelInfo && modelInfo.promptPrice !== null && modelInfo.completionPrice !== null
          ? promptTokens * modelInfo.promptPrice +
            completionTokens * modelInfo.completionPrice
          : null;

      const result = {
        id: fixture.id,
        kind: fixture.kind,
        ok: true,
        pass: score.pass,
        failures: score.failures,
        ttftMs,
        totalMs,
        groundMs,
        words: cleaned.words,
        text: cleaned.text,
        warnings: cleaned.warnings,
        stats: {
          promptTokens,
          completionTokens,
          tokPerSec:
            completionTokens && totalMs
              ? completionTokens / (totalMs / 1000)
              : null,
        },
        cost,
        score,
      };
      results.push(result);
      console.log(
        `${score.pass ? "PASS" : "FAIL"} ttft=${ttftMs ?? "?"}ms total=${totalMs}ms ` +
          `words=${cleaned.words}${score.failures.length ? ` [${score.failures.join(", ")}]` : ""}`
      );
    } catch (err) {
      const message = friendlyError(err, providerLabel);
      results.push({
        id: fixture.id,
        kind: fixture.kind,
        ok: false,
        pass: false,
        error: message,
      });
      console.log(`ERROR ${message}`);
    }
  }

  const passed = results.filter((r) => r.pass).length;
  const finished = new Date();
  const report = {
    label,
    provider: providerLabel,
    baseUrl,
    model,
    ground,
    reasoningEffort,
    maxContextTokens,
    maxPredict,
    startedAt: started.toISOString(),
    finishedAt: finished.toISOString(),
    passed,
    total: results.length,
    modelInfo,
    results,
  };

  const outDir = path.join(__dirname, "results");
  await mkdir(outDir, { recursive: true });
  const base = `${stamp}-${safeFileName(label)}`;
  const jsonPath = path.join(outDir, `${base}.json`);
  const mdPath = path.join(outDir, `${base}.md`);
  await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  const lines = [];
  lines.push(`# Cloud draft lab - ${label}`);
  lines.push("");
  lines.push(`- Provider: ${providerLabel}`);
  lines.push(`- Model: \`${model}\``);
  lines.push(`- Base URL: \`${baseUrl}\``);
  lines.push(`- Grounding pass: ${ground ? "on" : "off"}`);
  lines.push(`- Reasoning effort: ${reasoningEffort || "default"}`);
  lines.push(`- max context tokens: ${maxContextTokens}`);
  lines.push(`- max_predict: ${maxPredict}`);
  lines.push(`- Started: ${started.toISOString()}`);
  lines.push("");
  lines.push(`**Result: ${passed}/${results.length} pass.**`);
  if (modelInfo) {
    lines.push(
      `- Context: ${modelInfo.context ?? "?"}; price: ${money(pricePerMillion(modelInfo.promptPrice))}/M in, ${money(pricePerMillion(modelInfo.completionPrice))}/M out`
    );
  }
  lines.push("");
  lines.push("| # | id | pass | TTFT ms | total ms | words | failures |");
  lines.push("|---|----|------|---------|----------|-------|----------|");
  results.forEach((r, i) => {
    lines.push(
      `| ${i + 1} | ${r.id} | ${r.pass ? "yes" : "no"} | ${r.ttftMs ?? ""} | ${r.totalMs ?? ""} | ${r.words ?? ""} | ${(r.failures || [r.error || ""]).join("; ")} |`
    );
  });
  lines.push("");
  lines.push("## Drafts");
  for (const r of results) {
    lines.push("");
    lines.push(`### ${r.id}`);
    if (!r.ok) {
      lines.push("");
      lines.push(`Error: ${r.error}`);
      continue;
    }
    lines.push("");
    lines.push("```text");
    lines.push(r.text);
    lines.push("```");
    if (r.failures?.length) {
      lines.push("");
      lines.push(`Failures: ${r.failures.join("; ")}`);
    }
  }
  await writeFile(mdPath, `${lines.join("\n")}\n`, "utf8");

  const ttfts = results.map((r) => r.ttftMs).filter(Number.isFinite);
  const totals = results.map((r) => r.totalMs).filter(Number.isFinite);
  const tok = results.map((r) => r.stats?.tokPerSec).filter(Number.isFinite);
  console.log("");
  console.log(`RESULT ${passed}/${results.length} pass`);
  console.log(
    `median TTFT ${median(ttfts) ?? "?"} ms | median total ${median(totals) ?? "?"} ms | median tok/s ${median(tok)?.toFixed?.(1) ?? "?"}`
  );
  console.log(`model: ${model} context=${modelInfo?.context ?? "?"}`);
  console.log(`wrote ${jsonPath}`);
  console.log(`wrote ${mdPath}`);
}

main().catch((err) => {
  console.error(friendlyError(err, "OpenCode Go"));
  process.exit(1);
});
