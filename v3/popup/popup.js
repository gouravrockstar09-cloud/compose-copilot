const els = {
  version: document.getElementById("version"),
  provider: document.getElementById("provider"),
  site: document.getElementById("site"),
  genericBtn: document.getElementById("generic-btn"),
  genericNote: document.getElementById("generic-note"),
  roundcubeBtn: document.getElementById("roundcube-btn"),
  roundcubeNote: document.getElementById("roundcube-note"),
  setupBtn: document.getElementById("setup-btn"),
  reportBtn: document.getElementById("report-btn"),
  status: document.getElementById("status"),
};

const state = {
  tabId: null,
  url: null,
  origin: null,
  host: null,
  injectable: false,
  builtInGmail: false,
  builtInRoundcube: false,
  roundcubeEnabled: false,
  sites: [],
};

function setStatus(text, kind = "") {
  els.status.textContent = text || "";
  els.status.className = `status${kind ? ` ${kind}` : ""}`;
}

function send(message) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(res || { ok: false, error: "No response from the extension." });
      });
    } catch (err) {
      resolve({ ok: false, error: err?.message || "Could not reach the extension." });
    }
  });
}

function isOutlookHost(host) {
  return (
    host === "outlook.cloud.microsoft" ||
    host === "outlook.com" ||
    host === "outlook.live.com" ||
    host === "outlook.office.com" ||
    host === "outlook.office365.com" ||
    host === "outlook.office365.us"
  );
}

