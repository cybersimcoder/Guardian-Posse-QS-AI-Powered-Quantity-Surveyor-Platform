import { readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import express from "express";
import { clerkClient, clerkMiddleware } from "@clerk/express";
import { getCloudSession } from "../lib/cloudSession.js";
import { Pool } from "pg";
import { authoritySchema } from "./authority.js";
import { createPilotApp } from "./http.js";
import { postgresPilotStore } from "./store.js";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Pilot requires ${name}`);
  return value;
}
const authorityFile = required("WL_PILOT_AUTHORITY_FILE");
const publicDir = path.resolve(required("WL_PILOT_PUBLIC_DIR"));
const port = Number(required("PORT"));
const databaseUrl = required("WL_PILOT_DATABASE_URL");
if (!path.isAbsolute(authorityFile) || !Number.isInteger(port) || port < 1 || port > 65535 ||
    !existsSync(path.join(publicDir, "workspace.html")) ||
    !existsSync(path.join(publicDir, "white-label-pilot.build")) || existsSync(path.join(publicDir, "index.html"))) {
  throw new Error("Invalid pilot listener, authority path or dedicated Composer build");
}
const readFileAuthority = () => {
  const file = statSync(authorityFile);
  if (!file.isFile() || file.size > 65536 || file.mode & 0o027) throw new Error("Pilot authority file is unavailable");
  return authoritySchema.parse(JSON.parse(readFileSync(authorityFile, "utf8")));
};
const initial = readFileAuthority();
const closedInstall = process.env.WL_PILOT_CLOSED_INSTALL === "1";
const shadow = process.env.WL_PILOT_AUTH_SHADOW === "1";
const limited = closedInstall || shadow;
if (limited && (!initial.suspended || initial.hub || initial.support)) {
  throw new Error("Closed pilot installation cannot start with active authority");
}
const readAuthority = () => {
  const current = readFileAuthority();
  if (current.deploymentId !== initial.deploymentId || current.workspace !== initial.workspace) {
    throw new Error("Pilot database binding cannot change while serving");
  }
  if (limited && (!current.suspended || current.hub || current.support)) {
    throw new Error("Closed pilot installation requires suspended authority");
  }
  return current;
};
const pool = new Pool({ connectionString: databaseUrl, max: 4, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
const frontend = express.Router();
const workspaceFile = path.join(publicDir, "workspace.html");
let configuredShell: string | undefined;
if (!closedInstall) {
  const key = required("CLERK_PUBLISHABLE_KEY");
  const secret = required("CLERK_SECRET_KEY");
  const mode = /^pk_(test|live)_[A-Za-z0-9+/_-]{8,300}={0,2}$/.exec(key)?.[1];
  if (!mode || !secret.startsWith(`sk_${mode}_`) || (shadow && mode !== "test")) {
    throw new Error("Invalid Clerk staging configuration");
  }
  const marker = '<meta name="gp-pilot-clerk-publishable-key" content="">';
  const html = readFileSync(workspaceFile, "utf8");
  if (html.split(marker).length !== 2) throw new Error("Invalid dedicated Composer auth shell");
  configuredShell = html.replace(marker, () => `<meta name="gp-pilot-clerk-publishable-key" content="${key}">`);
}
frontend.get("/", (_req, res) => {
  if (configuredShell !== undefined) res.type("html").send(configuredShell);
  else res.sendFile(workspaceFile);
});
frontend.use("/assets", express.static(path.join(publicDir, "assets"), { index: false, redirect: false, dotfiles: "deny" }));
const app = createPilotApp({
  host: initial.host,
  readAuthority,
  authenticate: closedInstall
    ? (_req, res) => { res.status(403).json({ error: "pilot_installation_closed" }); }
    : clerkMiddleware({ authorizedParties: [`https://${initial.host}`] }),
  resolveIdentity: async req => {
    const auth = getCloudSession(req);
    if (!auth.userId || !auth.sessionId || auth.sessionClaims?.azp !== `https://${initial.host}`) return null;
    const user = await clerkClient.users.getUser(auth.userId);
    const email = user.emailAddresses.find(value => value.id === user.primaryEmailAddressId);
    if (email?.verification?.status !== "verified") return null;
    return { subject: auth.userId, email: email.emailAddress.toLowerCase() };
  },
  store: postgresPilotStore(pool),
  frontend,
});
// The independently configured TLS ingress is the only intended network path.
app.listen(port, "127.0.0.1");
