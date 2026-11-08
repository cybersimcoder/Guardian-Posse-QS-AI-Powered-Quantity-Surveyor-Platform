import type { OfficeGovernanceDemoRun } from "@workspace/api-client-react";
import { getApiBase } from "@/lib/api";

/** Native HTTP attachment in a new browsing context, not a detached blob link. */
export function downloadOfficeEvidence(bundle: OfficeGovernanceDemoRun, receiptIndex?: number) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = `${getApiBase().replace(/\/$/, "")}/api/public/office-governance-demo/download`;
  form.target = "_blank";
  form.rel = "noopener noreferrer";
  form.style.display = "none";
  const fields: Record<string, string> = { bundleJson: JSON.stringify(bundle) };
  if (receiptIndex !== undefined) fields.receiptIndex = String(receiptIndex);
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden"; input.name = name; input.value = value; form.appendChild(input);
  }
  document.body.appendChild(form);
  try { form.submit(); } finally { setTimeout(() => form.remove(), 10000); }
}
