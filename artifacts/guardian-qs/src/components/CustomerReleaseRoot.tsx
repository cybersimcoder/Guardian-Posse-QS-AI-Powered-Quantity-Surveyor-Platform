import CustomerReleaseApp from "../pages/CustomerWorkspace";
import { resolveCustomerReleaseConfig } from "../lib/customer-release-config";

export default function CustomerReleaseRoot({ input, origin }: {
  input: Record<string, unknown>; origin: string;
}) {
  const config = resolveCustomerReleaseConfig(input, origin);
  if (!config) return <main role="alert" className="customer-release">
    <h1>Customer site configuration is unavailable</h1>
    <p>No local sign-in fallback or application access has been granted.</p>
  </main>;
  return <div className="customer-release"><CustomerReleaseApp {...config} /></div>;
}
