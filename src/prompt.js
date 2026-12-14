import { CONFIG, DRAFT_SYSTEM, REFINE_SYSTEM } from "./config.js";
import { formatThread, truncateMessages } from "./context.js";

function todayString(date = new Date()) {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

/**
 * @param {{
 *   kind: "reply"|"new",
 *   subject?: string,
 *   messages?: Array<{from?:string,date?:string,text:string}>,
 *   intent: string,
 *   draftSoFar?: string,
 *   maxContextTokens?: number,
 *   today?: string
 * }} input
 * @returns {Array<{role:string,content:string}>}
 */
export function buildDraftMessages(input) {
  const intent = String(input?.intent || "").trim();
  if (!intent) throw new Error("intent is required");

  const kind = input.kind === "new" ? "new" : "reply";
  const maxTokens = input.maxContextTokens ?? CONFIG.maxContextTokens;
  const system = DRAFT_SYSTEM;

  const parts = [];
  const subject = String(input.subject || "").trim();
  if (subject) parts.push(`SUBJECT: ${subject}`);

  if (kind === "reply") {
    const { messages, truncated } = truncateMessages(input.messages || [], maxTokens);
    if (messages.length) {
      const marker = truncated ? "[... older messages truncated ...]\n\n" : "";
      parts.push(`THREAD (chronological; the last message is the one to answer):\n\n${marker}${formatThread(messages)}`);
    }
  }

  const draftSoFar = String(input.draftSoFar || "").trim();
  if (draftSoFar) {
    parts.push(`DRAFT SO FAR (continue this; do not repeat it):\n${draftSoFar}`);
  }

  // Intent last: the long stable prefix can be reused by Ollama's KV cache.
  parts.push(`INTENT:\n${intent}`);

  return [
    { role: "system", content: system },
    { role: "user", content: parts.join("\n\n") },
  ];
}

const GROUND_INSTRUCTION = `EDITOR PASS:
A first draft is below. Check every specific claim against the thread and intent. Remove or rewrite only claims that are not supported: actions, offers, promises, formats, attachments, prior discussions, revisions, meetings, previews, dates, names, numbers, company news or background. Keep every supported fact and the same structure, tone, level of detail and approximate length. Do not add new facts. Output only the revised email body.

DRAFT:
<<<
{{draft}}
>>>`;

/**
 * Second pass: fact-check the first draft against the same thread and intent.
 * The thread/intent prefix is identical to the draft request, so this can reuse
 * the cached prefix; the draft is last.
 */
export function buildGroundMessages(input) {
  const draft = String(input?.draft || "").trim();
  if (!draft) throw new Error("draft is required");
  const base = buildDraftMessages(input);
  return [
    base[0],
    {
      role: "user",
      content: `${base[1].content}\n\n${GROUND_INSTRUCTION.replace("{{draft}}", draft)}`,
    },
  ];
}

const EXPAND_INSTRUCTION = `EXPANSION PASS:
The draft below is too short. Rewrite it as a longer, more detailed version of the same reply. Use only facts present in the thread and intent. Do not invent names, dates, formats, previews, prior discussions, attachments, meetings or commitments. Keep the same position and intent. Add useful structure: a greeting, 2-4 paragraphs with specifics, a clear next step or question, and a sign-off. Target 150-250 words. Output only the revised email body.

DRAFT:
<<<
{{draft}}
>>>`;

/**
 * Expand a short draft into a longer, detailed reply. Includes the same thread
 * and intent prefix so the expansion can use real facts, not invented ones.
 */
export function buildExpandMessages(input) {
  const draft = String(input?.draft || "").trim();
  if (!draft) throw new Error("draft is required");
  const base = buildDraftMessages(input);
  return [
    base[0],
    {
      role: "user",
      content: `${base[1].content}\n\n${EXPAND_INSTRUCTION.replace("{{draft}}", draft)}`,
    },
  ];
}

export function buildRefineMessages({ draft, instruction, today } = {}) {
  const text = String(draft || "").trim();
  const ins = String(instruction || "").trim();
  if (!text) throw new Error("draft is required");
  if (!ins) throw new Error("instruction is required");
  return [
    { role: "system", content: REFINE_SYSTEM },
    { role: "user", content: `Passage:\n<<<\n${text}\n>>>\n\nInstruction: ${ins}` },
  ];
}

export { todayString };
