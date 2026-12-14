import assert from "node:assert/strict";
import { buildDraftMessages } from "../src/prompt.js";
import { ensureSignoff, sanitizeDraft } from "../src/sanitize.js";
import { normalizeModel } from "../src/providers/openai-compatible.js";
import { defaultThinkFor } from "../src/config.js";

const messages = buildDraftMessages({
  kind: "reply",
  subject: "Atlas",
  messages: [
    { from: "Priya", date: "Wed, Dec 10", text: "Confirm Friday the 18th?" },
  ],
  intent: "Confirm Friday the 18th and ask if anything else is needed.",
  replyShape: "cpu",
});
const user = messages[1].content;
assert.match(user, /REPLY SHAPE:/);
assert.match(user, /Friday the 18th/);

const cleaned = sanitizeDraft(
  "**Hi Priya,**\n\n- Reel is final\n- Deck is in review\n\nBest,",
  { sourceText: "reel deck", intent: "reply" }
);
assert.match(cleaned.text, /Hi Priya,\n\nReel is final/);
assert.doesNotMatch(cleaned.text, /\*\*/);
assert.doesNotMatch(cleaned.text, /^[ \t]*-/m);

const statusDraft = sanitizeDraft(
  "Here is the final status update.\n\nThe reel is final.\n\nBest,",
  { sourceText: "reel", intent: "reply" }
);
assert.doesNotMatch(statusDraft.text, /Here is the final status update/);

assert.match(ensureSignoff("Hi Priya,\n\nThe reel is final."), /Best,$/);
assert.equal(
  ensureSignoff("Hi Priya,\n\nDone.\n\nBest,"),
  "Hi Priya,\n\nDone.\n\nBest,"
);

const model = normalizeModel({
  id: "x",
  name: "X",
  context_length: 128000,
  pricing: { prompt: "0.000003", completion: "0.000015" },
});
assert.equal(model.context, 128000);
assert.equal(model.promptPrice, 0.000003);
assert.equal(normalizeModel({ id: "y" }).context, null);
assert.equal(defaultThinkFor("gpt-oss:20b"), "low");
assert.equal(defaultThinkFor("gemma4:12b-it-qat"), "off");
assert.equal(defaultThinkFor("qwen3.5:9b-q8_0"), "off");

console.log("v3 unit smoke ok");
