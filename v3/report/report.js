import {
  buildGitHubIssueUrl,
  buildIssueDraft,
  FULL_LAYOUT,
  ISSUE_URL_LIMIT,
} from "../src/report.js";

const els = {
  title: document.getElementById("title"),
  body: document.getElementById("body"),
  siteNote: document.getElementById("site-note"),
  openIssue: document.getElementById("open-issue"),
  copyReport: document.getElementById("copy-report"),
  downloadJson: document.getElementById("download-json"),
  status: document.getElementById("status"),
};

let report = null;

function setStatus(text, isError = false) {
  els.status.textContent = text || "";
  els.status.classList.toggle("err", Boolean(isError));
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

function downloadJson() {
  const payload = {
    report,
    issue: {
      title: els.title.value.trim(),
      body: els.body.value,
    },
  };
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `compose-copilot-report-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function disableAll() {
  els.title.disabled = true;
  els.body.disabled = true;
  els.openIssue.disabled = true;
  els.copyReport.disabled = true;
  els.downloadJson.disabled = true;
}

async function init() {
  try {
    const got = await chrome.storage.session.get([
      "cc3_last_report",
      "cc3_last_issue",
    ]);
    report = got?.cc3_last_report || null;
    if (!report || typeof report !== "object") {
      disableAll();
      setStatus("No report was found. Open the report again from Compose Copilot.", true);
      return;
    }
    const storedIssue = got?.cc3_last_issue;
    const draft =
      storedIssue && typeof storedIssue.body === "string"
        ? {
            title: String(storedIssue.title || ""),
            body: String(storedIssue.body || ""),
          }
        : buildIssueDraft(report, FULL_LAYOUT);
    els.title.value = draft.title;
    els.body.value = draft.body;
    const host = report.site?.host || "";
    els.siteNote.textContent = host
      ? `Site included: ${host}. Edit or remove the "Site:" line below if you prefer not to share the domain.`
      : "No site hostname is included.";
  } catch (err) {
    disableAll();
    setStatus(err?.message || "Could not load the report.", true);
  }
}

els.openIssue?.addEventListener("click", async () => {
  if (!report) return;
  const title = els.title.value.trim() || "Compose Copilot issue";
  const body = els.body.value;
  const full = `${title}\n\n${body}`;
  const url = buildGitHubIssueUrl(title, body);
  if (url.length <= ISSUE_URL_LIMIT) {
    window.open(url, "_blank", "noopener");
    setStatus("Opening GitHub issue draft. Nothing is sent until you click Submit new issue.");
    return;
  }
  const copied = await copyText(full);
  if (copied) {
    const fallback = buildGitHubIssueUrl(
      title,
      "Paste the Compose Copilot report here (it was copied to your clipboard). You can also attach the downloaded JSON report."
    );
    window.open(fallback, "_blank", "noopener");
    setStatus(
      "Report copied. Paste it into the GitHub issue body with Ctrl+V before submitting."
    );
  } else {
    setStatus(
      "The report is too long to prefill and the clipboard is blocked. Use Copy report / Download JSON.",
      true
    );
  }
});

els.copyReport?.addEventListener("click", async () => {
  if (!report) return;
  const text = `${els.title.value.trim()}\n\n${els.body.value}`;
  const ok = await copyText(text);
  setStatus(ok ? "Report copied to clipboard." : "Clipboard is blocked; select the text and copy it.", !ok);
});

els.downloadJson?.addEventListener("click", () => {
  if (!report) return;
  downloadJson();
  setStatus("Report JSON downloaded.");
});

init();
