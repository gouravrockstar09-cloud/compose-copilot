import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtures = JSON.parse(await readFile(path.join(__dirname, "..", "eval", "fixtures.json"), "utf8"));
const fixture = fixtures.find((f) => f.id === "reply-long-thread");

let connectHandler = null;
globalThis.chrome = {
  runtime: {
    id: "smoke-test-extension",
    onConnect: { addListener(fn) { connectHandler = fn; } },
  },
};

await import("../src/background.js");
if (!connectHandler) {
  console.error("background did not register onConnect");
  process.exit(1);
}

const done = new Promise((resolve, reject) => {
  const started = Date.now();
  let chunks = 0;
  let text = "";
  const port = {
    onMessage: { addListener(fn) { port.__message = fn; } },
    onDisconnect: { addListener(fn) { port.__disconnect = fn; } },
    postMessage(m) {
      if (m.t === "chunk") {
        chunks += 1;
        text += m.v;
        return;
      }
      if (m.t === "done") {
        resolve({ m, chunks, text, ms: Date.now() - started });
      } else if (m.t === "error") {
        reject(new Error(m.message));
      }
    },
    disconnect() {
      port.__disconnect?.();
    },
  };
  connectHandler(port);
  port.__message({
    type: "draft",
    payload: {
      kind: fixture.kind,
      subject: fixture.subject,
      messages: fixture.messages,
      intent: fixture.intent,
      draftSoFar: "",
      maxContextTokens: 8000,
    },
  });
});

try {
  const r = await done;
  console.log("background draft smoke: PASS");
  console.log(`chunks=${r.chunks} total=${r.ms}ms`);
  console.log(`stats=${JSON.stringify(r.m.stats)}`);
  console.log(`warnings=${JSON.stringify(r.m.warnings)}`);
  console.log("");
  console.log(r.m.text);
  process.exit(0);
} catch (err) {
  console.error("background draft smoke: FAIL");
  console.error(err.message);
  process.exit(1);
}
