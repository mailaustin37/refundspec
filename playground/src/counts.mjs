const duration = 30 * 86400000;
const allowed = new Set(["example_edit","editor_open","cases_checked","python_requested","json_requested"]);

export function makeCounter(start, post, now = Date.now) {
  let enabled = false;
  let revision = 0;
  const seen = new Set();
  const open = () => Number.isFinite(start) && now() >= start && now() < start + duration;
  const capture = () => enabled && open() ? revision : null;
  function record(stage, ticket) {
    if (ticket === null || ticket !== capture() || !allowed.has(stage) || seen.has(stage)) return;
    seen.add(stage);
    try {
      void post(stage).catch(() => {});
    } catch {
      // Never interrupt a refund comparison when counting is blocked.
    }
  }
  return {
    capture, open, record,
    choose(state) {
      revision++;
      enabled = state === true && open();
    }
  };
}

export function install() {
  if (location.origin !== "https://mailaustin37.github.io" || !location.pathname.startsWith("/refundspec/")) return;
  const endpoint = "https://refundspec-pilot.mailnosa60.workers.dev/count";
  const start = Date.parse("2026-12-28T23:00:00Z");
  const counter = makeCounter(start, stage => fetch(endpoint, {
    method: "POST", body: stage, credentials: "omit", referrerPolicy: "no-referrer",
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500),
  }));
  const section = document.getElementById("measure");
  const box = document.getElementById("shareUsage");
  function disable() {
    box.checked = false;
    counter.choose(false);
  }
  function refresh() {
    section.hidden = !counter.open();
    if (section.hidden) disable();
  }
  box.addEventListener("change", () => {
    counter.choose(box.checked);
    if (box.checked && document.getElementById("example").value === "custom")
      counter.record("editor_open", counter.capture());
  });
  window.addEventListener("pageshow", () => {disable(); refresh();});
  window.addEventListener("pagehide", disable);
  document.addEventListener("visibilitychange", refresh);
  disable();
  function checkWindow(){
    refresh();
    const now=Date.now();
    if (now < start+duration)
      setTimeout(checkWindow, Math.min(86400000, Math.max(10,(now < start ? start : start + duration) - now)));
  }
  checkWindow();
  return counter;
}
