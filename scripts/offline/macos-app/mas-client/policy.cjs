"use strict";
/**
 * Mac App Store client — trust policy (pure, testable without Electron).
 *
 * Two rules protect the confirmed-connection boundary:
 *   1. Only Jacob's packaged first-run page, as the window's top-level frame,
 *      and only while no remote site is open, may review or confirm a
 *      connection. Remote Hub or hosted content can never change it.
 *   2. The window only ever shows the first-run page or the confirmed site.
 *      Navigations AND redirects anywhere else are stopped; web links open in
 *      the user's own browser. The one exception is the brand's explicit
 *      signInOrigins list, which is passed in only while the confirmed site
 *      is the HOSTED service, so hosted sign-in (for example "Continue with
 *      Google") can finish inside the app instead of in the browser.
 */
const { isSameCommandCenter } = require("./connection.cjs");

/** Compare a document URL with the packaged first-run file, ignoring query and fragment. */
function isFirstRunDocument(documentUrl, firstRunUrl) {
  try {
    const doc = new URL(documentUrl);
    const expected = new URL(firstRunUrl);
    return doc.protocol === "file:" && expected.protocol === "file:" && doc.pathname === expected.pathname;
  } catch {
    return false;
  }
}

/**
 * Decide whether a connection-changing IPC call is allowed.
 * @param {{ frameUrl: string, isTopFrame: boolean, firstRunUrl: string, connected: boolean }} input
 */
function connectionChangeAllowed({ frameUrl, isTopFrame, firstRunUrl, connected }) {
  if (connected) return { ok: false, reason: "A site is open. Use Change connection… in the app menu." };
  if (!isTopFrame) return { ok: false, reason: "Only Jacob's setup screen can change the connection." };
  if (!isFirstRunDocument(frameUrl, firstRunUrl)) return { ok: false, reason: "Only Jacob's setup screen can change the connection." };
  return { ok: true };
}

/** True when targetUrl is an https page on one of the exact listed sign-in origins. */
function isSignInOrigin(targetUrl, signInOrigins) {
  if (!Array.isArray(signInOrigins) || !signInOrigins.length) return false;
  try {
    const url = new URL(targetUrl);
    return url.protocol === "https:" && !url.username && !url.password && signInOrigins.includes(url.origin);
  } catch {
    return false;
  }
}

/**
 * Decide what to do with a main-frame navigation or redirect.
 * Returns "allow", "external" (stop it and open in the browser) or "block".
 * signInOrigins must be supplied only while the confirmed site is the hosted service.
 */
function navigationDecision({ targetUrl, confirmedUrl, firstRunUrl, signInOrigins = [] }) {
  if (isFirstRunDocument(targetUrl, firstRunUrl)) return "allow";
  if (confirmedUrl && isSameCommandCenter(confirmedUrl, targetUrl)) return "allow";
  if (confirmedUrl && isSignInOrigin(targetUrl, signInOrigins)) return "allow";
  try {
    const protocol = new URL(targetUrl).protocol;
    return protocol === "https:" || protocol === "http:" || protocol === "mailto:" ? "external" : "block";
  } catch {
    return "block";
  }
}

module.exports = { isFirstRunDocument, isSignInOrigin, connectionChangeAllowed, navigationDecision };
