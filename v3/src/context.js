const APPROX_CHARS_PER_TOKEN = 4;

export function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(String(text).length / APPROX_CHARS_PER_TOKEN);
}

export function messageTokens(message) {
  const text = message?.text || "";
  return estimateTokens(text) + 8; // header allowance
}

/**
 * Keep the thread root, the latest message, and as many recent messages in
 * between as fit. The latest message is never dropped unless it alone exceeds
 * the budget, in which case its newest portion is kept.
 *
 * @param {Array<{from?:string,date?:string,text:string,self?:boolean,latestSelf?:boolean}>} messages
 * @param {number} maxTokens
 * @returns {{messages:Array, truncated:boolean, approxTokens:number}}
 */
export function truncateMessages(messages, maxTokens) {
  const list = (messages || [])
    .map((m) => ({
      from: String(m?.from || "").trim(),
      date: String(m?.date || "").trim(),
      text: String(m?.text || "").trim(),
      self: Boolean(m?.self),
      latestSelf: Boolean(m?.latestSelf),
    }))
    .filter((m) => m.text);

  if (list.length === 0) {
    return { messages: [], truncated: false, approxTokens: 0 };
  }

  const total = list.reduce((sum, m) => sum + messageTokens(m), 0);
  if (total <= maxTokens) {
    return { messages: list, truncated: false, approxTokens: total };
  }

  const latest = list[list.length - 1];
  const latestTokens = messageTokens(latest);
  if (latestTokens > maxTokens) {
    const keepChars = Math.max(200, maxTokens * APPROX_CHARS_PER_TOKEN);
    const text = latest.text.slice(-keepChars);
    return {
      messages: [{ ...latest, text: `[... earlier part of the latest message truncated ...]\n${text}` }],
      truncated: true,
      approxTokens: estimateTokens(text) + 8,
    };
  }

  // Start with the latest; add the first message (thread root) if it fits, then
  // walk backwards through the middle, keeping the most recent that fit.
  const selected = [latest];
  let used = latestTokens;
  const first = list[0];
  const firstIndex = 0;
  if (list.length > 1) {
    const firstTokens = messageTokens(first);
    if (used + firstTokens <= maxTokens) {
      selected.unshift(first);
      used += firstTokens;
    }
  }

  for (let i = list.length - 2; i > firstIndex; i -= 1) {
    const m = list[i];
    const t = messageTokens(m);
    if (used + t > maxTokens) break;
    selected.splice(selected.length - 1, 0, m);
    used += t;
  }

  return {
    messages: selected,
    truncated: selected.length < list.length,
    approxTokens: used,
  };
}

export function formatThread(messages) {
  if (!messages?.length) return "";
  if (messages.length === 1) {
    const first = messages[0];
    const from = String(first.from || "");
    if (from.startsWith("Visible conversation")) {
      return first.latestSelf
        ? `[VISIBLE CONVERSATION - oldest first; the latest message was SENT BY THE ACCOUNT OWNER - do not reply to it; write the next outgoing follow-up]\n${first.text}`
        : `[VISIBLE CONVERSATION - oldest first; the last message is the latest incoming message]\n${first.text}`;
    }
    if (from.startsWith("Quoted thread")) {
      return first.latestSelf
        ? `[QUOTED THREAD - newest first; the latest message was SENT BY THE ACCOUNT OWNER - do not reply to it; write the next outgoing follow-up]\n${first.text}`
        : `[QUOTED THREAD - newest first; the first block is the latest incoming message]\n${first.text}`;
    }
  }
  return messages
    .map((m, i) => {
      const last = i === messages.length - 1;
      const self = Boolean(m.self);
      const tags = [];
      if (self) tags.push("SENT BY ACCOUNT OWNER");
      if (last) {
        tags.push(
          self
            ? "LATEST - already sent by account owner; do not reply to it"
            : "LATEST - reply to this message"
        );
      }
      const header = `[${i + 1}] From: ${m.from || "unknown"} | Date: ${m.date || "unknown"}`;
      return `${header}${tags.length ? ` | [${tags.join(" | ")}]` : ""}\n${m.text}`;
    })
    .join("\n\n");
}
