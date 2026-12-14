const PLACEHOLDER_RE = /\[[^\]\n]{1,80}\]|\{\{[^}\n]{1,80}\}\}/g;
const URL_RE = /\bhttps?:\/\/[^\s)>"']+/gi;
const ATTACH_CLAIM_RE = /\b(attached|attachment|enclosed)\b/i;
const ATTACH_ALLOW_RE = /\battach(?:ed|ing|ment)?\b/i;
const FORMAT_RE = /\b(PDF|Excel|Google Sheet|PowerPoint|Word doc)\b/gi;
const PRIOR_RE =
  /\b(as discussed|as mentioned|last week|recently|previously|we discussed|recent revisions|all recent revisions|prior discussion)\b/i;

function stripWrappingQuotes(text) {
  const pairs = [
    ['"', '"'],
    ["\u201c", "\u201d"],
    ["'", "'"],
    ["\u2018", "\u2019"],
  ];
  for (const [open, close] of pairs) {
    if (text.startsWith(open) && text.endsWith(close) && text.length > 2) {
      return text.slice(1, -1).trim();
    }
  }
  return text;
}

/**
 * Clean a model draft before insertion and collect warnings.
 * Pure: no DOM, no chrome.*.
 *
 * @param {string} raw
 * @param {{sourceText?:string, intent?:string, maxWords?:number}} [opts]
 * @returns {{text:string, words:number, warnings:string[]}}
 */
export function sanitizeDraft(raw, opts = {}) {
  const { sourceText = "", intent = "", maxWords = 400 } = opts;
  let text = String(raw || "").replace(/\u00a0/g, " ").trim();

  // Fenced output
  text = text.replace(/^```[a-zA-Z0-9_-]*\s*\n?/, "").replace(/\n?```\s*$/, "").trim();

  // Leading labels / wrappers
  text = text.replace(/^(?:subject|draft|email body|body)\s*:\s*[^\n]*\n+/i, "").trim();
  text = text.replace(/^here(?:'s| is) (?:the|a|your) (?:final )?(?:draft|email|reply|status update|status|update)[^\n]*\n+/i, "").trim();

  text = stripWrappingQuotes(text);
  text = text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

  // Some models still emit light markdown despite the prompt. Remove the
  // markers so the draft reads like a normal email, not a document.
  text = text
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/^[ \t]*[-*\u2022][ \t]+/gm, "")
    .replace(/^[ \t]*\d+[.)][ \t]+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const words = (text.match(/\S+/g) || []).length;
  const warnings = [];
  const combinedSource = `${sourceText}\n${intent}`;

  if (!text) warnings.push("The model returned nothing.");
  if (PLACEHOLDER_RE.test(text)) warnings.push("Draft contains a placeholder.");
  if (URL_RE.test(text)) {
    const urls = text.match(URL_RE) || [];
    const sourceUrls = new Set((combinedSource.match(URL_RE) || []).map((u) => u.toLowerCase()));
    if (urls.some((u) => !sourceUrls.has(u.toLowerCase()))) {
      warnings.push("Draft contains a URL that was not in the thread or intent.");
    }
  }
  if (ATTACH_CLAIM_RE.test(text) && !ATTACH_ALLOW_RE.test(combinedSource)) {
    warnings.push("Draft mentions an attachment that was not requested.");
  }
  const formats = text.match(FORMAT_RE) || [];
  if (formats.length) {
    const known = new Set((combinedSource.match(FORMAT_RE) || []).map((f) => f.toLowerCase()));
    if (formats.some((f) => !known.has(f.toLowerCase()))) {
      warnings.push("Draft mentions a file format that was not in the thread or intent.");
    }
  }
  if (PRIOR_RE.test(text) && !PRIOR_RE.test(combinedSource)) {
    warnings.push("Draft refers to a prior discussion or revision that was not in the thread or intent.");
  }
  if (words > maxWords) warnings.push(`Draft is longer than ${maxWords} words.`);

  return { text, words, warnings };
}

const SIGNOFF_RE =
  /(?:^|\n)\s*(best|best regards|kind regards|regards|thanks|thank you|sincerely|cheers|warm regards|saludos|atentamente|cordialement|freundlichen grüßen)\s*[,.]?\s*$/i;

/**
 * Local 3-4B models occasionally stop before the sign-off. Append a neutral
 * one rather than sending a draft that ends mid-air.
 */
export function ensureSignoff(text) {
  const value = String(text || "").trimEnd();
  if (!value) return value;
  if (SIGNOFF_RE.test(value)) return value;
  return `${value}\n\nBest,`;
}
