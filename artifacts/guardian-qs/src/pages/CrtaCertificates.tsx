import { useState } from "react";
import { Link } from "wouter";
import { HubGovernanceTelemetry } from "@/components/HubGovernanceTelemetry";
import { GpRelayTelemetry } from "@/components/GpRelayTelemetry";
import { LocalHubOperatorSession } from "@/components/LocalHubOperatorSession";
import { isOfflineMode } from "@/lib/authContext";

export function CertificateView() {
  const [receiptId, setReceiptId] = useState("");
  const id = receiptId.trim();
  const validId = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(id) && id.toLowerCase() !== "demo";
  return <main className="min-h-[100dvh] bg-[#06101c] p-4 text-slate-100 md:p-8">
    <div className="mx-auto max-w-5xl space-y-4">
      <Link href="/hub-governance" className="text-xs text-cyan-300">Back to Hub Governance / Live Telemetry</Link>
      <h1 className="text-2xl font-bold">CRTA Certificates &amp; Live Receipts</h1>
      <p className="rounded border border-amber-800 bg-amber-950/20 p-3 text-sm text-amber-100">
        {isOfflineMode ? "Source: the configured local Hub API and separately authenticated GP receiver reads."
          : "Source: the configured hosted API and separately authenticated GP receiver reads; this is not physical Mac/Pi evidence."}
        {" "}Recorded CRTA/Governor receipts, consistency reports and issued attestation certificates are different evidence.
        Opening this page issues no certificate and grants no execution authority.
      </p>
      <section aria-labelledby="certificate-lookup" className="space-y-3 rounded-xl border border-slate-700 p-4">
        <h2 id="certificate-lookup" className="font-semibold">Issued attestation certificate lookup</h2>
        <p className="text-xs text-slate-400">
          Enter an existing issued receipt ID to open the maintained certificate verifier.
          A governance receipt is not automatically an issued certificate. Missing or revoked certificates remain invalid.
          No demo certificate is selected.
        </p>
        <label htmlFor="issued-receipt-id" className="block text-sm">Issued receipt ID</label>
        <input id="issued-receipt-id" value={receiptId} maxLength={160}
          onChange={event => setReceiptId(event.target.value)} autoComplete="off"
          className="w-full rounded border border-slate-600 bg-slate-950 px-3 py-2" />
        {validId ? <Link href={`/attest/${encodeURIComponent(id)}`} className="inline-block rounded border border-cyan-800 px-3 py-2 text-sm text-cyan-300">
          Verify issued certificate
        </Link> : <p className="text-xs text-slate-400">Enter a valid, non-demo receipt ID to continue.</p>}
      </section>
      <GpRelayTelemetry />
      <HubGovernanceTelemetry />
    </div>
  </main>;
}

export default function CrtaCertificates() {
  return isOfflineMode
    ? <LocalHubOperatorSession><CertificateView /></LocalHubOperatorSession>
    : <CertificateView />;
}
