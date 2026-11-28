import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export type NotificationTransport = {
  send(input: { to: string; idempotencyKey: string }): Promise<{ id: string }>;
};
const bindingSchema = z.object({
  deploymentId: z.uuid(), host: z.string(), approved: z.literal(true),
  from: z.email(), recipients: z.array(z.email()).min(1).max(100),
  egressOrigin: z.literal("https://api.resend.com"),
}).strict();

/**
 * Dedicated runtime credentials and operator-reviewed binding only. Never import
 * emailService (shared sender/credentials) or fall back to Gmail. Initial pilot
 * mail is limited to exact approved synthetic-test recipients.
 */
export function documentNotifications(deploymentId: string, host: string): NotificationTransport | undefined {
  const file = process.env.WL_DOCUMENTS_NOTIFICATION_BINDING_FILE;
  if (!file) return undefined;
  if (!path.isAbsolute(file)) throw new Error("Document notification binding must be absolute");
  const readBinding = () => {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > 16384 || stat.mode & 0o027) throw new Error("Document notification binding unavailable");
    return bindingSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  };
  const initial = readBinding();
  if (initial.deploymentId !== deploymentId || initial.host !== host)
    throw new Error("Document notification binding mismatch");
  const key = process.env.WL_DOCUMENTS_RESEND_API_KEY;
  if (!key) throw new Error("Dedicated document mail credential unavailable");
  return {
    async send({ to, idempotencyKey }) {
      if (JSON.stringify(readBinding()) !== JSON.stringify(initial) || !initial.recipients.includes(to))
        throw new Error("document_mail_not_authorized");
      // The shared Resend SDK pattern was evaluated; its installed request options
      // have no timeout signal. Use a fixed, redirect-rejecting bounded REST call.
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({
          from: initial.from, to: [to], subject: "Guardian Posse document room notice",
          text: `A protected document room notice is available. Sign in to check your current access.\n\nhttps://${host}/documents.html\n\nThis notice grants no access. No document content is included.`,
        }),
      });
      if (!response.ok) { await response.body?.cancel(); throw new Error("document_mail_provider_failed"); }
      const result = z.object({ id: z.string().min(1).max(200) }).parse(await response.json());
      return { id: result.id };
    },
  };
}
