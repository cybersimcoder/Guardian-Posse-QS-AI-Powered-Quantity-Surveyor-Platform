import { IncomingMessage } from "node:http";
import { createCustomerNodeIngress } from "./customer-ingress.mjs";
import { createCustomerHandler, readCustomerConfiguration } from "./customer-runtime.mjs";
import { selectCustomerProductionEnvironment } from "../../../../scripts/vercel/customer-production-env.mjs";

/** Operator qualification marker, NOT a proof inferred from request headers.
 * Only deploy this entry behind Vercel's Nodejs launcher with helpers disabled,
 * after qualifying raw-stream, canonical-host and HTTPS custody on that platform.
 */
export const VERCEL_TRANSPORT = "vercel-node-raw-v1";
export function readCustomerVercelConfiguration(env) {
  try {
    if (env.VERCEL !== "1" || env.VERCEL_ENV !== "production" ||
        env.GP_CUSTOMER_VERCEL_TRANSPORT !== VERCEL_TRANSPORT) return null;
    const backend = readCustomerConfiguration(env);
    const frontend = selectCustomerProductionEnvironment(env).frontend;
    if (!backend || !frontend || backend.origins.length !== 1 ||
        backend.origins[0] !== frontend.VITE_GP_CUSTOMER_ORIGIN ||
        backend.issuer !== env.GP_QS_PRODUCTION_CLERK_ISSUER ||
        env.GP_CUSTOMER_CLERK_PUBLISHABLE_KEY !== frontend.VITE_CLERK_PUBLISHABLE_KEY) return null;
    return { origin: backend.origins[0] };
  } catch { return null; }
}

/** No SDK, pool, environment reads or listener at import time. The platform
 * marker is an administrator attestation prerequisite, not self-qualification.
 * Header checks are consistency checks under that prerequisite, not TLS proof.
 */
export function createCustomerVercelHandler({
  environment = () => process.env, load,
} = {}) {
  const disabled = createCustomerNodeIngress();
  let selectedIdentity, ingress;
  return async (request, response) => {
    let env, config;
    try { env = { ...environment() }; config = readCustomerVercelConfiguration(env); }
    catch { return disabled(request, response); }
    if (!config) return disabled(request, response);
    // Snapshot all scoped frontend/backend selectors, including secrets, without
    // logging/serializing them to artifacts. Reject rotations before dispatch.
    const identity = JSON.stringify(Object.keys(env).filter(name =>
      name.startsWith("GP_CUSTOMER_") || name.startsWith("GP_QS_PRODUCTION_"))
      .sort().map(name => [name, env[name]]));
    if (selectedIdentity && selectedIdentity !== identity) return disabled(request, response);
    if (!ingress) {
      selectedIdentity = identity;
      const snapshot = Object.freeze(env);
      const customer = createCustomerHandler({
        environment: () => snapshot, ...(load ? { load } : {}),
      });
      ingress = createCustomerNodeIngress({
        enabled: true, origin: config.origin, handler: customer,
        verifyTransport: req => req instanceof IncomingMessage &&
          req.body === undefined && !req.readableEncoding &&
          req.headers["x-forwarded-proto"] === "https" &&
          req.headers["x-forwarded-host"] === new URL(config.origin).host &&
          req.rawHeaders.some((name, i) => i % 2 === 0 &&
            name.toLowerCase() === "x-forwarded-proto" && req.rawHeaders[i + 1] === "https") &&
          req.rawHeaders.some((name, i) => i % 2 === 0 &&
            name.toLowerCase() === "x-forwarded-host" && req.rawHeaders[i + 1] === new URL(config.origin).host),
      });
    }
    return ingress(request, response);
  };
}

// This source is outside automatic function discovery. Only the separately
// invoked, default-off packaging helper can turn it into a deployment artifact.
export default createCustomerVercelHandler();
