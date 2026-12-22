"use client";
// The site's own report of its key events (export, cta_click) to its own record:
// POST /api/_site/events, which the Worker stores in D1 shipsite_events.
// It fires at the moment the event happens, never blocks or breaks the action
// it reports, and works whether or not the measurement kit's own listeners
// fire (the kit skips clicks inside the sample take).
type Props = Record<string, string | number | boolean>;

export function siteTrack(name: string, props: Props = {}): void {
  if (typeof window === "undefined") return;
  try {
    window.clarity?.("event", name);
    window.clarity?.("set", "funnel_step", name);
  } catch { /* the reported action goes on */ }
  const body = JSON.stringify({ name, path: window.location.pathname, props });
  try {
    if (navigator.sendBeacon?.("/api/_site/events", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/_site/events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch { /* the reported action goes on */ }
}
