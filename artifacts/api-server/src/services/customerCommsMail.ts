import { ReplitConnectors } from "@replit/connectors-sdk";
import { fail, type Message } from "./customerCommsPolicy.js";

export interface CommsMail {
  profile(): Promise<string>;
  send(email: string, message: Message, signal: AbortSignal): Promise<string>;
  readback(email: string, id: string): Promise<{ id: string; labels: string[] }>;
}
/** This is intentionally NOT a shared customer mailbox. Every operation verifies
 * the provider account matches the requesting user's independently verified email.
 * More than one connection is refused: this SDK cannot pin proxy calls to an id. */
export const customerCommsMail: CommsMail = {
  async profile() {
    const sdk = new ReplitConnectors();
    const connections = await sdk.listConnections({ connector_names: "google-mail" });
    if (connections.length !== 1) fail(503, "exactly_one_owner_mail_connection_required");
    const response = await sdk.proxy("google-mail", "/gmail/v1/users/me/profile");
    if (!response.ok) fail(503, "mail_profile_permission_or_reconnection_required");
    const data = await response.json() as { emailAddress?: string };
    if (!data.emailAddress) fail(503, "mail_identity_unavailable");
    return data.emailAddress.toLowerCase();
  },
  async send(email, m, signal) {
    signal.throwIfAborted();
    if (await this.profile() !== email) fail(403, "connected_mailbox_is_not_your_account");
    signal.throwIfAborted();
    const raw = Buffer.from([
      `From: ${email}`, `To: ${m.recipient}`,
      `Subject: =?UTF-8?B?${Buffer.from(m.subject).toString("base64")}?=`,
      `Message-ID: <${m.id}@communications.guardianposse.com>`,
      "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64", "", Buffer.from(m.body).toString("base64"),
    ].join("\r\n")).toString("base64url");
    signal.throwIfAborted();
    // Unlike proxy(), createProxyFetch preserves AbortSignal through async
    // credential lookup and its authentication retry, up to the actual fetch.
    const response = await new ReplitConnectors().createProxyFetch("google-mail")("/gmail/v1/users/me/messages/send", {
      method: "POST", body: JSON.stringify({ raw }), headers: { "content-type": "application/json" }, signal,
    });
    if (!response.ok) fail(503, "mail_dispatch_outcome_requires_operator_review");
    const data = await response.json() as { id?: string };
    if (!data.id || !/^[a-zA-Z0-9_-]+$/.test(data.id)) fail(503, "mail_dispatch_receipt_unavailable");
    return data.id;
  },
  async readback(email, id) {
    if (await this.profile() !== email) fail(403, "connected_mailbox_is_not_your_account");
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) fail(400, "invalid_provider_reference");
    // Only a previously accepted message in this project, never arbitrary inbox ingestion.
    const response = await new ReplitConnectors().proxy("google-mail", `/gmail/v1/users/me/messages/${id}?format=minimal`);
    if (!response.ok) fail(503, "mail_readback_permission_or_reconnection_required");
    const data = await response.json() as { id?: string; labelIds?: string[] };
    if (data.id !== id) fail(503, "mail_readback_reference_mismatch");
    return { id, labels: data.labelIds ?? [] };
  },
};
