import { useState, useMemo } from "react";
import { Server, Copy, Check, AlertTriangle, CheckCircle2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

interface Container {
  id: number;
  name: string;
  replicas: number;
  cpuReq: number;
  cpuLim: number;
  memReq: number;
  memLim: number;
}

let nextId = 3;

const PROFILES = [
  { label: "Sidecar / proxy",    cpuReq: 50,  cpuLim: 200,  memReq: 64,   memLim: 128 },
  { label: "API microservice",   cpuReq: 100, cpuLim: 500,  memReq: 128,  memLim: 512 },
  { label: "Background worker",  cpuReq: 200, cpuLim: 1000, memReq: 256,  memLim: 1024 },
  { label: "Java / JVM service", cpuReq: 250, cpuLim: 2000, memReq: 512,  memLim: 2048 },
  { label: "ML inference",       cpuReq: 500, cpuLim: 4000, memReq: 1024, memLim: 8192 },
  { label: "Database (small)",   cpuReq: 500, cpuLim: 2000, memReq: 1024, memLim: 4096 },
];

const NODE_SIZES = [
  { label: "t3.medium  (2 vCPU, 4 GB)",   cpu: 2000, mem: 4096 },
  { label: "t3.large   (2 vCPU, 8 GB)",   cpu: 2000, mem: 8192 },
  { label: "t3.xlarge  (4 vCPU, 16 GB)",  cpu: 4000, mem: 16384 },
  { label: "t3.2xlarge (8 vCPU, 32 GB)",  cpu: 8000, mem: 32768 },
  { label: "m5.xlarge  (4 vCPU, 16 GB)",  cpu: 4000, mem: 16384 },
  { label: "m5.2xlarge (8 vCPU, 32 GB)",  cpu: 8000, mem: 32768 },
  { label: "m5.4xlarge (16 vCPU, 64 GB)", cpu: 16000, mem: 65536 },
  { label: "Custom",                       cpu: 0,   mem: 0 },
];

export default function K8sResourcePlanner() {
  const [containers, setContainers] = useState<Container[]>([
    { id: 1, name: "app",     replicas: 3, cpuReq: 100, cpuLim: 500,  memReq: 128, memLim: 512 },
    { id: 2, name: "sidecar", replicas: 3, cpuReq: 50,  cpuLim: 200,  memReq: 64,  memLim: 128 },
  ]);
  const [nodeIdx, setNodeIdx] = useState(2);
  const [customCpu, setCustomCpu] = useState(4000);
  const [customMem, setCustomMem] = useState(16384);
  const [overhead, setOverhead] = useState(15);
  const [copied, setCopied] = useState(false);

  const node = NODE_SIZES[nodeIdx];
  const nodeCpu = node.label === "Custom" ? customCpu : node.cpu;
  const nodeMem = node.label === "Custom" ? customMem : node.mem;

  const totals = useMemo(() => {
    let cpuReq = 0, cpuLim = 0, memReq = 0, memLim = 0;
    for (const c of containers) {
      cpuReq += c.cpuReq * c.replicas;
      cpuLim += c.cpuLim * c.replicas;
      memReq += c.memReq * c.replicas;
      memLim += c.memLim * c.replicas;
    }
    return { cpuReq, cpuLim, memReq, memLim };
  }, [containers]);

  const effectiveCpu = nodeCpu * (1 - overhead / 100);
  const effectiveMem = nodeMem * (1 - overhead / 100);
  const nodesForCpu = Math.ceil(totals.cpuReq / effectiveCpu);
  const nodesForMem = Math.ceil(totals.memReq / effectiveMem);
  const nodesNeeded = Math.max(nodesForCpu, nodesForMem, 1);

  const oomRisk = containers.some(c => c.memLim > 0 && c.memLim < c.memReq * 1.2);
  const cpuThrottle = containers.some(c => c.cpuLim > 0 && c.cpuLim > c.cpuReq * 10);

  const addContainer = () => {
    setContainers(prev => [...prev, {
      id: nextId++, name: `container-${nextId}`, replicas: 1,
      cpuReq: 100, cpuLim: 500, memReq: 128, memLim: 512
    }]);
  };
  const remove = (id: number) => setContainers(prev => prev.filter(c => c.id !== id));
  const update = <K extends keyof Container>(id: number, field: K, val: Container[K]) =>
    setContainers(prev => prev.map(c => c.id === id ? { ...c, [field]: val } : c));
  const applyProfile = (id: number, p: typeof PROFILES[0]) =>
    setContainers(prev => prev.map(c => c.id === id ? { ...c, ...p, label: undefined } as Container : c));

  const yaml = containers.map(c => `# ${c.name} (×${c.replicas} replicas)
resources:
  requests:
    cpu: "${c.cpuReq}m"
    memory: "${c.memReq}Mi"
  limits:
    cpu: "${c.cpuLim}m"
    memory: "${c.memLim}Mi"`).join("\n\n");

  const copyYaml = () => {
    navigator.clipboard.writeText(yaml);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <>
      <SiteMeta
        title="Kubernetes Pod Resource Planner — CPU & Memory Sizing | Kojie.works"
        description="Size Kubernetes pod CPU and memory requests/limits. Estimate node count, detect OOMKill risk, and get ready-to-paste YAML. Part of the commercially licensed calculator bundle."
        canonical="/k8s-resource-planner"
      />
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 uppercase tracking-widest mb-3">
            <Server className="w-4 h-4" /> Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground mb-3">
            Kubernetes Pod Resource Planner
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl">
            Set CPU and memory requests/limits for each container and replica set. Get total resource consumption,
            minimum node count, OOMKill risk assessment, and copy-ready YAML.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: containers */}
          <div className="lg:col-span-2 space-y-4">
            {containers.map(c => (
              <div key={c.id} className="rounded-xl border border-border bg-card p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <input
                    value={c.name}
                    onChange={e => update(c.id, "name", e.target.value)}
                    className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground outline-none focus:border-cyan-500/50"
                    placeholder="container-name"
                  />
                  <div className="flex items-center gap-2 bg-background border border-border rounded-lg px-3 py-2 w-28">
                    <span className="text-xs text-muted-foreground">×</span>
                    <input
                      type="number" min={1} max={100}
                      value={c.replicas}
                      onChange={e => update(c.id, "replicas", parseInt(e.target.value) || 1)}
                      className="bg-transparent font-mono text-sm text-foreground w-full outline-none"
                    />
                    <span className="text-xs text-muted-foreground">pods</span>
                  </div>
                  <button onClick={() => remove(c.id)} className="text-muted-foreground hover:text-red-400 transition-colors text-xs">✕</button>
                </div>
                {/* Profile presets */}
                <div className="flex flex-wrap gap-1.5">
                  {PROFILES.map(p => (
                    <button
                      key={p.label}
                      onClick={() => applyProfile(c.id, p)}
                      className="px-2 py-1 text-[13px] font-mono rounded border border-border text-muted-foreground hover:border-cyan-500/40 hover:text-cyan-400 transition-all"
                    >{p.label}</button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {/* CPU */}
                  <div>
                    <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2">CPU (millicores)</p>
                    <div className="space-y-2">
                      {(["cpuReq", "cpuLim"] as const).map(field => (
                        <div key={field} className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground w-14">{field === "cpuReq" ? "Request" : "Limit"}</span>
                          <input
                            type="number" min={1}
                            value={c[field]}
                            onChange={e => update(c.id, field, parseInt(e.target.value) || 0)}
                            className="flex-1 bg-background border border-border rounded px-2 py-1.5 text-sm font-mono text-foreground outline-none focus:border-cyan-500/50"
                          />
                          <span className="text-xs text-muted-foreground">m</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* Memory */}
                  <div>
                    <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2">Memory (MiB)</p>
                    <div className="space-y-2">
                      {(["memReq", "memLim"] as const).map(field => (
                        <div key={field} className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground w-14">{field === "memReq" ? "Request" : "Limit"}</span>
                          <input
                            type="number" min={1}
                            value={c[field]}
                            onChange={e => update(c.id, field, parseInt(e.target.value) || 0)}
                            className="flex-1 bg-background border border-border rounded px-2 py-1.5 text-sm font-mono text-foreground outline-none focus:border-cyan-500/50"
                          />
                          <span className="text-xs text-muted-foreground">Mi</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <button
              onClick={addContainer}
              className="w-full py-3 rounded-xl border border-dashed border-cyan-500/30 text-cyan-400 text-sm font-mono hover:border-cyan-500/60 hover:bg-cyan-500/5 transition-all"
            >
              + Add container
            </button>
          </div>

          {/* Right: results */}
          <div className="space-y-4">
            {/* Node selector */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="text-xs font-mono font-bold text-foreground uppercase tracking-wider">Node Size</h3>
              <select
                value={nodeIdx}
                onChange={e => setNodeIdx(parseInt(e.target.value))}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground outline-none"
              >
                {NODE_SIZES.map((n, i) => <option key={i} value={i}>{n.label}</option>)}
              </select>
              {node.label === "Custom" && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground w-20">CPU (m)</span>
                    <input type="number" value={customCpu} onChange={e => setCustomCpu(parseInt(e.target.value))}
                      className="flex-1 bg-background border border-border rounded px-2 py-1.5 text-sm font-mono text-foreground outline-none" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground w-20">Mem (Mi)</span>
                    <input type="number" value={customMem} onChange={e => setCustomMem(parseInt(e.target.value))}
                      className="flex-1 bg-background border border-border rounded px-2 py-1.5 text-sm font-mono text-foreground outline-none" />
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">System overhead</span>
                <input type="number" min={5} max={40} value={overhead} onChange={e => setOverhead(parseInt(e.target.value))}
                  className="w-14 bg-background border border-border rounded px-2 py-1 text-sm font-mono text-foreground outline-none" />
                <span className="text-xs text-muted-foreground">%</span>
              </div>
            </div>

            {/* Summary */}
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-5 space-y-3">
              <h3 className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider">Cluster Requirements</h3>
              {[
                { label: "Total CPU Request", val: `${totals.cpuReq}m (${(totals.cpuReq/1000).toFixed(2)} vCPU)` },
                { label: "Total CPU Limit",   val: `${totals.cpuLim}m` },
                { label: "Total Mem Request", val: `${totals.memReq} Mi (${(totals.memReq/1024).toFixed(1)} GiB)` },
                { label: "Total Mem Limit",   val: `${totals.memLim} Mi` },
                { label: "Nodes (CPU)",        val: `${nodesForCpu} node${nodesForCpu !== 1 ? "s" : ""}` },
                { label: "Nodes (Memory)",     val: `${nodesForMem} node${nodesForMem !== 1 ? "s" : ""}` },
              ].map(r => (
                <div key={r.label} className="flex justify-between text-xs">
                  <span className="text-muted-foreground">{r.label}</span>
                  <span className="font-mono text-foreground font-bold">{r.val}</span>
                </div>
              ))}
              <div className="border-t border-cyan-500/20 pt-3 flex justify-between">
                <span className="text-sm font-bold text-foreground">Min Node Count</span>
                <span className="text-xl font-display font-bold text-cyan-400">{nodesNeeded}</span>
              </div>
            </div>

            {/* Warnings */}
            <div className="space-y-2">
              {oomRisk && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 flex gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-red-400">OOMKill risk — memory limit is less than 1.2× the request. Kubernetes may kill pods under pressure.</p>
                </div>
              )}
              {cpuThrottle && (
                <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-4 py-3 flex gap-2">
                  <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-yellow-400">High CPU limit ratio (&gt;10×) — aggressive CPU bursting may cause noisy-neighbor throttling.</p>
                </div>
              )}
              {!oomRisk && !cpuThrottle && (
                <div className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-green-400">Resource ratios look healthy.</p>
                </div>
              )}
            </div>

            {/* YAML */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono font-bold text-foreground uppercase tracking-wider">YAML Snippet</h3>
                <button onClick={copyYaml} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-cyan-400 transition-colors">
                  {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="text-[13px] font-mono text-muted-foreground bg-background rounded p-3 overflow-x-auto leading-relaxed">{yaml}</pre>
            </div>
          </div>
        </div>

        {/* FAQ */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">FAQ</h2>
          {[
            { q: "What is the difference between requests and limits in Kubernetes?", a: "Requests are the minimum guaranteed resources — the scheduler uses them to place pods on nodes. Limits are the maximum allowed — exceeding the CPU limit causes throttling; exceeding the memory limit causes an OOMKill." },
            { q: "How should I set CPU requests vs limits?", a: "A common starting ratio is 1:4 to 1:10 for CPU. Set requests to your baseline steady-state usage and limits to your burst maximum. For Java/JVM workloads, set limits closer to 2× request to avoid GC pauses triggering throttling." },
            { q: "Why is my pod getting OOMKilled?", a: "The container used more memory than its limit. Set the limit higher, or profile your app's real memory usage under load and set the limit to at least 1.5× peak observed memory." },
            { q: "What is the overhead percentage for?", a: "Kubernetes reserves CPU and memory for system daemons (kubelet, kube-proxy, containerd, OS). Typically 10–20% of node capacity is unavailable to workloads. AWS EKS reserves ~0.1 vCPU + ~470 MiB on a 4-vCPU node." },
          ].map(({ q, a }) => (
            <div key={q} className="border-l-2 border-cyan-500/40 pl-4">
              <p className="text-sm font-medium text-foreground mb-1">{q}</p>
              <p className="text-xs text-muted-foreground">{a}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