function isInjectableUrl(url) {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    if (u.hostname === "chromewebstore.google.com") return false;
    if (u.hostname === "chrome.google.com" && u.pathname.startsWith("/webstore")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function renderButtons() {
  const builtIn = state.builtInGmail || state.builtInRoundcube;
  els.genericBtn.hidden = false;
  const roundcubeActivePage =
    state.roundcubeEnabled && /[?&]_task=mail\b/i.test(state.url || "");
  if (state.builtInGmail) {
    els.genericBtn.textContent = "Built-in Gmail adapter is active";
    els.genericBtn.disabled = true;
    els.genericNote.textContent = "Use the sparkle inside Gmail compose.";
  } else if (state.builtInRoundcube) {
    els.genericBtn.textContent = "Built-in Roundcube adapter is active";
    els.genericBtn.disabled = true;
    els.genericNote.textContent = "Built-in on this academic webmail host.";
  } else if (roundcubeActivePage) {
    els.genericBtn.textContent = "Roundcube adapter is active on this page";
    els.genericBtn.disabled = true;
    els.genericNote.textContent = "Disable Roundcube on this site to use generic mode instead.";
  } else if (!state.injectable) {
    els.genericBtn.textContent = "This page cannot be used";
    els.genericBtn.disabled = true;
    els.genericNote.textContent = "Open a webmail page first.";
  } else {
    els.genericBtn.textContent = "Draft on this page";
    els.genericBtn.disabled = false;
    els.genericNote.textContent = isOutlookHost(state.host)
      ? "Adds the Compose Copilot Outlook Web adapter to the compose box on this page."
      : "Adds the Compose Copilot sparkle to the compose box on this page.";
  }
  if (els.reportBtn) {
    els.reportBtn.hidden = !state.injectable;
    els.reportBtn.disabled = !state.injectable;
  }

  if (!builtIn && state.injectable && state.url?.startsWith("https://")) {
    els.roundcubeBtn.hidden = false;
    els.roundcubeBtn.disabled = false;
    els.roundcubeNote.hidden = false;
    if (state.roundcubeEnabled) {
      els.roundcubeBtn.textContent = "Disable Roundcube on this site";
      els.roundcubeNote.textContent =
        "Roundcube adapter is enabled on this site. Remove it to revoke permission.";
    } else {
      els.roundcubeBtn.textContent = "Enable Roundcube on this site";
      els.roundcubeNote.textContent =
        "Only for Roundcube webmail. Requires permission for this site.";
    }
  } else {
    els.roundcubeBtn.hidden = true;
    els.roundcubeNote.hidden = true;
  }
}

async function loadSites() {
  const res = await send({ type: "sitesList" });
  if (res?.ok && Array.isArray(res.roundcubeSites)) {
    state.sites = res.roundcubeSites;
    state.roundcubeEnabled =
      Boolean(state.origin) && res.roundcubeSites.includes(state.origin);
  }
  renderButtons();
}

async function loadStatus() {
  const res = await send({ type: "status" });
  if (res && !res.error) {
    els.provider.textContent = res.configured
      ? `${res.providerLabel} · ${res.model}`
      : `${res.providerLabel} · setup needed`;
  } else {
    els.provider.textContent = "Provider status unavailable";
  }
}

async function genericClick() {
  if (!state.injectable || state.builtInGmail || state.builtInRoundcube) return;
  els.genericBtn.disabled = true;
  setStatus("Adding Compose Copilot to this page…");
  try {
    await chrome.scripting.executeScript({
      target: { tabId: state.tabId },
      files: ["src/diag.js", "src/generic.js"],
    });
    setStatus("Ready.", "ok");
    window.setTimeout(() => window.close(), 150);
  } catch (err) {
    els.genericBtn.disabled = false;
    setStatus(
      err?.message?.includes("cannot access")
        ? "Chrome blocked access to this page. Reload the page and try again."
        : err?.message || "Could not inject on this page.",
      "err"
    );
  }
}

async function reportClick() {
  if (!state.injectable || !Number.isInteger(state.tabId)) return;
  els.reportBtn.disabled = true;
  setStatus("Preparing report…");
  try {
    await chrome.scripting.executeScript({
      target: { tabId: state.tabId },
      files: ["src/diag.js", "src/collect-report.js"],
    });
    const results = await chrome.scripting.executeScript({
      target: { tabId: state.tabId },
      func: () => globalThis.__cc3ReportPayload || null,
    });
    const report = results?.[0]?.result;
    if (!report || typeof report !== "object") {
      throw new Error("Could not collect diagnostics from this page.");
    }
    const res = await send({ type: "openIssue", report });
    if (!res?.ok) {
      throw new Error(res?.error || "Could not open the issue draft.");
    }
    setStatus(
      res.mode === "report" ? "Opening report page…" : "Opening GitHub issue draft…",
      "ok"
    );
    window.setTimeout(() => window.close(), 250);
  } catch (err) {
    els.reportBtn.disabled = false;
    setStatus(
      err?.message?.includes("cannot access")
        ? "Chrome blocked access to this page. Reload the page and try again."
        : err?.message || "Could not prepare a report for this page.",
      "err"
    );
  }
}

async function roundcubeClick() {
  if (!state.origin || state.builtInRoundcube) return;
  if (state.roundcubeEnabled) {
    els.roundcubeBtn.disabled = true;
    setStatus("Disabling Roundcube on this site…");
    const res = await send({
      type: "sitesRemoveRoundcube",
      origin: state.origin,
    });
    if (!res?.ok) {
      els.roundcubeBtn.disabled = false;
      setStatus(res?.error || "Could not disable this site.", "err");
      return;
    }
    state.sites = res.roundcubeSites || [];
    state.roundcubeEnabled = false;
    renderButtons();
    setStatus("Roundcube disabled on this site. Reload the tab to remove existing UI.", "ok");
    return;
  }

  const origin = state.origin;
  els.roundcubeBtn.disabled = true;
  setStatus("Requesting permission for this site…");
  let granted = false;
  try {
    granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
  } catch {
    granted = false;
  }
  if (!granted) {
    els.roundcubeBtn.disabled = false;
    setStatus("Permission was not granted.", "err");
    return;
  }
  const res = await send({
    type: "sitesAddRoundcube",
    origin,
    tabId: state.tabId,
  });
  if (!res?.ok) {
    els.roundcubeBtn.disabled = false;
    setStatus(res?.error || "Could not enable Roundcube on this site.", "err");
    return;
  }
  state.sites = res.roundcubeSites || [];
  state.roundcubeEnabled = true;
  renderButtons();
  setStatus("Roundcube enabled. Open a reply or new compose on this site.", "ok");
}

async function init() {
  try {
    const manifest = chrome.runtime.getManifest?.();
    if (manifest?.version) els.version.textContent = `v${manifest.version}`;
  } catch {
    /* ignore */
  }

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    state.tabId = tab?.id ?? null;
    state.url = tab?.url || "";
    const u = state.url ? new URL(state.url) : null;
    state.origin = u && u.protocol === "https:" ? `https://${u.hostname.toLowerCase()}` : null;
    state.host = u?.hostname || "";
    state.injectable = isInjectableUrl(state.url);
    state.builtInGmail = state.host === "mail.google.com";
    state.builtInRoundcube =
      state.url.startsWith("https://") &&
      (state.host === "ac.in" || state.host.endsWith(".ac.in"));
    els.site.textContent = state.host || "Unavailable";
  } catch {
    state.injectable = false;
    els.site.textContent = "Unavailable";
  }

  els.genericBtn.addEventListener("click", genericClick);
  els.roundcubeBtn.addEventListener("click", roundcubeClick);
  els.setupBtn.addEventListener("click", () => {
    chrome.runtime.openOptionsPage?.();
    window.close();
  });
  els.reportBtn?.addEventListener("click", reportClick);

  renderButtons();
  await Promise.all([loadStatus(), loadSites()]);
}

init();
