import test from "node:test";
import assert from "node:assert/strict";
import { truncateMessages, formatThread, estimateTokens, messageTokens } from "../src/context.js";

function msg(name, text) {
  return { from: name, date: "Mon, Dec 7", text };
}

test("under-budget context is returned unchanged", () => {
  const messages = [msg("A", "One."), msg("B", "Two.")];
  const out = truncateMessages(messages, 1000);
  assert.equal(out.truncated, false);
  assert.equal(out.messages.length, 2);
  assert.equal(out.messages[0].from, "A");
});

test("over-budget context keeps the first, latest and recent messages", () => {
  const messages = Array.from({ length: 10 }, (_, i) => msg(`P${i + 1}`, "word ".repeat(200)));
  const out = truncateMessages(messages, 800);
  assert.equal(out.truncated, true);
  assert.equal(out.messages[0].from, "P1");
  assert.equal(out.messages[out.messages.length - 1].from, "P10");
  assert.ok(out.messages.length < 10);
});

test("latest message is kept even when it alone exceeds the budget", () => {
  const messages = [msg("Old", "short"), msg("Latest", "x ".repeat(5000))];
  const out = truncateMessages(messages, 200);
  assert.equal(out.truncated, true);
  assert.equal(out.messages.length, 1);
  assert.equal(out.messages[0].from, "Latest");
  assert.match(out.messages[0].text, /earlier part of the latest message truncated/);
});

test("empty context is handled", () => {
  const out = truncateMessages([], 100);
  assert.deepEqual(out, { messages: [], truncated: false, approxTokens: 0 });
});

test("formatThread marks the last message as latest and preserves order", () => {
  const text = formatThread([msg("A", "First"), msg("B", "Second")]);
  assert.ok(text.indexOf("From: A") < text.indexOf("From: B"));
  assert.match(text, /\[2\] From: B[^\n]*\[LATEST - reply to this message\]/);
});

test("conversation blob is labelled oldest-first without a latest marker", () => {
  const text = formatThread([
    { from: "Visible conversation (oldest first)", date: "", text: "Priya: first\nGourav: second" },
  ]);
  assert.match(text, /VISIBLE CONVERSATION - oldest first/);
  assert.doesNotMatch(text, /\[LATEST/);
});

test("quoted blob is labelled newest-first without a latest marker", () => {
  const text = formatThread([
    { from: "Quoted thread (newest first)", date: "", text: "latest first\nOn ... wrote:\nolder" },
  ]);
  assert.match(text, /QUOTED THREAD - newest first/);
  assert.doesNotMatch(text, /\[LATEST/);
});

test("token estimate and message overhead are deterministic", () => {
  assert.equal(estimateTokens("abcd"), 1);
  assert.equal(estimateTokens("abcde"), 2);
  assert.equal(messageTokens({ text: "abcd" }), 9); // 1 + 8 header allowance
});
