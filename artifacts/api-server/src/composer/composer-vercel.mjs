import { IncomingMessage } from "node:http";
import { createComposerNodeIngress } from "./composer-ingress.mjs";
import { createComposerHandler, readComposerConfiguration } from "./composer-runtime.mjs";
import { selectMultiAppProductionEnvironment } from "../../../../scripts/vercel/multi-app-production-env.mjs";

export const COMPOSER_VERCEL_TRANSPORT = "vercel-node-raw-v1";
export function readComposerVercelConfiguration(env) {
  try {
    if (env.VERCEL !== "1" || env.GP_QS_COMPOSER_VERCEL_TRANSPORT !== COMPOSER_VERCEL_TRANSPORT ||
        env.GP_QS_COMPOSER_PRODUCTION_SIGNIN !== "1") return null;
    const backend = readComposerConfiguration(env);
    const frontend = selectMultiAppProductionEnvironment(env).frontend;
    if (!backend || !frontend || frontend.VITE_GP_MULTI_APP_ORIGIN !== backend.origin ||
        frontend.VITE_GP_MULTI_APP_CLERK_ISSUER !== backend.issuer ||
        frontend.VITE_CLERK_PUBLISHABLE_KEY !== env.GP_COMPOSER_CLERK_PUBLISHABLE_KEY) return null;
    return backend;
  } catch { return null; }
}
/** Source outside function discovery. The transport marker attests an operator
 * prerequisite, not proof of hosted raw-stream/HTTPS custody. No import effects. */
export function createComposerVercelHandler({ environment = () => process.env, load } = {}) {
  const disabled = createComposerNodeIngress();
  let selected, ingress;
  return async (req, res) => {
    let env, config;
    try { env = { ...environment() }; config = readComposerVercelConfiguration(env); }
    catch { return disabled(req, res); }
    if (!config) return disabled(req, res);
    // Private in-memory binding, never emitted. Rotation requires a new instance.
    const identity = JSON.stringify(Object.keys(env).filter(k =>
      k.startsWith("GP_COMPOSER_") || k.startsWith("GP_QS_"))
      .sort().map(k => [k, env[k]]));
    if (selected && selected !== identity) return disabled(req, res);
    if (!ingress) {
      selected = identity;
      const snapshot = Object.freeze(env);
      ingress = createComposerNodeIngress({
        enabled: true, origin: config.origin,
        handler: createComposerHandler({ environment: () => snapshot, ...(load ? { load } : {}) }),
        verifyTransport: request => request instanceof IncomingMessage &&
          request.body === undefined && !request.readableEncoding &&
          request.headers["x-forwarded-proto"] === "https" &&
          request.headers["x-forwarded-host"] === new URL(config.origin).host &&
          request.rawHeaders.some((name, i) => i % 2 === 0 &&
            name.toLowerCase() === "x-forwarded-proto" && request.rawHeaders[i + 1] === "https") &&
          request.rawHeaders.some((name, i) => i % 2 === 0 &&
            name.toLowerCase() === "x-forwarded-host" && request.rawHeaders[i + 1] === new URL(config.origin).host),
      });
    }
    return ingress(req, res);
  };
}
export default createComposerVercelHandler();
