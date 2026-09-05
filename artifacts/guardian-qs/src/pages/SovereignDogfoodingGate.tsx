import { useState } from "react";
import { useLocation } from "wouter";
import { AlertTriangle, CheckCircle2, Download, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { downloadDogfoodEvidence, useDogfoodRelease, useDogfoodReleases } from "@/hooks/use-sovereign-dogfooding";

const roles = ["BUILDER", "INSTALLER", "ADVERSARIAL", "EVIDENCE", "PRODUCT_BOUNDARY", "PLATFORM"];
const cut = (s?: string) => s ? `${s.slice(0, 12)}…${s.slice(-8)}` : "—";
export default function SovereignDogfoodingGate() {
  const [location, navigate] = useLocation(), id = new URLSearchParams(location.split("?")[1]).get("release") ?? undefined;
  const releases = useDogfoodReleases(), detail = useDogfoodRelease(id);
  if (id && detail.data) {
    const gate = detail.data, reviewByRole = new Map((gate.reviews ?? []).map((r: any) => [r.role, r]));
    return <main className="container mx-auto max-w-6xl p-6 space-y-5">
      <Button variant="ghost" onClick={() => navigate("/sovereign-dogfooding")}>← All releases</Button>
      <Card><CardHeader><CardTitle className="flex justify-between">Dogfooding release: {gate.release.package_id}<Badge variant={gate.status === "READY" ? "default" : "destructive"}>{gate.status}</Badge></CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm">Lifecycle: <b>{gate.release.state}</b> · signed internal installation required</p>
        <div className="grid md:grid-cols-2 gap-2 text-sm"><span>Artifact SHA-256: {cut(gate.release.artifact_digest)}</span><span>Manifest SHA-256: {cut(gate.release.manifest_digest)}</span><span>Training pack: {gate.training ? `${gate.training.pack_id} v${gate.training.pack_version}` : "not bound"}</span><span>Training SHA-256: {cut(gate.training?.content_digest)}</span></div>
        {gate.reasons?.length > 0 && <div className="rounded border border-destructive p-3 text-sm"><b>Blocking reasons</b><ul>{gate.reasons.map((x: string) => <li key={x}>• {x}</li>)}</ul></div>}
        <div className="grid md:grid-cols-3 gap-3">{roles.map(role => { const r = reviewByRole.get(role) as any; return <div className="border rounded p-3 text-sm" key={role}><b>{role}</b><br/>{r?.approved ? <span className="text-green-600">Verified: {r.actor}</span> : <span className="text-muted-foreground">Awaiting independent signed review</span>}</div>; })}</div>
        {gate.status === "READY" && <Button onClick={() => downloadDogfoodEvidence(id)}><Download className="mr-2 h-4 w-4"/>Download signed customer-ready evidence</Button>}
      </CardContent></Card></main>;
  }
  return <main className="container mx-auto max-w-6xl p-6 space-y-5"><div><h1 className="text-2xl font-bold flex gap-2"><ShieldCheck/>Sovereign Dogfooding Gate</h1><p className="text-muted-foreground">Customer-ready releases are fail-closed until independent evidence and exact training bindings pass.</p></div>
    {releases.isError && <p className="text-destructive">Unable to load authenticated release ledger: {String(releases.error)}</p>}
    <div className="grid gap-3">{releases.data?.map(r => <Card key={r.release_id} className="cursor-pointer" onClick={() => navigate(`/sovereign-dogfooding?release=${r.release_id}`)}><CardContent className="p-4 flex justify-between"><div><b>{r.package_id}</b><p className="text-sm text-muted-foreground">{r.state} · artifact {cut(r.artifact_digest)}</p>{r.drift_reason && <p className="text-sm text-destructive"><AlertTriangle className="inline h-3"/> {r.drift_reason}</p>}</div><Badge variant={r.status === "READY" ? "default" : "destructive"}>{r.status === "READY" ? <CheckCircle2 className="h-3"/> : null}{r.status}</Badge></CardContent></Card>)}</div>
  </main>;
}