const RECEIPT_ID = "kojie-print-source-integrity";

function hex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function attachPrintSourceIntegrity(): Promise<void> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("This browser cannot create a report source-integrity hash.");
  }

  document.getElementById(RECEIPT_ID)?.remove();
  const capturedAt = new Date().toISOString();
  const source = (document.querySelector("main")?.innerText ?? document.body.innerText)
    .replace(/\s+/g, " ")
    .trim();
  const sourceHash = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source)));
  const manifest = JSON.stringify({
    schema: "kojie.print-source.v1",
    capturedAt,
    route: window.location.pathname,
    sourceSha256: sourceHash,
  });
  const manifestHash = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(manifest)));

  const receipt = document.createElement("div");
  receipt.id = RECEIPT_ID;
  receipt.className = "print-source-integrity";
  receipt.textContent =
    `Report source integrity · SHA-256 ${manifestHash} · Captured ${capturedAt} · ` +
    "Hash covers rendered report source before browser PDF conversion; it is not a digital signature.";
  document.body.appendChild(receipt);

  try {
    const key = "kojie_print_source_receipts";
    const existing = JSON.parse(localStorage.getItem(key) || "[]");
    const receipts = Array.isArray(existing) ? existing : [];
    localStorage.setItem(key, JSON.stringify([{ manifest, manifestHash }, ...receipts].slice(0, 20)));
  } catch {
    // The visible print receipt remains available when browser storage is blocked.
  }
}