import type { Request, Response, NextFunction } from "express";
import { db } from "@workspace/db";
import { auditLogsTable } from "@workspace/db";

export const ADMIN_EMAILS = [
  "racollins@gmail.com",
  "kojie@kojie.works",
  "cpweaeo@gmail.com",
];

export function getUserEmail(req: Request): string | null {
  const h = req.headers["x-user-email"];
  if (!h) return null;
  return (Array.isArray(h) ? h[0] : h).trim().toLowerCase();
}

export function isAdmin(email: string | null): boolean {
  return !!email && ADMIN_EMAILS.includes(email);
}

export function auditMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const ip =
    ((req.headers["x-forwarded-for"] as string) ?? "")
      .split(",")[0]
      .trim() || req.socket?.remoteAddress || null;
  const userEmail = getUserEmail(req);

  res.on("finish", () => {
    const latencyMs = Date.now() - start;
    const path = req.path;

    if (path === "/health" || path === "/api/health") return;

    db.insert(auditLogsTable)
      .values({
        eventType: "api_request",
        userEmail,
        ipAddress: ip,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        method: req.method,
        path,
        statusCode: res.statusCode,
        latencyMs,
        metadata: null,
      })
      .catch(() => {});

    if (res.statusCode >= 400) {
      const level = res.statusCode >= 500 ? "SERVER_ERROR" : "CLIENT_ERROR";
      console.warn(
        JSON.stringify({
          ts: new Date().toISOString(),
          type: level,
          method: req.method,
          path,
          status: res.statusCode,
          user: userEmail ?? "anon",
          ip,
          latencyMs,
        })
      );
    }
  });

  next();
}
