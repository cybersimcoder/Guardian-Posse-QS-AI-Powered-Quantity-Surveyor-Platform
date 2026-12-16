import { createReadApiNodeAdapter } from "./node-adapter.mjs";
import { readReadApiConfiguration } from "./runtime.mjs";

// Build Output API entry only; not discovered by the repository's static build.
// Proxy trust is an explicit deployment choice, never selected by client input.
// Live Vercel header/Host behavior still requires hosted acceptance.
export default createReadApiNodeAdapter({
  configuration: () => process.env.GP_QS_READ_API_VERCEL_TRANSPORT === "vercel-node-raw-v1"
    ? readReadApiConfiguration(process.env) : null,
  trustVercelProxy: true,
});
