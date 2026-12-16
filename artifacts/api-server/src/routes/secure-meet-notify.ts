import { Router } from "express";

/**
 * Retain both the intended path and the historical double-/api path, but never
 * deliver unsigned, ownerless mail or manufacture invite/recording receipts.
 * Tenant-authorized communications use their separate approved workspace routes.
 */
const router = Router();
router.post(["/secure-meet/notify", "/api/secure-meet/notify"], (_req, res) => {
  res.status(410).json({
    code: "MEETING_NOTIFICATIONS_UNAVAILABLE",
    error: "Meeting email, recording notices and delivery receipts are not qualified. Use authorized project communications or share a link manually.",
    communicationsPath: "/sovereign-wl-composer/communications",
    emailsSent: 0,
  });
});
export default router;
