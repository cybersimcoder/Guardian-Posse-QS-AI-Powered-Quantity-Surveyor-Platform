import type { ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ReceiverQualificationPanel from "./ReceiverQualificationPanel";

const sections = ["collection", "governance", "custody", "connections"] as const;
export default function EvidenceCollectionWorkspace({ intake, documents, custody, registry }: {
  intake: ReactNode; documents: ReactNode; custody: ReactNode; registry: ReactNode;
}) {
  const search = useSearch();
  const [, navigate] = useLocation();
  const requested = new URLSearchParams(search).get("tab") ?? "collection";
  const section = sections.includes(requested as typeof sections[number]) ? requested : "collection";
  const change = (tab: string) => navigate(`/evidence-collection-center?tab=${tab}`);
  return <main className="min-h-screen bg-[#07111f] text-slate-100 pt-24 pb-16">
    <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-8">
      <header className="max-w-3xl space-y-4 border-b border-white/10 pb-8">
        <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-cyan-300">Guardian Posse · Evidence Collection</p>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Governance &amp; cybersecurity evidence.</h1>
        <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
          Collect from identified sources. Keep custody explicit. Review independently.
          Enforce the approved bounds before an action proceeds.
        </p>
        <p className="text-xs text-slate-500">Collected is not verified. Verified is not accepted. Accepted evidence is not execution authority.</p>
      </header>
      <Tabs value={section} onValueChange={change}>
        <TabsList className="bg-transparent border-b border-white/10 rounded-none h-auto w-full justify-start flex-wrap gap-2 p-0 pb-3">
          <TabsTrigger value="collection">Collect evidence</TabsTrigger>
          <TabsTrigger value="governance">Governance &amp; review</TabsTrigger>
          <TabsTrigger value="custody">Restricted custody</TabsTrigger>
          <TabsTrigger value="connections">Protected connections</TabsTrigger>
        </TabsList>
        <TabsContent value="collection" className="pt-6 space-y-7">
          <section className="grid sm:grid-cols-2 gap-4">
            <Link href="/collect" className="rounded-xl border border-white/10 p-5 hover:border-cyan-300/40 transition-colors">
              <h2 className="font-semibold">Cybersecurity collection</h2><p className="text-sm text-slate-400 mt-2">Open the existing evidence intake workflow. Source availability and permission are evaluated there.</p>
            </Link>
            <Link href="/cmmc-l2" className="rounded-xl border border-white/10 p-5 hover:border-cyan-300/40 transition-colors">
              <h2 className="font-semibold">CMMC collection workspace</h2><p className="text-sm text-slate-400 mt-2">Gather practice-specific artifacts without turning collection status into a compliance determination.</p>
            </Link>
          </section>
          <details className="rounded-xl border border-white/10 p-5">
            <summary className="font-medium cursor-pointer">Native signed-receipt intake</summary><div className="mt-5">{intake}</div>
          </details>
          <section>{documents}</section>
        </TabsContent>
        <TabsContent value="governance" className="pt-6 space-y-5">
          <section className="grid sm:grid-cols-2 gap-4">
            <Link href="/ai-governor" className="rounded-xl border border-cyan-300/25 bg-cyan-300/[0.03] p-6">
              <h2 className="text-lg font-semibold">AI Governor enforcement</h2>
              <p className="text-sm text-slate-400 mt-2">Policy-authored engineering bounds, exact-payload approval, revocable authority and retained execution receipts. Supplied inputs still require their own provenance.</p>
            </Link>
            <Link href="/nuclear-compliance" className="rounded-xl border border-white/10 p-6">
              <h2 className="text-lg font-semibold">Evidence qualification &amp; review</h2>
              <p className="text-sm text-slate-400 mt-2">Bind sources to the exact project, pilot and requirement. Check references before submission and require independent acceptance.</p>
            </Link>
          </section>
          <details className="rounded-xl border border-white/10 p-5">
            <summary className="font-medium cursor-pointer">Control reference catalogue — not collected or assessed evidence</summary>
            <p className="text-xs text-amber-300 mt-3">Catalogue mappings and automation descriptions do not prove installed collectors, source verification, acceptance or certification.</p>
            <div className="mt-5">{registry}</div>
          </details>
        </TabsContent>
        <TabsContent value="custody" className="pt-6">{custody}</TabsContent>
        <TabsContent value="connections" className="pt-6"><ReceiverQualificationPanel /></TabsContent>
      </Tabs>
      <footer className="pt-6 border-t border-white/10 text-xs text-slate-500 leading-relaxed">
        Evidence supports a bounded review; it does not grant regulatory certification or replace an approved engineering basis.
        Demonstrations, simulations and static catalogue counts are not operational collection evidence.
      </footer>
    </div>
  </main>;
}
