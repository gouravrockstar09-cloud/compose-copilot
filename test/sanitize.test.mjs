import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeDraft } from "../src/sanitize.js";

test("strips fences and surrounding quotes", () => {
  const out = sanitizeDraft('```text\n"Hi Priya,\n\nThursday works."\n```');
  assert.equal(out.text, "Hi Priya,\n\nThursday works.");
});

test("strips a leading subject line and draft wrapper", () => {
  const out = sanitizeDraft("Subject: Re: review\nHere is a draft:\nHi Priya,\n\nThursday works.");
  assert.equal(out.text, "Hi Priya,\n\nThursday works.");
});

test("collapses extra blank lines and normalizes nbsp", () => {
  const out = sanitizeDraft("Hi\u00a0Priya,\n\n\n\nThursday works.   ");
  assert.equal(out.text, "Hi Priya,\n\nThursday works.");
});

test("flags placeholders", () => {
  const out = sanitizeDraft("Hi [Name],\n\nThursday works.");
  assert.ok(out.warnings.some((w) => /placeholder/i.test(w)));
});

test("flags a URL not present in source or intent", () => {
  const out = sanitizeDraft("See https://evil.example/x for details.", {
    sourceText: "No links here.",
    intent: "Say yes.",
  });
  assert.ok(out.warnings.some((w) => /URL/i.test(w)));
});

test("does not flag a URL present in the intent", () => {
  const out = sanitizeDraft("Here is the link: https://example.com/deck", {
    sourceText: "",
    intent: "Send https://example.com/deck",
  });
  assert.ok(!out.warnings.some((w) => /URL/i.test(w)));
});

test("flags an attachment claim not requested", () => {
  const out = sanitizeDraft("I've attached the final deck.");
  assert.ok(out.warnings.some((w) => /attachment/i.test(w)));
});

test("flags an unsupported prior discussion", () => {
  const out = sanitizeDraft("This is the latest version, with all recent revisions.", {
    sourceText: "Did you attach the deck?",
    intent: "Say you'll send the latest deck.",
  });
  assert.ok(out.warnings.some((w) => /prior discussion|revision/i.test(w)));
});

test("flags an invented file format", () => {
  const out = sanitizeDraft("I'll send the source file as an Excel sheet.", {
    sourceText: "Please send the pricing sheet.",
    intent: "Send the pricing sheet.",
  });
  assert.ok(out.warnings.some((w) => /file format/i.test(w)));
});

test("allows a file format mentioned in the intent", () => {
  const out = sanitizeDraft("I'll send the Excel source file.", {
    intent: "Send the Excel source file.",
  });
  assert.ok(!out.warnings.some((w) => /file format/i.test(w)));
});

test("allows an attachment claim when the intent says attach", () => {
  const out = sanitizeDraft("I've attached the final deck.", { intent: "Attach the final deck." });
  assert.ok(!out.warnings.some((w) => /attachment/i.test(w)));
});

test("empty output is flagged", () => {
  const out = sanitizeDraft("   ```\n\n```   ");
  assert.equal(out.text, "");
  assert.ok(out.warnings.some((w) => /returned nothing/i.test(w)));
});

test("too-long output is flagged", () => {
  const out = sanitizeDraft("word ".repeat(50), { maxWords: 10 });
  assert.ok(out.warnings.some((w) => /longer than 10 words/i.test(w)));
});

test("counts words on the cleaned text", () => {
  const out = sanitizeDraft("Hi Priya,\n\nThursday works.");
  assert.equal(out.words, 4);
});
