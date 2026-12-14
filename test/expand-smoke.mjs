import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtures = JSON.parse(await readFile(path.join(__dirname, "..", "eval", "fixtures.json"), "utf8"));
const fixture = fixtures.find((f) => f.id === "reply-long-thread");
const shortDraft =
  "Hi Priya,\n\nYes, Friday the 18th still works. The reel is final and the deck is in review with Marcus's case study.\n\nBest,";

let connectHandler = null;
globalThis.chrome = {
  runtime: {
    id: "expand-smoke-extension",
    onConnect: { addListener(fn) { connectHandler = fn; } },
  },
};

await import("../src/background.js");

const done = new Promise((resolve, reject) => {
  const started = Date.now();
  const port = {
    onMessage: { addListener(fn) { port.__message = fn; } },
    onDisconnect: { addListener(fn) { port.__disconnect = fn; } },
    postMessage(m) {
      if (m.t === "chunk") return;
      if (m.t === "done") resolve({ m, ms: Date.now() - started });
      else if (m.t === "error") reject(new Error(m.message));
    },
    disconnect() {
      port.__disconnect?.();
    },
  };
  connectHandler(port);
  port.__message({
    type: "refine",
    payload: {
      action: "detailed",
      draft: shortDraft,
      context: {
        kind: fixture.kind,
        subject: fixture.subject,
        messages: fixture.messages,
        intent: fixture.intent,
        draftSoFar: "",
        maxContextTokens: 8000,
      },
    },
  });
});

try {
  const r = await done;
  const words = (r.m.text.match(/\S+/g) || []).length;
  console.log("detailed expansion smoke: PASS");
  console.log(`total=${r.ms}ms words=${words} warnings=${JSON.stringify(r.m.warnings)}`);
  console.log("");
  console.log(r.m.text);
  process.exit(words > 40 ? 0 : 1);
} catch (err) {
  console.error("detailed expansion smoke: FAIL");
  console.error(err.message);
  process.exit(1);
}
