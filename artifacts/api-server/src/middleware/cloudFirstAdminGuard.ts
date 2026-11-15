import type { Request, Response, NextFunction } from "express";

// Replaced by esbuild, never read from request input or process.env.
// Undefined in source/dev and false in ordinary Hub builds; true for the
// dedicated cloud candidate build. A closed build has no enrollment bypass.
declare const __GP_CLOUD_FIRST_ADMIN_DENIED__: boolean;

export function cloudFirstAdminDenied(): boolean {
  return typeof __GP_CLOUD_FIRST_ADMIN_DENIED__ !== "undefined" &&
    __GP_CLOUD_FIRST_ADMIN_DENIED__ === true;
}

export function guardCloudFirstAdmin(_req: Request, res: Response, next: NextFunction): void {
  if (!cloudFirstAdminDenied()) {
    next();
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.status(403).json({
    error: "cloud_first_admin_enrollment_closed",
    message: "Cloud first-admin enrollment is closed. An independently approved installation procedure is required.",
  });
}
