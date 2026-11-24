import { type Router, type Request, type Response } from "express";
import multer from "multer";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { pool } from "@workspace/db";
import { configurationDigest, productAuthorized, readDeploymentWorkspace } from "../services/customerDeployment.js";
import { isOfflineIdentityMode } from "../lib/offlineIdentityMode.js";
import { requirePlatformAuth } from "../middleware/security.js";
import { capabilities, cancel, download, drop, find, JobError, list, readyJobs, startCompressionWorker, submit, view, type Scope } from "../services/compression/jobs.js";
import { MAX_INPUT, modes } from "../services/compression/policy.js";
import type { Identity, Member } from "./white-label-customers.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { files: 1, fields: 4, parts: 6, fieldSize: 128, fileSize: MAX_INPUT } }).single("file");
const mutations = rateLimit({ windowMs: 60_000, limit: 24, standardHeaders: true, legacyHeaders: false });
const settings = z.object({ mode: z.enum(modes), requestId: z.string().uuid(), crf: z.string().regex(/^(18|19|2[0-9]|3[0-4])$/).optional(),
  custodyConfirmed: z.literal("true") }).strict().refine(value => (value.mode === "video-lossy") === (value.crf !== undefined));
const jobId = z.string().uuid();
let transfers = 0;
function exclusiveTransfer(): () => void {
  if (transfers >= 4) throw new JobError(429, "Too many file transfers. Try again shortly.");
  transfers++;
  return () => { transfers--; };
}
const filename = (name: string) => name.normalize("NFC").replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 120) || "input";

type GetMember = (req: Request, res: Response, slug: string) => Promise<{ identity: Identity; member: Member } | null>;
export function registerCompressionRoutes(router: Router, getMember: GetMember) {
  const cloud = async (req: Request, res: Response): Promise<Scope | null> => {
    if (isOfflineIdentityMode()) throw new JobError(404, "Use the installed Nucleus console in local identity mode.");
    const workspace = String(req.params.slug);
    const access = await getMember(req, res, workspace);
    if (!access) return null;
    const approved = await readDeploymentWorkspace(workspace);
    if (!["member", "superuser"].includes(access.member.role) || !approved || !productAuthorized(approved, "nucleus")) {
      throw new JobError(403, "An active workspace operator, Nucleus license and current launch approval are required.");
    }
    return { workspace, owner: access.identity.clerkUserId, member: access.member.id, config: configurationDigest(approved), custody: "cloud" };
  };
  const native = async (req: Request, res: Response): Promise<Scope | null> => {
    const local = (value?: string) => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(value ?? "");
    if (!isOfflineIdentityMode() || !local(req.socket.remoteAddress) || !local(req.ip) || req.headers.cookie) {
      throw new JobError(404, "The installed console requires local identity and a direct loopback session.");
    }
    let accepted = false;
    requirePlatformAuth(req, res, () => { accepted = true; });
    if (!accepted) return null;
    const identity = req as Request & { platformUserId?: string; localOperator?: boolean };
    if (!identity.platformUserId || identity.localOperator || !(await pool.query(
      "SELECT 1 FROM platform_users WHERE id::text=$1 AND active=true AND role IN ('operator','admin','superAdmin')", [identity.platformUserId],
    )).rowCount) throw new JobError(403, "Sign in as an active local Hub operator using a named account.");
    return { workspace: "installed-nucleus", owner: identity.platformUserId, member: null, config: null, custody: "native" };
  };
  for (const [base, authorize] of [ ["/white-label-customers/:slug/compression", cloud], ["/nucleus/local-compression", native] ] as const) {
    const action = (handler: (req: Request, res: Response, scope: Scope) => Promise<void>) => async (req: Request, res: Response) => {
      res.set("Cache-Control", "private, no-store");
      try {
        const scope = await authorize(req, res);
        if (!scope) return;
        await readyJobs();
        startCompressionWorker();
        await handler(req, res, scope);
      } catch (error) {
        if (error instanceof JobError) { res.status(error.status).json({ error: error.message }); return; }
        req.log?.warn("Compression request could not be completed");
        if (!res.headersSent) res.status(503).json({ error: "Compression service unavailable. Retry shortly." });
      }
    };
    const getId = (req: Request) => {
      const id = jobId.safeParse(req.params.id);
      if (!id.success) throw new JobError(404, "Compression job not found.");
      return id.data;
    };
    router.get(base, action(async (_req, res, scope) => {
      const [target, jobs] = await Promise.all([capabilities(scope.custody), list(scope)]);
      res.json({ ...target, jobs });
    }));
    router.post(base, mutations, action(async (req, res, scope) => {
      const release = exclusiveTransfer();
      try {
        if (!req.is("multipart/form-data")) throw new JobError(415, "Use a multipart file upload.");
        await new Promise<void>((resolve, reject) => {
          const finish = (error?: unknown) => {
            clearTimeout(deadline);
            req.off("aborted", disconnected);
            if (error) reject(error); else resolve();
          };
          const disconnected = () => finish(new Error("Upload disconnected"));
          const deadline = setTimeout(() => { finish(new Error("Upload timed out")); req.destroy(); }, 30_000);
          req.once("aborted", disconnected);
          upload(req, res, finish);
        }).catch(() => { throw new JobError(400, "Submit one non-empty file no larger than 8 MiB with valid settings."); });
        const input = settings.safeParse(req.body);
        if (!input.success || !req.file?.size) throw new JobError(400, "Provide a file, supported mode, quality setting and custody consent.");
        // Validate authority again after a potentially slow upload.
        const current = await authorize(req, res);
        if (!current) return;
        if (current.owner !== scope.owner || current.config !== scope.config || current.member !== scope.member)
          throw new JobError(409, "Authorization changed during upload. Open the workspace again.");
        const { mode, crf, requestId } = input.data;
        res.status(202).json(view(await submit(scope, requestId, mode, crf === undefined ? null : Number(crf), filename(req.file.originalname), req.file.buffer)));
      } finally { release(); }
    }));
    router.get(`${base}/:id`, action(async (req, res, scope) => { res.json(view(await find(scope, getId(req)))); }));
    router.post(`${base}/:id/cancel`, mutations, action(async (req, res, scope) => { res.json(view(await cancel(scope, getId(req)))); }));
    router.delete(`${base}/:id`, mutations, action(async (req, res, scope) => { res.json(view(await drop(scope, getId(req)))); }));
    router.get(`${base}/:id/download/:kind`, action(async (req, res, scope) => {
      const kind = z.enum(["output", "restored", "receipt", "decoder"]).safeParse(req.params.kind);
      if (!kind.success) throw new JobError(404, "Unknown download.");
      const release = exclusiveTransfer();
      let streaming = false;
      try {
        const id = getId(req);
        const artifact = await download(scope, id, kind.data);
        const current = await authorize(req, res);
        if (!current || current.owner !== scope.owner || current.config !== scope.config || current.member !== scope.member) {
          if (!res.headersSent) res.status(403).json({ error: "Authorization changed during download." });
          return;
        }
        if (kind.data === "output" || kind.data === "restored") {
          const retained = await find(scope, id);
          if (retained.state !== "succeeded" || retained.expires.getTime() <= Date.now()) {
            throw new JobError(410, "File is no longer available.");
          }
        }
        res.attachment(artifact.filename).type(kind.data === "receipt" ? "application/json" : "application/octet-stream");
        res.set("X-Content-Type-Options", "nosniff");
        res.once("close", release);
        streaming = true;
        res.send(artifact.bytes);
      } finally { if (!streaming) release(); }
    }));
  }
}
