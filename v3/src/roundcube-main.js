(() => {
  "use strict";

  if (window.__cc2rcBridge) return;
  window.__cc2rcBridge = true;

  const BRIDGE = "__cc2rc";
  const reply = (id, ok, result, error) => {
    try {
      window.postMessage(
        { [BRIDGE]: true, dir: "res", id, ok, result, error },
        location.origin
      );
    } catch {
      /* ignore */
    }
  };

  const getEditor = () => window.rcmail?.editor || null;
  const getTextarea = () => document.querySelector("#composebody");
  const isHtml = (editor) => Boolean(editor?.is_html?.());
  const getOriginal = (editor, html) =>
    html ? editor.get_content({ format: "html" }) : getTextarea()?.value || "";

  function content(editor, html) {
    if (!editor) return "";
    return html
      ? editor.get_content({ format: "html" })
      : getTextarea()?.value || "";
  }

  function insert(editor, text) {
    const html = isHtml(editor);
    const original = getOriginal(editor, html);
    const body = html ? editor.editor?.getBody?.() : null;

    if (html && editor.editor && body) {
      const tinymce = editor.editor;
      const sig = tinymce.dom?.get?.("_rc_sig") || body.querySelector("#_rc_sig");
      const rng = tinymce.dom.createRng();
      if (sig) {
        rng.setStartBefore(sig);
      } else {
        rng.setStart(body, 0);
      }
      rng.collapse(true);
      tinymce.focus();
      tinymce.selection.setRng(rng);
      editor.replace({ text });
      editor.save?.();
    } else {
      const ta = getTextarea();
      if (!ta) throw new Error("Compose editor not found.");
      const value = ta.value || "";
      const marker = value.lastIndexOf("-- \n");
      const pos = marker >= 0 ? marker : value.length;
      ta.focus();
      if (typeof ta.setSelectionRange === "function") ta.setSelectionRange(pos, pos);
      if (typeof editor.replace === "function") {
        editor.replace({ text });
      } else {
        ta.value = value.slice(0, pos) + text + value.slice(pos);
      }
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }

    return { ok: true, original, mode: html ? "html" : "text" };
  }

  function restore(editor, original) {
    const html = isHtml(editor);
    if (html && editor?.editor) {
      editor.set_content(original);
      editor.save?.();
    } else {
      const ta = getTextarea();
      if (!ta) throw new Error("Compose editor not found.");
      ta.value = original;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return { ok: true, mode: html ? "html" : "text" };
  }

  function state() {
    const editor = getEditor();
    return {
      ready: Boolean(editor && document.querySelector("#composebody")),
      isHtml: isHtml(editor),
      composeMode: window.rcmail?.env?.compose_mode ?? null,
      topPosting: window.rcmail?.env?.top_posting ?? null,
      mailbox: window.rcmail?.env?.mailbox ?? null,
      subject:
        document.querySelector("#compose-subject")?.value ?? null,
    };
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (!data || data[BRIDGE] !== true || data.dir !== "req") return;
    const { id, method, args } = data;
    try {
      const editor = getEditor();
      if (!editor) throw new Error("Roundcube editor is not ready.");
      if (method === "state") {
        reply(id, true, state());
      } else if (method === "get") {
        const html = isHtml(editor);
        reply(id, true, {
          ...state(),
          content: content(editor, html),
        });
      } else if (method === "insert") {
        reply(id, true, insert(editor, String(args?.text || "")));
      } else if (method === "restore") {
        reply(id, true, restore(editor, String(args?.original || "")));
      } else if (method === "focus") {
        editor.focus?.();
        reply(id, true, { ok: true });
      } else {
        throw new Error(`Unknown bridge method: ${method}`);
      }
    } catch (err) {
      reply(id, false, null, err?.message || "Editor bridge failed.");
    }
  });

  try {
    document.dispatchEvent(new CustomEvent("cc2rc:ready"));
  } catch {
    /* ignore */
  }
})();
