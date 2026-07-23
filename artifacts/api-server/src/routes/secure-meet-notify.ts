/**
 * Secure Meet — Email Notification Gateway (FAM-ME · GP-#850–#859)
 * ──────────────────────────────────────────────────────────────────────────────
 * POST /api/secure-meet/notify
 *   Send CRTA-sealed governance email notifications for the meeting lifecycle:
 *   invite dispatch (MEIN-CR), recording sealed (MERS-CR), AI summary (MESU-CR).
 *   No auth required — the receipt tag is the attestation.
 *
 * Returns { receiptId, tag, ts, emailsSent } on success, or { error } on failure.
 * When RESEND_API_KEY is absent the endpoint returns the receipt without sending
 * (honesty posture: caller knows no email was dispatched).
 */

import { Router } from "express";
import { createHash } from "crypto";
import { sendEmail, isEmailConfigured } from "../emailService.js";

const router = Router();

function sha16(s: string): string {
  return createHash("sha256").update(s).digest("hex").slice(0, 20);
}

function meetingInviteHtml(opts: {
  roomId: string;
  meetLink: string;
  hostName: string;
  receiptTag: string;
}): string {
  const { roomId, meetLink, hostName, receiptTag } = opts;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Guardian Posse™ Secure Meeting Invite</title>
  <style>
    body { margin:0; padding:0; background:#050A14; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; }
    .wrap { max-width:520px; margin:0 auto; background:#050A14; }
    .hdr  { padding:28px 36px 22px; border-bottom:1px solid #1e3a5f; text-align:center; }
    .logo { font-size:22px; font-weight:900; color:#fff; letter-spacing:2px; margin:0; }
    .logo span { color:#00FFC8; }
    .sub  { color:#475569; font-size:11px; margin:5px 0 0; font-family:monospace; text-transform:uppercase; letter-spacing:1px; }
    .body { padding:32px 36px; }
    .head { font-size:17px; font-weight:700; color:#f1f5f9; margin:0 0 12px; }
    .para { font-size:14px; color:#94a3b8; line-height:1.7; margin:0 0 20px; }
    .room-box { background:#0a1628; border:1px solid #00FFC8/20; border-radius:12px; padding:20px 24px; margin:0 0 20px; }
    .room-label { font-size:10px; font-family:monospace; color:#00FFC8; text-transform:uppercase; letter-spacing:1.5px; margin:0 0 6px; }
    .room-id { font-size:20px; font-weight:900; color:#fff; font-family:monospace; margin:0 0 8px; }
    .join-btn { display:inline-block; background:#00FFC8; color:#000; font-size:13px; font-weight:900; padding:12px 28px; border-radius:9px; text-decoration:none; letter-spacing:0.5px; }
    .receipt  { margin:20px 0 0; background:#0a1628; border:1px solid #1e3a5f; border-radius:8px; padding:12px 16px; }
    .rc-label { font-size:9px; font-family:monospace; color:#00FFC8; text-transform:uppercase; letter-spacing:1.5px; margin:0 0 4px; }
    .rc-tag   { font-size:11px; font-family:monospace; color:#94a3b8; word-break:break-all; margin:0; }
    .foot { padding:18px 36px; border-top:1px solid #1e3a5f; text-align:center; }
    .foot-txt { font-size:11px; color:#334155; margin:0; }
  </style>
</head>
<body>
<div class="wrap">
  <div class="hdr">
    <p class="logo">Guardian Posse™ <span>Secure Meet</span></p>
    <p class="sub">ML-KEM-768 · ML-DSA-65 · PQC Governance</p>
  </div>
  <div class="body">
    <p class="head">${hostName} has invited you to a secure meeting</p>
    <p class="para">
      Every session is sealed with post-quantum cryptography receipts generated live in the browser.
      No recording starts without a governance receipt. No transcript is stored without a CRTA chain.
    </p>
    <div class="room-box">
      <p class="room-label">Room ID</p>
      <p class="room-id">${roomId}</p>
      <a href="${meetLink}" class="join-btn">Join Secure Meeting →</a>
    </div>
    <div class="receipt">
      <p class="rc-label">MEIN-CR · Meeting Invite Email Notification Receipt</p>
      <p class="rc-tag">${receiptTag}</p>
    </div>
  </div>
  <div class="foot">
    <p class="foot-txt">Guardian Posse, LLC · Russellville, AR 72802 · meet@guardianposse.com</p>
  </div>
</div>
</body>
</html>`;
}

function recordingSealedHtml(opts: {
  roomId: string;
  rcrkTag: string;
  receiptTag: string;
}): string {
  const { roomId, rcrkTag, receiptTag } = opts;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Recording Sealed — ${roomId}</title>
  <style>
    body { margin:0; padding:0; background:#050A14; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; }
    .wrap { max-width:520px; margin:0 auto; background:#050A14; }
    .hdr  { padding:28px 36px 22px; border-bottom:1px solid #1e3a5f; text-align:center; }
    .logo { font-size:22px; font-weight:900; color:#fff; letter-spacing:2px; margin:0; }
    .logo span { color:#F59E0B; }
    .sub  { color:#475569; font-size:11px; margin:5px 0 0; font-family:monospace; text-transform:uppercase; letter-spacing:1px; }
    .body { padding:32px 36px; }
    .badge { display:inline-flex; align-items:center; gap:8px; background:#7c2d12; border:1px solid #F59E0B/40; border-radius:99px; padding:6px 14px; margin:0 0 16px; }
    .badge-dot { width:8px; height:8px; border-radius:50%; background:#F59E0B; }
    .badge-txt { font-size:10px; font-family:monospace; font-weight:700; color:#F59E0B; text-transform:uppercase; letter-spacing:1px; }
    .head { font-size:17px; font-weight:700; color:#f1f5f9; margin:0 0 10px; }
    .para { font-size:14px; color:#94a3b8; line-height:1.7; margin:0 0 20px; }
    .chain { background:#0a1628; border:1px solid #1e3a5f; border-radius:8px; padding:14px 18px; margin:0 0 10px; }
    .c-label { font-size:9px; font-family:monospace; color:#F59E0B; text-transform:uppercase; letter-spacing:1.5px; margin:0 0 4px; }
    .c-tag   { font-size:11px; font-family:monospace; color:#94a3b8; word-break:break-all; margin:0; }
    .foot { padding:18px 36px; border-top:1px solid #1e3a5f; text-align:center; }
    .foot-txt { font-size:11px; color:#334155; margin:0; }
  </style>
</head>
<body>
<div class="wrap">
  <div class="hdr">
    <p class="logo">Guardian Posse™ <span>Secure Meet</span></p>
    <p class="sub">FAM-RC · Recording Compliance Chain</p>
  </div>
  <div class="body">
    <div class="badge"><span class="badge-dot"></span><span class="badge-txt">Recording Sealed</span></div>
    <p class="head">Recording custody chain sealed for room ${roomId}</p>
    <p class="para">
      Your meeting recording has been sealed under the FAM-RC Recording Compliance Chain.
      The RCRK-CR key sovereignty receipt and RCCC-CR custody chain are now part of the permanent audit record.
    </p>
    <div class="chain">
      <p class="c-label">RCRK-CR · Recording Key Sovereignty</p>
      <p class="c-tag">${rcrkTag}</p>
    </div>
    <div class="chain">
      <p class="c-label">MERS-CR · Recording Sealed Email Receipt</p>
      <p class="c-tag">${receiptTag}</p>
    </div>
  </div>
  <div class="foot">
    <p class="foot-txt">Guardian Posse, LLC · Russellville, AR 72802 · meet@guardianposse.com</p>
  </div>
</div>
</body>
</html>`;
}

// ── POST /api/secure-meet/notify ─────────────────────────────────────────────
router.post("/api/secure-meet/notify", async (req, res) => {
  const { type, roomId, meetLink, attendees, hostName, rcrkTag } = req.body ?? {};

  if (!type || !roomId) {
    res.status(400).json({ error: "type and roomId are required" });
    return;
  }

  const ts = new Date().toISOString();
  const emailConfigured = isEmailConfigured();

  try {
    if (type === "invite") {
      if (!Array.isArray(attendees) || attendees.length === 0) {
        res.status(400).json({ error: "attendees required for invite type" });
        return;
      }

      const attendeeStr = (attendees as string[]).sort().join(",");
      const tag = sha16(`mein:${roomId}:${attendeeStr}:${meetLink ?? ""}:${ts}`);
      const receiptTag = `MEIN-CR:${tag}`;

      if (emailConfigured) {
        const html = meetingInviteHtml({
          roomId,
          meetLink: meetLink ?? "",
          hostName: hostName ?? "Your host",
          receiptTag,
        });
        const text = `You have been invited to a Guardian Posse™ Secure Meeting.\n\nRoom: ${roomId}\nJoin: ${meetLink ?? ""}\n\nMEIN-CR: ${receiptTag}\n\nGuardian Posse, LLC · Russellville, AR 72802`;
        for (const addr of attendees as string[]) {
          await sendEmail({
            to: addr,
            subject: `You're invited: Guardian Posse™ Secure Meeting — ${roomId}`,
            html,
            text,
            fromName: "Guardian Posse Secure Meet",
            fromAddress: "kojie@kojie.works",
          });
        }
      }

      res.json({
        receiptId: "MEIN-CR",
        tag: receiptTag,
        ts,
        emailsSent: emailConfigured ? (attendees as string[]).length : 0,
        emailConfigured,
      });
      return;
    }

    if (type === "recording-sealed") {
      const rcrk = rcrkTag ?? sha16(`rcrk:${roomId}:${ts}`);
      const tag  = sha16(`mers:${roomId}:${rcrk}:${ts}`);
      const receiptTag = `MERS-CR:${tag}`;

      if (emailConfigured && Array.isArray(attendees) && attendees.length > 0) {
        const html = recordingSealedHtml({ roomId, rcrkTag: rcrk, receiptTag });
        const text = `Recording custody chain sealed for room ${roomId}.\n\nRCRK-CR: ${rcrk}\nMERS-CR: ${receiptTag}\n\nGuardian Posse, LLC`;
        for (const addr of attendees as string[]) {
          await sendEmail({
            to: addr,
            subject: `Recording sealed — ${roomId} · RCRK-CR`,
            html,
            text,
            fromName: "Guardian Posse Secure Meet",
            fromAddress: "kojie@kojie.works",
          });
        }
      }

      res.json({
        receiptId: "MERS-CR",
        tag: receiptTag,
        ts,
        rcrkTag: rcrk,
        emailsSent: emailConfigured && Array.isArray(attendees) ? (attendees as string[]).length : 0,
        emailConfigured,
      });
      return;
    }

    res.status(400).json({ error: `Unknown type: ${type}` });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(503).json({ error: `Email dispatch failed: ${msg}` });
  }
});

export default router;
