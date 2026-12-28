import assert from "node:assert/strict";
import {
  buildDraftMessages,
  buildExpandMessages,
  buildGroundMessages,
  buildSubjectMessages,
} from "../src/prompt.js";
import { ensureSignoff, sanitizeDraft, sanitizeSubject } from "../src/sanitize.js";
import { normalizeModel } from "../src/providers/openai-compatible.js";
import { defaultThinkFor, LIMITS, PROVIDER_DEFS } from "../src/config.js";
import {
  exportSettings,
  importSettings,
  publicStatus,
} from "../src/settings.js";
import {
  buildGitHubIssueUrl,
  buildIssueDraft,
  buildIssueUrl,
  ISSUE_URL_LIMIT,
  parseBrowser,
  redactDeep,
  redactText,
  sanitizeHost,
  sanitizeReport,
  sanitizeUrl,
} from "../src/report.js";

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

// v3.1: custom instructions and sign-off.
const baseDraft = buildDraftMessages({
  kind: "reply",
  messages: [{ from: "Priya", text: "Confirm Friday?" }],
  intent: "Confirm Friday.",
});
assert.doesNotMatch(baseDraft[0].content, /STYLE PREFERENCES/);
assert.doesNotMatch(baseDraft[0].content, /PREFERRED SIGN-OFF/);
assert.doesNotMatch(baseDraft[0].content, /VARIANT/);

const customDraft = buildDraftMessages({
  kind: "reply",
  messages: [{ from: "Priya", text: "Confirm Friday?" }],
  intent: "Confirm Friday.",
  customInstructions: "Keep replies under 80 words and never promise discounts.",
  signoff: "Cheers,",
});
assert.match(customDraft[0].content, /ACCOUNT OWNER STYLE PREFERENCES/);
assert.match(customDraft[0].content, /never promise discounts/);
assert.match(customDraft[0].content, /PREFERRED SIGN-OFF:.*Cheers,/);
assert.equal(customDraft[1].content, baseDraft[1].content);
assert.ok(
  customDraft[0].content.indexOf("No subject line") <
    customDraft[0].content.indexOf("ACCOUNT OWNER STYLE PREFERENCES"),
  "custom instructions stay lower priority than drafting rules"
);

const variantDraft = buildDraftMessages({
  kind: "new",
  messages: [],
  intent: "Say hello.",
  variant: 2,
});
assert.match(variantDraft[0].content, /VARIANT 2:/);
assert.doesNotMatch(
  buildDraftMessages({ kind: "new", messages: [], intent: "Say hello.", variant: 1 })[0]
    .content,
  /VARIANT/
);

const expanded = buildExpandMessages({
  kind: "reply",
  messages: [{ from: "Priya", text: "Confirm Friday?" }],
  intent: "Confirm Friday.",
  draft: "Friday works. Thanks!",
  customInstructions: "Use a warm tone.",
  signoff: "Warm regards,",
});
assert.match(expanded[0].content, /Use a warm tone/);
assert.match(expanded[0].content, /PREFERRED SIGN-OFF:.*Warm regards,/);

const grounded = buildGroundMessages({
  kind: "reply",
  messages: [{ from: "Priya", text: "Confirm Friday?" }],
  intent: "Confirm Friday.",
  draft: "Friday works. Best,",
  customInstructions: "Use a warm tone.",
  variant: 2,
});
assert.doesNotMatch(grounded[0].content, /Use a warm tone/);
assert.doesNotMatch(grounded[0].content, /VARIANT/);
assert.match(grounded[1].content, /EDITOR PASS/);

// v3.1: subject prompt.
const subjectPrompt = buildSubjectMessages({
  kind: "new",
  intent: "Plan the Q3 deck review with Priya.",
  draft: "Hi Priya, can we review the Q3 deck?",
  maxContextTokens: 8000,
});
assert.match(subjectPrompt[0].content, /subject line/i);
assert.match(subjectPrompt[1].content, /Q3 deck review/);
assert.match(subjectPrompt[1].content, /DRAFT:/);

