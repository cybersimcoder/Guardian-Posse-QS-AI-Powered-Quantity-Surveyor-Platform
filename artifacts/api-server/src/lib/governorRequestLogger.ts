import type { RequestHandler } from "express";

/** Standalone router hosts need an error logger too; never mask the original failure. */
export const ensureGovernorRequestLogger: RequestHandler = (req, _res, next) => {
  if (!req.log?.error) Object.assign(req, { log: {
    error(error: unknown, message: string) {
      const outer = error instanceof Error ? error : new Error("Unknown Governor failure");
      const root = outer.cause instanceof Error ? outer.cause : outer;
      const code = (root as Error & { code?: string }).code;
      // No SQL parameters, proposal payloads, headers or bearer values in logs.
      process.stderr.write(JSON.stringify({
        level: "error", event: "guardian-governor.failure", message,
        errorName: root.name, ...(typeof code === "string" ? { code } : {}),
      }) + "\n");
    },
  } });
  next();
};
