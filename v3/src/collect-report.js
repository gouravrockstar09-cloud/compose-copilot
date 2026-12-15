(() => {
  "use strict";

  const PD = globalThis.__cc3PageDiag;
  const existing = globalThis.__cc3Diag;
  let snapshot = null;
  try {
    snapshot = existing?.snapshot?.() || null;
  } catch {
    snapshot = null;
  }
  const adapter = snapshot?.adapter || "none";
  const profile = snapshot?.profile || "";
  const symptom = snapshot ? "manual_report" : "adapter_missing";

  if (!PD) {
    globalThis.__cc3ReportPayload = {
      schema: 1,
      source: "popup",
      symptom,
      adapter,
      profile,
      site: {
        host: location.hostname || "unknown-site",
        routeFlags: {
          taskMail: /(?:[?&])_task=mail\b/i.test(location.search),
          composeDeeplink: /deeplink\/compose/i.test(
            `${location.pathname}${location.hash}`
          ),
        },
      },
      detection: {},
      session: {},
      trace: [],
    };
    return;
  }

  globalThis.__cc3ReportPayload = PD.buildReport({
    source: "popup",
    symptom,
    adapter,
    profile,
    sessionSnapshot: snapshot,
    notes: snapshot
      ? ["Reported from toolbar popup on a page where an adapter is present."]
      : ["Reported from toolbar popup with no active Compose Copilot adapter on this page."],
  });
})();
