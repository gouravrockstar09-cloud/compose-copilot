import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const envPath = path.join(ROOT, ".env");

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

let env = {};
try {
  env = parseDotEnv(fs.readFileSync(envPath, "utf8"));
} catch {
  env = {};
}
const apiKey = String(process.env.OPENCODE_API_KEY || env.OPENCODE_API_KEY || "").trim();
if (!apiKey) {
  console.error("Missing OPENCODE_API_KEY in .env. Do not paste the key into chat.");
  process.exit(1);
}

const model = process.argv.includes("--model")
  ? process.argv[process.argv.indexOf("--model") + 1]
  : "hy4-flash";

const stored = {
  version: 2,
  activeProvider: "opencodeGo",
  fallbackEnabled: false,
  groundDrafts: false,
  profiles: {
    opencodeGo: {
      baseUrl: "https://opencode.ai/inference/go/openai/v1",
      apiKey,
      model,
    },
  },
};

const runtimeMessageHandlers = [];
let connectHandler = null;

globalThis.chrome = {
  storage: {
    local: {
      get: async (key) => ({ [key]: stored }),
      set: async (obj) => {
        Object.assign(stored, obj.cc2_settings || {});
      },
    },
  },
  runtime: {
    id: "test-extension",
    lastError: null,
    onInstalled: { addListener: () => {} },
    onMessage: { addListener: (fn) => runtimeMessageHandlers.push(fn) },
    onConnect: {
      addListener: (fn) => {
        connectHandler = fn;
      },
    },
    openOptionsPage: async () => {},
  },
};

await import(new URL("../src/background.js", import.meta.url).href);
assert.ok(connectHandler, "background registered onConnect");

const testResponse = await new Promise((resolve) => {
  const ret = runtimeMessageHandlers[0](
    {
      type: "test",
      provider: "opencodeGo",
      profile: stored.profiles.opencodeGo,
      sessionId: crypto.randomUUID(),
    },
    {},
    resolve
  );
  assert.equal(ret, true, "async test message returns true");
});
if (!testResponse?.ok) {
  console.error("Live Test failed:", testResponse?.error || "unknown error");
  process.exit(1);
}
console.log(`test: OK${testResponse.text ? ` (${String(testResponse.text).trim().slice(0, 20)})` : ""} in ${testResponse.ms} ms`);

function makePort() {
  const out = [];
  const listeners = {};
  const port = {
    onMessage: {
      addListener: (fn) => {
        listeners.message = fn;
      },
    },
    onDisconnect: {
      addListener: (fn) => {
        listeners.disconnect = fn;
      },
    },
    postMessage: (msg) => out.push(msg),
    disconnect: () => listeners.disconnect?.(),
  };
  return { port, out, listeners };
}

const { port, out, listeners } = makePort();
connectHandler(port);
await listeners.message({
  type: "draft",
  payload: {
    kind: "new",
    subject: "",
    messages: [],
    intent: "Write a short, warm intro to Priya about reconnecting after the Atlas launch.",
    sessionId: crypto.randomUUID(),
  },
});
listeners.disconnect?.();

const done = out.find((m) => m.t === "done");
const error = out.find((m) => m.t === "error");
if (error) {
  console.error("Live draft error:", error.message);
  process.exit(1);
}
assert.ok(done, "live draft returned done");
console.log(`provider: ${done.provider || "OpenCode Go"}`);
console.log(`model: ${done.model || model}`);
console.log(`words: ${done.words}`);
console.log(`ttft: ${done.ttftMs} ms, total: ${done.totalMs} ms`);
console.log("");
console.log(done.text);
