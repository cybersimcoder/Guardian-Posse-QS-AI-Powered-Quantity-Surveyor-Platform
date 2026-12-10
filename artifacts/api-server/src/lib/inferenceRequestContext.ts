import { AsyncLocalStorage } from "node:async_hooks";
import type { RequestHandler } from "express";
import type { Request } from "express";

// Request identity is resolved from its verified token at provider admission,
// never from a submitted actor/email. AsyncLocalStorage isolates concurrent calls.
export const inferenceRequests = new AsyncLocalStorage<Request>();
export const inferenceRequestContext: RequestHandler = (req, _res, next) =>
  inferenceRequests.run(req, next);
