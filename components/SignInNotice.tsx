"use client";

// The sign-in cancel/failure banner (site addition).
// Google sign-in's callback (backend/auth.mjs) sends a cancelled or failed
// sign-in back to the home page as /?sign_in=<error code>, and a success to
// its returnTo with no parameter at all. Until now that error landing was
// silent: nothing on the site read the parameter, so a visitor who stopped at
// Google's consent screen came back to an unchanged page and read it as
// "Sign in did nothing". This banner closes that gap, and nothing else:
//
//   - Mounted once on the home page (app/page.tsx). It renders nothing on the
//     server and nothing at all without a non-empty ?sign_in= parameter — a
//     successful return never shows a notice.
//   - With an error code it shows one bilingual line ("Sign-in wasn't
//     completed — you can try again anytime." / 「登录未完成，可随时重试。」) with a
//     "Sign in again" link built the way components/AccountArea.tsx builds its
//     Sign in link (/api/auth/google/start?returnTo=<this page>; the returnTo
//     strips the sign_in parameter, so a completed retry cannot re-open this
//     notice) and a close button that clears the parameter with
//     history.replaceState, so refreshing does not bring the banner back.
//   - The banner is a client-side portal prepended to <body> (the same
//     mechanism components/PageIndex.tsx uses for its index), so it needs no
//     change to PageRenderer or the platform's Layout kit, and it touches no
//     other flow — the tool, the paywall, checkout and export stay as they are.
//   - Its look is the site's tokens (--surface, --text, --line, --accent,
//     --radius-control) with plain fallbacks, as the starter's other client
//     components do. The words live here (not lib/ui-strings.ts) because this
//     change's writable scope is this component only; showing both languages
//     covers the site's visitors without reading the locale.

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

const ENGLISH = "Sign-in wasn't completed — you can try again anytime.";
const CHINESE = "登录未完成，可随时重试。";
const SIGN_IN_AGAIN = "Sign in again · 重新登录";
const DISMISS = "Dismiss / 关闭";

const look = {
  banner: {
    boxSizing: "border-box",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px 16px",
    width: "100%",
    padding: "10px 16px",
    background: "var(--surface, Canvas)",
    color: "var(--text, CanvasText)",
    borderBottom: "1px solid var(--line, rgba(127, 127, 127, 0.35))",
    font: "inherit",
  },
  words: { margin: 0, display: "grid", gap: "2px", minWidth: 0, fontSize: "0.9375rem", lineHeight: 1.45 },
  line: { margin: 0 },
  signIn: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: "36px",
    padding: "6px 14px",
    border: "1px solid var(--accent, currentColor)",
    borderRadius: "var(--radius-control, 10px)",
    background: "var(--accent, transparent)",
    color: "var(--on-accent, inherit)",
    font: "inherit",
    fontWeight: 600,
    textDecoration: "none",
    whiteSpace: "nowrap",
    cursor: "pointer",
  },
  close: {
    marginInlineStart: "auto",
    minWidth: "32px",
    minHeight: "32px",
    padding: 0,
    border: "none",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    fontSize: "1.125rem",
    lineHeight: 1,
    cursor: "pointer",
  },
} satisfies Record<string, CSSProperties>;

type Notice = { code: string; returnTo: string };

/** The one sign-in notice on the page: mounted by app/page.tsx, silent without the error parameter. */
export function SignInNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);

  // Static export: the server never sees the query, so the parameter is read
  // once in the browser after hydration.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const code = query.get("sign_in");
    if (!code) return;
    // Back to this page without the sign_in parameter: a retry that completes
    // must not land on a URL that re-opens this notice.
    query.delete("sign_in");
    const rest = query.toString();
    setNotice({ code, returnTo: `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}` });
    const el = document.createElement("div");
    document.body.prepend(el);
    setHost(el);
    return () => { el.remove(); };
  }, []);

  const dismiss = useCallback(() => {
    setNotice(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("sign_in");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  if (!notice || !host) return null;
  return createPortal(
    <div role="status" data-shipsite-sign-in-error={notice.code} style={look.banner}>
      <div style={look.words}>
        <p style={look.line}>{ENGLISH}</p>
        <p style={look.line} lang="zh-Hans">{CHINESE}</p>
      </div>
      <a href={`/api/auth/google/start?returnTo=${encodeURIComponent(notice.returnTo)}`} data-shipsite-sign-in-retry="true" style={look.signIn}>{SIGN_IN_AGAIN}</a>
      <button type="button" aria-label={DISMISS} title={DISMISS} style={look.close} onClick={dismiss}>×</button>
    </div>,
    host,
  );
}
