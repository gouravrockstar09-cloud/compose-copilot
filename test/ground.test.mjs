import test from "node:test";
import assert from "node:assert/strict";
import { buildGroundMessages, buildExpandMessages } from "../src/prompt.js";

const base = {
  kind: "reply",
  subject: "Review",
  messages: [
    { from: "Priya", date: "Mon, Dec 7", text: "Can we do the review Thursday at 3?" },
  ],
  intent: "Yes to Thursday at 3. Ask if she wants the deck beforehand.",
  draft: "Hi Priya,\n\nThursday at 3 works. Would you like the deck beforehand?\n\nBest,",
  today: "Sunday, December 13, 2026",
};

test("grounding pass keeps the thread and intent prefix and puts the draft last", () => {
  const out = buildGroundMessages(base);
  assert.equal(out.length, 2);
  assert.match(out[0].content, /complete, polished email bodies/);
  assert.match(out[1].content, /THREAD/);
  assert.match(out[1].content, /INTENT:\nYes to Thursday at 3/);
  assert.match(out[1].content, /EDITOR PASS/);
  assert.match(out[1].content, /DRAFT:\n<<<\nHi Priya,/);
  assert.ok(out[1].content.indexOf("INTENT:") < out[1].content.indexOf("EDITOR PASS"));
});

test("grounding pass requires a draft", () => {
  assert.throws(() => buildGroundMessages({ ...base, draft: "" }), /draft is required/);
});

test("expansion pass keeps the thread and intent prefix and puts the draft last", () => {
  const out = buildExpandMessages(base);
  assert.equal(out.length, 2);
  assert.match(out[1].content, /THREAD/);
  assert.match(out[1].content, /INTENT:\nYes to Thursday at 3/);
  assert.match(out[1].content, /EXPANSION PASS/);
  assert.match(out[1].content, /DRAFT:\n<<<\nHi Priya,/);
  assert.ok(out[1].content.indexOf("INTENT:") < out[1].content.indexOf("EXPANSION PASS"));
});

test("expansion pass requires a draft", () => {
  assert.throws(() => buildExpandMessages({ ...base, draft: "" }), /draft is required/);
});
