import { useEffect } from "react";

export default function WithdrawnHomeNetworking() {
  useEffect(() => { document.title = "Home networking offer withdrawn — Guardian Posse"; }, []);
  return (
    <main className="min-h-screen bg-[#0a0e1a] px-6 py-24 text-slate-100">
      <section className="mx-auto max-w-2xl rounded-xl border border-white/10 p-8">
        <p className="mb-3 text-sm text-amber-200">Offering withdrawn</p>
        <h1 className="mb-4 text-3xl font-semibold">Home networking setup is no longer offered</h1>
        <p className="mb-4 text-slate-300">
          The Grandma/home-network deployment offer has been withdrawn. This page cannot
          deploy a network, activate a firewall, create VLANs, or install an appliance.
          Existing installations and historical evidence have not been deleted.
        </p>
        <p className="mb-6 text-slate-400">
          MINT is a separate Layer 3 pilot. A Mac Hub and local model support observation
          and review; packet enforcement requires a correctly placed, approved gateway
          or supported network device and independently verified traffic tests.
        </p>
        <div className="flex flex-wrap gap-6">
          <a className="text-teal-300 underline" href="/products">Product catalogue</a>
          <a className="text-teal-300 underline" href="/mint-networking">Separate MINT pilot</a>
        </div>
      </section>
    </main>
  );
}