// Signoff handling.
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
assert.equal(
  ensureSignoff("Hi Priya,\n\nDone.", "Cheers,"),
  "Hi Priya,\n\nDone.\n\nCheers,"
);
assert.equal(
  ensureSignoff("Hi Priya,\n\nDone.\n\nCheers,", "Cheers,"),
  "Hi Priya,\n\nDone.\n\nCheers,"
);
assert.equal(
  ensureSignoff("Hi Priya,\n\nDone.\n\nKind regards,", "Cheers,"),
  "Hi Priya,\n\nDone.\n\nKind regards,"
);
assert.equal(
  ensureSignoff("Done.", " " + "x".repeat(80)).split("\n\n").pop().length,
  LIMITS.signoffMax
);

// Subject sanitizer.
assert.equal(sanitizeSubject('Subject: "Q3 deck review."'), "Q3 deck review");
assert.equal(sanitizeSubject("**Re: Deck**\n\nfor Q3"), "Deck for Q3");
assert.equal(
  sanitizeSubject("one two three four five six seven eight nine ten eleven twelve thirteen fourteen"),
  "one two three four five six seven eight nine ten eleven twelve"
);
assert.equal(sanitizeSubject("Subject:   "), "");
assert.ok(sanitizeSubject("x".repeat(200)).length <= LIMITS.subjectMax);

// Export/import settings never expose or overwrite keys.
const fakeKey = "oc_sk_" + "b".repeat(24);
const fakeOrKey = "sk-or-v1-" + "c".repeat(24);
const current = {
  version: 2,
  activeProvider: "opencode",
  fallbackEnabled: true,
  groundDrafts: true,
  customInstructions: "Keep replies short.",
  signoff: "Best,",
  profiles: {
    opencode: {
      baseUrl: "https://opencode.ai/inference/openai/v1",
      apiKey: fakeKey,
      model: "big-pickle",
    },
    opencodeGo: {
      baseUrl: "https://opencode.ai/inference/go/openai/v1",
      apiKey: "",
      model: "hy4-flash",
    },
    openrouter: {
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: fakeOrKey,
      model: "",
    },
    custom: { baseUrl: "", apiKey: "", model: "" },
    ollamaGpu: {
      baseUrl: "http://127.0.0.1:11434",
      model: "gemma4:12b-it-qat",
      context: 65536,
      think: "auto",
    },
    ollama: { baseUrl: "http://127.0.0.1:11434", model: "gemma3:4b" },
  },
};
const exported = exportSettings(current);
const exportedText = JSON.stringify(exported);
assert.equal(exportedText.includes(fakeKey), false);
assert.equal(exportedText.includes(fakeOrKey), false);
assert.equal("apiKey" in exported.profiles.opencode, false);
assert.equal("apiKey" in exported.profiles.ollamaGpu, false);
assert.equal(exported.profiles.opencode.model, "big-pickle");
assert.equal(exported.customInstructions, "Keep replies short.");

const imported = importSettings(current, {
  activeProvider: "opencodeGo",
  fallbackEnabled: false,
  groundDrafts: false,
  customInstructions: "  Use a warmer tone.  ",
  signoff: "Cheers,\nTeam",
  profiles: {
    opencode: {
      model: "new-model",
      baseUrl: "https://opencode.ai/inference/openai/v1",
      apiKey: "oc_sk_should_be_ignored",
    },
    ollamaGpu: { context: 32768, think: "off", model: "gpt-oss:20b" },
  },
});
assert.equal(imported.activeProvider, "opencodeGo");
assert.equal(imported.fallbackEnabled, false);
assert.equal(imported.groundDrafts, false);
assert.equal(imported.customInstructions, "Use a warmer tone.");
assert.equal(imported.signoff, "Cheers, Team");
assert.equal(imported.profiles.opencode.model, "new-model");
assert.equal(imported.profiles.opencode.apiKey, fakeKey);
assert.equal(imported.profiles.openrouter.apiKey, fakeOrKey);
assert.equal(imported.profiles.ollamaGpu.context, 32768);
assert.equal(imported.profiles.ollamaGpu.think, "off");
assert.equal(current.profiles.opencode.model, "big-pickle");

