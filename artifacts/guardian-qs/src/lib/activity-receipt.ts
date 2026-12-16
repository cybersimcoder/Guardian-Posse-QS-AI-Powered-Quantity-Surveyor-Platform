import { apiHeaders, getApiBase } from "./api";

export type ActivityReceiptCheck = {
  bindingValid: boolean;
  governance: "AUTHENTICATED" | "UNVERIFIED" | "UNAVAILABLE";
};

/** Reads the existing owner-scoped verifier; never triggers a model or command. */
export async function checkActivityReceipt(id: string, signal: AbortSignal): Promise<ActivityReceiptCheck> {
  const match = /^inference:([1-9]\d{0,14})$/.exec(id);
  if (!match) throw new Error("Select an inference receipt");
  const response = await fetch(`${getApiBase()}/api/spiderclaw/agent/inference-audit?verifyId=${match[1]}`,
    { method: "GET", headers: apiHeaders(), signal, cache: "no-store", credentials: "omit", redirect: "error" });
  if (!response.ok) throw new Error("Receipt check needs another attempt");
  const data = await response.json();
  if (String(data.id) !== match[1] || typeof data.bindingValid !== "boolean" ||
    !["AUTHENTICATED", "UNVERIFIED", "UNAVAILABLE"].includes(data.governance) ||
    data.governance === "AUTHENTICATED" && !data.bindingValid) throw new Error("Receipt response needs review");
  return { bindingValid: data.bindingValid, governance: data.governance };
}
