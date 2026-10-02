import rateLimit from "express-rate-limit";

/** Exact route matching: never exempt the whole auth namespace. */
export function isInteractiveAuthPath(path: string): boolean {
  return /^\/(?:api|api-server\/api)\/auth\/(?:send-otp|verify-otp|clerk-exchange)\/?$/.test(path);
}

/** Separate sign-in from telemetry/polling without removing abuse protection. */
export function createInteractiveAuthLimiter(max = 60) {
  return rateLimit({
    windowMs: 60_000,
    max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "too_many_requests", retryAfterMs: 60_000 },
    skip: req => !isInteractiveAuthPath(req.path),
  });
}