assert.throws(() => importSettings(current, null), /JSON settings object/);
assert.throws(() => importSettings(current, []), /JSON settings object/);
assert.throws(
  () => importSettings(current, { activeProvider: "nope" }),
  /Unknown active provider/
);
assert.throws(
  () => importSettings(current, { profiles: [] }),
  /profiles must be an object/
);
assert.throws(
  () =>
    importSettings(current, {
      profiles: { opencode: { baseUrl: "http://example.com/v1" } },
    }),
  /HTTPS or localhost/
);
assert.throws(
  () =>
    importSettings(current, {
      profiles: { ollamaGpu: { baseUrl: "https://example.com" } },
    }),
  /localhost|127\.0\.0\.1/
);
assert.throws(
  () => importSettings(current, { fallbackEnabled: "yes" }),
  /true or false/
);

// Cap lengths on import.
const capped = importSettings(current, {
  customInstructions: "a".repeat(2000),
  signoff: "s".repeat(100),
});
assert.equal(capped.customInstructions.length, LIMITS.customInstructionsMax);
assert.equal(capped.signoff.length, LIMITS.signoffMax);

// Status flags.
const cloudStatus = publicStatus(current);
assert.equal(cloudStatus.cloud, true);
assert.equal(cloudStatus.local, false);
assert.equal(cloudStatus.supportsVariants, true);
assert.equal(cloudStatus.customInstructions, true);
assert.equal(cloudStatus.signoffSet, true);
const cpuStatus = publicStatus({ ...current, activeProvider: "ollama" });
assert.equal(cpuStatus.local, true);
assert.equal(cpuStatus.cloud, false);
assert.equal(cpuStatus.supportsVariants, false);
const gpuStatus = publicStatus({ ...current, activeProvider: "ollamaGpu" });
assert.equal(gpuStatus.local, true);
assert.equal(gpuStatus.supportsVariants, true);
assert.ok(PROVIDER_DEFS.custom);

// ---------- v3.2 issue report sanitization ----------

const reportKey = "oc_sk_" + "r".repeat(24);
assert.equal(redactText(`key ${reportKey}`).includes(reportKey), false);
assert.match(redactText("mail priya@example.com"), /\[redacted-email\]/);
assert.equal(
  redactText("link https://mail.example.org/inbox/abc123?token=secret"),
  "link https://mail.example.org/inbox/abc123"
);
assert.equal(sanitizeHost("https://Mail.Example.org:443/path"), "mail.example.org");
assert.equal(sanitizeHost("not a host!"), "notahost");
assert.equal(sanitizeUrl("https://mail.example.org/very/long/path?q=secret"), "https://mail.example.org/very/long/path");
assert.deepEqual(parseBrowser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0 Safari/537.36"), {
  name: "Chrome",
  major: "159",
  os: "Windows",
});
const deepRedacted = redactDeep({
  apiKey: reportKey,
  note: `email priya@example.com`,
  nested: { authorization: "Bearer abcdefghijklmnop", ok: true },
});
assert.equal(JSON.stringify(deepRedacted).includes(reportKey), false);
assert.equal(JSON.stringify(deepRedacted).includes("priya@example.com"), false);
assert.equal(deepRedacted.nested.authorization, undefined);

