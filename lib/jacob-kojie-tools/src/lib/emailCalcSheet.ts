/**
 * emailCalcSheet — Send a nuclear calc sheet via email.
 *
 * Prompts the user for their email address, builds the full HTML calc sheet
 * (same template as the print flow), and POSTs it to the API server which
 * delivers it via Gmail SMTP.
 *
 * Usage:
 *   import { emailCalcSheet } from "@/lib/emailCalcSheet";
 *   // inside an async handler:
 *   await emailCalcSheet(nuclearReportConfig);
 */

import { toast } from "sonner";
import { buildNuclearReportHtml, generateDocNumber, NuclearReportConfig } from "./openNuclearReport";

const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");

/** Basic email format check — not exhaustive, just catches obvious errors. */
function isValidEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
}

/**
 * Prompt for email address, build the calc sheet HTML, and send via the API.
 * Shows sonner toasts for loading / success / error states.
 */
export async function emailCalcSheet(cfg: NuclearReportConfig): Promise<void> {
  const to = window.prompt(
    "Send this calculation sheet to (email address):\n\nThe full print-quality HTML document will be delivered as the email body."
  );

  if (to === null) return;           // user pressed Cancel
  if (!isValidEmail(to)) {
    toast.error("Please enter a valid email address (e.g. name@example.com).");
    return;
  }

  const docNum  = generateDocNumber();
  const html    = buildNuclearReportHtml({ ...cfg, docNumber: docNum });
  const subject = `[GP Nuclear Tools] ${cfg.title} · ${docNum}`;

  const toastId = toast.loading("Sending calc sheet…");

  try {
    const res = await fetch(`${BASE}/api/calc-sheet/email`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ to: to.trim(), subject, html }),
    });

    if (res.ok) {
      toast.success(`✓ Calc sheet (${docNum}) sent to ${to.trim()}`, { id: toastId, duration: 6000 });
    } else {
      const data = await res.json().catch(() => ({})) as { error?: string };
      toast.error(data.error || "Email send failed — check server logs.", { id: toastId });
    }
  } catch {
    toast.error("Network error — calc sheet not sent. Check your connection.", { id: toastId });
  }
}
