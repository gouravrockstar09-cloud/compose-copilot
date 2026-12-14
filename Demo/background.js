// Local rewrite for Gmail: background worker.
// The only code in this extension that touches the network, and the only
// address it can reach is http://127.0.0.1:11434 (see manifest.json).

const CFG = {
  url: "http://127.0.0.1:11434/api/chat",
  model: "gpt-oss:20b",
  think: "low",      // gpt-oss accepts "low" | "medium" | "high". Set to null for models without thinking support.
  numCtx: 8192,      // Keep this the same everywhere you use the model; a different value makes Ollama reload it.
  keepAlive: "30m",  // How long the model stays in VRAM after the last request.
};

const SYSTEM = `You are a rewriting tool inside an email composer. You receive a passage the user wrote and an instruction.
Rules:
- Output only the rewritten passage. No preface, no explanation, no quotation marks around it.
- Keep every name, date, number, amount, link and commitment exactly as written. Never add facts.
- Keep [[double-bracket placeholders]] unchanged.
- Write in the same language as the passage. Keep greetings and sign-offs unless the instruction says otherwise.
- Keep line breaks and paragraph structure unless the instruction requires changing them.`;

chrome.runtime.onConnect.addListener((port) => {
  const ctl = new AbortController();
  port.onDisconnect.addListener(() => ctl.abort());

  const send = (msg) => { try { port.postMessage(msg); } catch { /* port already closed */ } };

  port.onMessage.addListener(async ({ text, ins, temp }) => {
    // MV3 workers are stopped after ~30 s without activity; a cold model load can take longer.
    const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
    try {
      const res = await fetch(CFG.url, {
        method: "POST",
        signal: ctl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: CFG.model,
          stream: true,
          keep_alive: CFG.keepAlive,
          ...(CFG.think ? { think: CFG.think } : {}),
          options: { temperature: temp, num_ctx: CFG.numCtx },
          messages: [
            { role: "system", content: SYSTEM },
            // Passage first, instruction last: switching tone on the same text reuses the cached prefix.
            { role: "user", content: `Passage:\n<<<\n${text}\n>>>\n\nInstruction: ${ins}` },
          ],
        }),
      });

      if (!res.ok) {
        throw new Error(
          res.status === 403
            ? "Ollama refused the extension. Start it with OLLAMA_ORIGINS=chrome-extension://* and try again."
            : `Ollama returned ${res.status}: ${(await res.text()).slice(0, 200)}`
        );
      }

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
          if (j.error) throw new Error(j.error);
          if (j.message?.content) send({ t: "tok", v: j.message.content });  // thinking tokens are dropped
        }
      }
      send({ t: "done" });
    } catch (e) {
      if (e.name === "AbortError") return;
      send({
        t: "err",
        v: /Failed to fetch/i.test(e.message)
          ? "Can't reach Ollama at 127.0.0.1:11434. Is it running?"
          : e.message,
      });
    } finally {
      clearInterval(keepAlive);
    }
  });
});