const rawReport = {
  schema: 1,
  source: "panel",
  symptom: "compose_not_found",
  adapter: "outlook",
  profile: "outlook",
  extension: {
    version: "3.2.1",
    browser: { name: "Chrome", major: "159", os: "Windows" },
  },
  site: {
    host: "outlook.cloud.microsoft",
    lang: "en",
    routeFlags: { taskMail: false, composeDeeplink: false },
    frames: [{ src: "https://outlook.cloud.microsoft/mail/", sameOrigin: true, accessible: true }],
  },
  provider: { apiKey: reportKey },
  user: {
    whatHappened: `Tried to draft. Contact priya@example.com with ${reportKey}`,
    expected: "The sparkle should appear.",
  },
  detection: {
    composeRootMatched: "div#docking_InitVisiblePart_0",
    subject: { found: true, blank: false, selector: 'input[aria-label="Subject"]' },
    sendButtonFound: true,
    thread: {
      source: "messages",
      messageCount: 2,
      chars: 500,
      draftSoFarChars: 0,
      quoteBoundary: "appendonsend",
    },
    candidates: [
      {
        selector: 'div[role="textbox"][aria-label="Message body"]',
        tag: "div",
        role: "textbox",
        ariaLabel: "Message body",
        contenteditable: true,
        score: 90,
        accepted: true,
        reasons: ["profile_outlook", "near_subject"],
        rect: { w: 800, h: 240 },
      },
      {
        selector: 'div[aria-label="To"]',
        tag: "div",
        ariaLabel: "To",
        contenteditable: true,
        score: 0,
        accepted: false,
        reasons: ["recipient_field"],
      },
    ],
  },
  session: {
    state: "idle",
    editorKind: "contenteditable",
    insertAttempted: false,
    messageCount: 2,
    lastError: `bad ${reportKey}`,
  },
  dom: {
    root: {
      tag: "div",
      id: "docking_InitVisiblePart_0",
      role: "dialog",
      visible: true,
      children: [
        {
          tag: "div",
          role: "textbox",
          ariaLabel: "Message body",
          contenteditable: true,
          visible: true,
          rect: { w: 800, h: 240 },
        },
        {
          tag: "div",
          ariaLabel: "To",
          contenteditable: true,
          visible: true,
        },
      ],
    },
  },
  trace: [
    { t: 10, event: "boot.compose_found", count: 1 },
    { t: 20, event: "panel.open", kind: "reply", messages: 2 },
  ],
};
const cleanReport = sanitizeReport(rawReport, {
  version: "3.2.1",
  permissions: ["storage", "activeTab", "scripting"],
  provider: {
    id: "opencode",
    label: "OpenCode",
    mode: "cloud",
    model: "big-pickle",
    configured: true,
    fallbackEnabled: true,
    groundDrafts: true,
    supportsVariants: true,
  },
});
const cleanText = JSON.stringify(cleanReport);
assert.equal(cleanText.includes(reportKey), false);
assert.equal(cleanText.includes("priya@example.com"), false);
assert.match(cleanReport.user.whatHappened, /\[redacted-email\]/);
assert.equal(cleanReport.adapter, "outlook");
assert.equal(cleanReport.site.host, "outlook.cloud.microsoft");
assert.equal(cleanReport.detection.candidates[1].reasons[0], "recipient_field");
assert.deepEqual(cleanReport.extension.permissions, [
  "storage",
  "activeTab",
  "scripting",
]);
assert.equal(cleanReport.provider.id, "opencode");
assert.equal(cleanReport.provider.apiKey, undefined);
assert.ok(cleanReport.trace.length >= 2);
assert.ok(cleanReport.dom.root.children.length >= 2);

