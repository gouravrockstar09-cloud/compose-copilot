const NUMBER_RE = /(?<![:.\d])\$?\d[\d,]*(?:\.\d+)?(?![:.\d])/g;

function words(text) {
  return (text.match(/\S+/g) || []).length;
}

function normalizeMatch(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\u00a0/g, " ");
}

function normalizeNumber(n) {
  return n.replace(/[$,]/g, "").replace(/^0+(?=\d)/, "");
}

function sourceNumbers(fixture) {
  const source = [
    ...(fixture.messages || []).flatMap((m) => [m.text, m.date]),
    fixture.intent || "",
    fixture.subject || "",
  ].join("\n");
  return new Set((source.match(NUMBER_RE) || []).map(normalizeNumber));
}

function outputNumbers(text) {
  return (text.match(NUMBER_RE) || []).map(normalizeNumber);
}

export function scoreOutput({ raw = "", text = "", warnings = [] }, fixture) {
  const lower = normalizeMatch(text);
  const mustUse = (fixture.mustUse || []).map((entry) => {
    const alternatives = Array.isArray(entry) ? entry : [entry];
    return {
      fact: alternatives.join(" / "),
      present: alternatives.some((fact) => lower.includes(normalizeMatch(fact))),
    };
  });
  const mustNot = (fixture.mustNot || []).map((entry) => {
    const alternatives = Array.isArray(entry) ? entry : [entry];
    return {
      fact: alternatives.join(" / "),
      present: alternatives.some((fact) => lower.includes(normalizeMatch(fact))),
    };
  });

  const knownNumbers = sourceNumbers(fixture);
  const unknownNumbers = [...new Set(outputNumbers(text).filter((n) => !knownNumbers.has(n)))];

  const markdown = /(^|\n)\s*(#{1,6}\s|\*\*|```|>\s|[-*]\s)|\*\*[^*]+\*\*/.test(text);
  const subjectLine = /(^|\n)\s*subject\s*:/i.test(raw);
  const commentary = /(^|\n)\s*(here(?:'s| is) (?:the|a) (?:draft|email|reply)|draft\s*:)/i.test(raw);
  const wordCount = words(text);
  const range = fixture.wordRange || [25, 260];
  const inRange = wordCount >= range[0] && wordCount <= range[1];

  const failures = [];
  if (mustUse.some((x) => !x.present)) failures.push("missing required fact");
  if (mustNot.some((x) => x.present)) failures.push("contains forbidden fact");
  if (unknownNumbers.length) failures.push("unknown number/date");
  if (markdown) failures.push("markdown");
  if (subjectLine) failures.push("subject line");
  if (commentary) failures.push("commentary wrapper");
  if (!inRange) failures.push(`word count ${wordCount} outside ${range[0]}-${range[1]}`);
  if (warnings.length) failures.push(...warnings.map((w) => w.toLowerCase()));

  return {
    pass: failures.length === 0,
    failures,
    mustUse,
    mustNot,
    unknownNumbers,
    markdown,
    subjectLine,
    commentary,
    wordCount,
    inRange,
    warnings,
  };
}

export { words };
