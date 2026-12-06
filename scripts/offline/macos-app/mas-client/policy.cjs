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
 *      the user's own browser.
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

/**
 * Decide what to do with a main-frame navigation or redirect.
 * Returns "allow", "external" (stop it and open in the browser) or "block".
 */
function navigationDecision({ targetUrl, confirmedUrl, firstRunUrl }) {
  if (isFirstRunDocument(targetUrl, firstRunUrl)) return "allow";
  if (confirmedUrl && isSameCommandCenter(confirmedUrl, targetUrl)) return "allow";
  try {
    const protocol = new URL(targetUrl).protocol;
    return protocol === "https:" || protocol === "http:" || protocol === "mailto:" ? "external" : "block";
  } catch {
    return "block";
  }
}

module.exports = { isFirstRunDocument, connectionChangeAllowed, navigationDecision };
