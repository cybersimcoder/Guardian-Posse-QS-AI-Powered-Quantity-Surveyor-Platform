import pino, { type DestinationStream, type LoggerOptions } from "pino";

const SECRET_KEYS = [
  "password",
  "currentPassword",
  "newPassword",
  "passwordHash",
  "token",
  "accessToken",
  "refreshToken",
  "idToken",
  "sessionToken",
  "inviteToken",
  "apiKey",
  "api_key",
  "secret",
  "clientSecret",
  "privateKey",
  "passphrase",
  "otp",
  "authorization",
  "cookie",
] as const;

export const LOGGER_REDACT_PATHS: string[] = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-api-key']",
  "req.headers['x-admin-key']",
  "res.headers['set-cookie']",
  ...SECRET_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]),
];

export function createLogger(destination?: DestinationStream, overrides?: LoggerOptions) {
  const options: LoggerOptions = {
    level: process.env.LOG_LEVEL ?? "info",
    redact: {
      paths: LOGGER_REDACT_PATHS,
      censor: "[Redacted]",
    },
    ...overrides,
  };
  return destination ? pino(options, destination) : pino(options);
}

export const logger = createLogger();
