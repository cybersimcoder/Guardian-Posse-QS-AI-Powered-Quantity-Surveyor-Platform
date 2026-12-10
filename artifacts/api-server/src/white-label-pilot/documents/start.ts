import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import express from "express";
import { clerkClient, clerkMiddleware } from "@clerk/express";
import { getCloudSession } from "../../lib/cloudSession.js";
import { Pool } from "pg";
import { createDocumentApp } from "./http.js";
import { documentService } from "./service.js";
import { postgresDocumentStore } from "./store.js";
import { googleDocumentObjects, clamScanner } from "./storage.js";
import { documentAuthority, required } from "./config.js";
import { documentNotifications } from "./notifications.js";

const readAuthority = documentAuthority(), initial = readAuthority();
const publicDir = path.resolve(required("WL_DOCUMENTS_PUBLIC_DIR"));
const port = Number(required("PORT"));
const bucketName = required("WL_DOCUMENTS_BUCKET");
const projectId = required("WL_DOCUMENTS_GOOGLE_PROJECT");
if (!Number.isInteger(port) || port < 1 || port > 65535 ||
  !existsSync(path.join(publicDir, "white-label-documents.build")) ||
  existsSync(path.join(publicDir, "index.html")) || existsSync(path.join(publicDir, "workspace.html"))) {
  throw new Error("Invalid document-only build or port");
}
const key = required("CLERK_PUBLISHABLE_KEY"), secret = required("CLERK_SECRET_KEY");
if (process.env.GP_AUTH_MODE?.trim() === "local") throw new Error("Document deployment requires hosted Clerk identity");
const mode = /^pk_(test|live)_[A-Za-z0-9+/_-]{8,300}={0,2}$/.exec(key)?.[1];
if (!mode || !secret.startsWith(`sk_${mode}_`)) throw new Error("Document Clerk configuration invalid");
const shell = readFileSync(path.join(publicDir, "documents.html"), "utf8");
const marker = '<meta name="gp-documents-clerk-publishable-key" content="">';
if (shell.split(marker).length !== 2) throw new Error("Document authentication shell invalid");
const html = shell.replace(marker, () => `<meta name="gp-documents-clerk-publishable-key" content="${key}">`);
const frontend = express.Router();
frontend.get(["/", "/documents.html"], (_req, res) => { res.type("html").send(html); });
frontend.use("/assets", express.static(path.join(publicDir, "assets"), { index: false, redirect: false, dotfiles: "deny" }));
const pool = new Pool({ connectionString: required("WL_DOCUMENTS_DATABASE_URL"), max: 4,
  connectionTimeoutMillis: 3000, statement_timeout: 15000 });
const writerGuard = await pool.query(`SELECT EXISTS (
  SELECT 1 FROM pg_constraint WHERE conrelid='wl_document_workspace'::regclass
    AND conname='wl_document_exchange_writer' AND contype='c'
) AS protected`);
if (writerGuard.rows[0]?.protected !== true)
  throw new Error("Document exchange requires the separately admitted metadata writer guard");
const store = postgresDocumentStore(pool, initial.deploymentId, initial.workspace);
const objects = googleDocumentObjects(bucketName, projectId);
await objects.verifyBoundary(required("WL_DOCUMENTS_GOOGLE_PROJECT_NUMBER"), required("WL_DOCUMENTS_LOCATION"));
const app = createDocumentApp({
  host: initial.host,
  authenticate: clerkMiddleware({ authorizedParties: [`https://${initial.host}`] }),
  resolveIdentity: async req => {
    const auth = getCloudSession(req);
    if (!auth.userId || !auth.sessionId || auth.sessionClaims?.azp !== `https://${initial.host}`) return null;
    const user = await clerkClient.users.getUser(auth.userId);
    const email = user.emailAddresses.find(e => e.id === user.primaryEmailAddressId);
    return email?.verification?.status === "verified"
      ? { subject: auth.userId, email: email.emailAddress.toLowerCase() } : null;
  },
  service: documentService({
    store, objects, scan: clamScanner,
    deploymentId: initial.deploymentId,
    expectedOwner: initial.owner,
    notifications: documentNotifications(initial.deploymentId, initial.host),
    assertAuthority: () => {
      const current = readAuthority();
      if (current.suspended || JSON.stringify(current) !== JSON.stringify(initial))
        throw new Error("Document deployment authority suspended or changed; restart after review");
    },
  }),
  frontend,
});
// Separate TLS ingress must preserve Host. Do not expose the loopback port.
const server = app.listen(port, "127.0.0.1");
async function stop() { server.close(async () => { await pool.end(); process.exit(0); }); }
process.once("SIGTERM", stop); process.once("SIGINT", stop);
