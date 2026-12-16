import { QueryClientProvider as StandaloneProvider } from "@tanstack/react-query";
import { useLayoutEffect, useState, type ComponentProps } from "react";
import { useJacobHost, useJacobModuleIdentity } from "@workspace/jacob-shell/context";
import { admitJacobQueryClient } from "./jacob-query-cache";
export * from "@tanstack/react-query";

/** Never let a remounted legacy client paint data cached for another actor. */
export function QueryClientProvider(props: ComponentProps<typeof StandaloneProvider>) {
  const hosted = useJacobHost();
  const identityKey = useJacobModuleIdentity();
  const [admission, setAdmission] = useState<{ client: typeof props.client; identity: string } | null>(null);
  useLayoutEffect(() => {
    if (!hosted || !identityKey) { setAdmission(null); return; }
    admitJacobQueryClient(props.client, identityKey);
    setAdmission({ client: props.client, identity: identityKey });
  }, [hosted, identityKey, props.client]);
  if (hosted && (!identityKey || admission?.client !== props.client || admission.identity !== identityKey)) {
    return <p role="status" className="p-6">Preparing your workspace session…</p>;
  }
  return <StandaloneProvider {...props} />;
}