const issueDraft = buildIssueDraft(cleanReport);
assert.match(issueDraft.title, /Outlook Web/);
assert.match(issueDraft.title, /outlook\.cloud\.microsoft/);
assert.match(issueDraft.body, /### Detection/);
assert.match(issueDraft.body, /recipient_field/);
assert.match(issueDraft.body, /### DOM outline/);
assert.match(issueDraft.body, /appendonsend/);
assert.match(issueDraft.body, /No API keys/);
assert.equal(issueDraft.body.includes(reportKey), false);
assert.equal(issueDraft.body.includes("priya@example.com"), false);

const issueUrl = buildIssueUrl(cleanReport);
assert.ok(issueUrl.url);
assert.ok(issueUrl.url.startsWith("https://github.com/gouravrockstar09-cloud/compose-copilot/issues/new?"));
assert.ok(issueUrl.url.length <= ISSUE_URL_LIMIT);
assert.equal(issueUrl.url.includes(reportKey), false);
assert.equal(issueUrl.url.includes("priya%40example.com"), false);
assert.match(
  decodeURIComponent(issueUrl.url),
  /Site: `outlook\.cloud\.microsoft`/
);
assert.equal(
  buildGitHubIssueUrl("Title", "Body"),
  "https://github.com/gouravrockstar09-cloud/compose-copilot/issues/new?title=Title&body=Body"
);

const hugeReport = sanitizeReport(
  {
    ...rawReport,
    detection: {
      ...rawReport.detection,
      candidates: Array.from({ length: 24 }, (_, i) => ({
        selector: `div[role="textbox"][aria-label="Message body ${i} ${"x".repeat(120)}"]`,
        tag: "div",
        ariaLabel: `Message body ${i} ${"x".repeat(120)}`,
        contenteditable: true,
        score: 10,
        accepted: false,
        reasons: ["below_threshold", "hidden"],
      })),
    },
    user: { whatHappened: "x".repeat(1000), expected: "y".repeat(1000) },
  },
  { version: "3.2.1", provider: { id: "opencode", label: "OpenCode", mode: "cloud", model: "x" } }
);
const hugeUrl = buildIssueUrl(hugeReport);
if (hugeUrl.url) {
  assert.ok(hugeUrl.url.length <= ISSUE_URL_LIMIT);
} else {
  assert.equal(hugeUrl.truncated, true);
}

// v3.2.x: follow-up on a thread whose latest message was sent by the owner.
const followUpMessages = [
  { from: "Priya", date: "Mon, Dec 7", text: "Can you share the final deck?" },
  { from: "Gourav", date: "Tue, Dec 8", text: "Following up on the deck.", self: true },
];
const followUp = buildDraftMessages({
  kind: "reply",
  messages: followUpMessages,
  intent: "Follow up again politely.",
  ownerName: "Gourav",
  ownerEmail: "gourav@example.com",
});
assert.match(followUp[0].content, /FOLLOW-UP MODE \(overrides conflicting instructions above\)/);
assert.match(followUp[0].content, /Do not reply to, thank, or greet the account owner/);
assert.match(followUp[1].content, /ACCOUNT OWNER.*Gourav <gourav@example\.com>/);
assert.match(followUp[1].content, /SENT BY ACCOUNT OWNER/);
assert.match(followUp[1].content, /do not reply to it/);
assert.doesNotMatch(followUp[1].content, /LATEST - reply to this message/);

const followUpCpu = buildDraftMessages({
  kind: "reply",
  messages: followUpMessages,
  intent: "Follow up again politely.",
  ownerName: "Gourav",
  replyShape: "cpu",
});
assert.match(followUpCpu[1].content, /FOLLOW-UP SHAPE:/);
assert.doesNotMatch(followUpCpu[1].content, /REPLY SHAPE:/);

// Owner name/email in settings can infer self even without extraction flags.
const inferredSelf = buildDraftMessages({
  kind: "reply",
  messages: [
    { from: "Priya", text: "Can you share the deck?" },
    { from: "Gourav", text: "Following up on the deck." },
  ],
  intent: "Follow up again.",
  ownerName: "Gourav",
});
assert.match(inferredSelf[0].content, /FOLLOW-UP MODE \(overrides conflicting instructions above\)/);
assert.match(inferredSelf[1].content, /SENT BY ACCOUNT OWNER/);

const normalReply = buildDraftMessages({
  kind: "reply",
  messages: [
    { from: "Gourav", text: "Earlier note.", self: true },
    { from: "Priya", text: "Please send the final update." },
  ],
  intent: "Confirm Friday.",
  ownerName: "Gourav",
});
assert.doesNotMatch(normalReply[0].content, /FOLLOW-UP MODE \(overrides/);
assert.match(normalReply[1].content, /SENT BY ACCOUNT OWNER/);
assert.match(normalReply[1].content, /LATEST - reply to this message/);

const blobFollowUp = buildDraftMessages({
  kind: "reply",
  messages: [
    {
      from: "Quoted thread (newest first)",
      latestSelf: true,
      text: "On Tue, Dec 8, 2026 at 10:00 AM Gourav wrote:\nFollowing up.",
    },
  ],
  intent: "Follow up again.",
  ownerName: "Gourav",
});
assert.match(blobFollowUp[0].content, /FOLLOW-UP MODE \(overrides conflicting instructions above\)/);
assert.match(blobFollowUp[1].content, /latest message was SENT BY THE ACCOUNT OWNER/);

const ownerExported = exportSettings({
  ownerName: " Gourav ",
  ownerEmail: " gourav@example.com ",
  profiles: {},
});
assert.equal(ownerExported.ownerName, "Gourav");
assert.equal(ownerExported.ownerEmail, "gourav@example.com");
const ownerImported = importSettings(
  { profiles: {} },
  { ownerName: "Gourav", ownerEmail: "gourav@example.com" }
);
assert.equal(ownerImported.ownerName, "Gourav");
assert.equal(ownerImported.ownerEmail, "gourav@example.com");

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
