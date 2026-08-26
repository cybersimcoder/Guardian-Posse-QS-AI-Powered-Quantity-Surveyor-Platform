import { Link } from "wouter";
import { 
  ShieldCheck, 
  Download, 
  Cpu, 
  FileText, 
  Shield, 
  Activity, 
  BookOpen, 
  ArrowRight,
  AlertTriangle,
  Server,
  TerminalSquare
} from "lucide-react";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

export default function GovernanceOperations() {
  const steps = [
    {
      id: "prepare-install",
      title: "1. Prepare & Install",
      description: "Acquire the required SDKs and provision initial hardware targets. Ensure host machines meet minimum specification requirements before proceeding.",
      icon: <Download className="w-5 h-5 text-sky-400" />,
      color: "sky",
      links: [
        { name: "Cross-Platform SDK", path: "/sdk-console", icon: <TerminalSquare className="w-4 h-4" /> },
        { name: "Add a New Pi Node", path: "/pi-crossover-provision", icon: <Server className="w-4 h-4" /> },
      ]
    },
    {
      id: "configure-agents",
      title: "2. Configure Local Agents",
      description: "Establish local AI governance parameters. Note: SpiderClaw operates fully offline and will queue operations until network restoration.",
      icon: <Cpu className="w-5 h-5 text-indigo-400" />,
      color: "indigo",
      links: [
        { name: "SpiderClaw Offline Ops", path: "/spiderclaw-offline-ops", icon: <Server className="w-4 h-4" /> },
        { name: "SpiderClaw Agent Hub", path: "/spiderclaw-agent-hub", icon: <Cpu className="w-4 h-4" /> },
        { name: "Sovereign Desktop Agent", path: "/sovereign-desktop-agent", icon: <ShieldCheck className="w-4 h-4" /> },
        { name: "Local Agent Protocol", path: "/local-agent-protocol", icon: <TerminalSquare className="w-4 h-4" /> },
      ]
    },
    {
      id: "establish-logging",
      title: "3. Establish Governance Logging",
      description: "Initialize the CRTA-sealed log chain. Ensure all deployed nodes are successfully reporting to the aggregation sink before advancing.",
      icon: <FileText className="w-5 h-5 text-amber-400" />,
      color: "amber",
      links: [
        { name: "Log Intelligence", path: "/log-agg", icon: <FileText className="w-4 h-4" /> },
        { name: "Command Log", path: "/command-log", icon: <TerminalSquare className="w-4 h-4" /> },
      ]
    },
    {
      id: "verify-evidence",
      title: "4. Verify Evidence",
      description: "Extract tamper-evident receipts for operational actions. Installation and build checks act as operational evidence only, not formal certification.",
      icon: <Shield className="w-5 h-5 text-emerald-400" />,
      color: "emerald",
      links: [
        { name: "Evidence Packages", path: "/evidence-packages", icon: <Shield className="w-4 h-4" /> },
        { name: "Evidence Collection", path: "/evidence-collection-center", icon: <FileText className="w-4 h-4" /> },
        { name: "CMMC L2 Evidence Hub", path: "/cmmc-evidence", icon: <ShieldCheck className="w-4 h-4" /> },
      ]
    },
    {
      id: "monitor-posture",
      title: "5. Monitor Posture",
      description: "Continuously evaluate fleet health, security boundaries, and local network behavior anomalies.",
      icon: <Activity className="w-5 h-5 text-rose-400" />,
      color: "rose",
      links: [
        { name: "Compliance Posture", path: "/cpm-dashboard", icon: <Activity className="w-4 h-4" /> },
        { name: "Security Operations", path: "/soc-dashboard", icon: <Shield className="w-4 h-4" /> },
        { name: "Inside/Outside Posture", path: "/inside-outside-posture", icon: <Server className="w-4 h-4" /> },
        { name: "Live Pi Health", path: "/pi-telemetry", icon: <Activity className="w-4 h-4" /> },
      ]
    },
    {
      id: "maintain-regulatory",
      title: "6. Maintain Regulatory Knowledge",
      description: "Cross-reference observed operational posture against active regulatory frameworks and known vulnerability catalogs.",
      icon: <BookOpen className="w-5 h-5 text-orange-400" />,
      color: "orange",
      links: [
        { name: "Regulation Assistant", path: "/reg-assist", icon: <BookOpen className="w-4 h-4" /> },
        { name: "CMMC Coach", path: "/spiderclaw-cmmc-coach", icon: <ShieldCheck className="w-4 h-4" /> },
        { name: "CISA KEV Catalog", path: "/kev-catalog", icon: <AlertTriangle className="w-4 h-4" /> },
      ]
    }
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <ClusterAdminReport
        pageTitle="Governance Operations"
        getData={() => [
          { title: "Operations Status", rows: [
            { label: "Active Frameworks", value: 6 },
            { label: "System Posture", value: "Operational" },
          ]}
        ]}
      />

      <div className="border-b border-slate-800 bg-slate-900/60 px-6 py-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="w-6 h-6 text-primary" />
            <h1 className="text-2xl font-display font-bold text-white tracking-tight">Governance Operations Center</h1>
            <span className="text-[10px] font-bold px-2 py-0.5 bg-primary/20 text-primary border border-primary/30 rounded uppercase tracking-widest ml-2">Operator Control</span>
          </div>
          <p className="text-slate-400 text-sm leading-relaxed max-w-3xl">
            A linear progression pathway for deploying and validating local governance systems. Complete these stages in sequential order to establish a secure, auditable operational baseline.
          </p>
          <div className="mt-4 flex items-start gap-3 bg-amber-950/30 border border-amber-900/50 rounded-lg p-4 max-w-3xl">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-200/80 leading-relaxed">
              <strong className="text-amber-400 font-semibold block mb-1">Prerequisite Acknowledgment</strong>
              Installation and build checks serve strictly as operational evidence. They do not constitute formal compliance certification. Follow the established SpiderClaw offline operations and logging chains to build a verifiable regulatory posture.
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-12">
        <div className="relative border-l border-slate-800 ml-4 pb-4">
          {steps.map((step, idx) => (
            <div key={step.id} className="mb-12 relative pl-8">
              {/* Step indicator node */}
              <div className={`absolute -left-[17px] top-0 w-8 h-8 rounded-full border border-slate-700 bg-slate-900 flex items-center justify-center`}>
                {step.icon}
              </div>

              <div className="bg-slate-900/40 border border-slate-800/60 rounded-xl p-6 transition-colors hover:border-slate-700 hover:bg-slate-900/60">
                <h2 className="text-lg font-bold text-slate-100 mb-2 font-display">{step.title}</h2>
                <p className="text-sm text-slate-400 mb-6">{step.description}</p>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {step.links.map((link) => (
                    <Link 
                      key={link.path} 
                      href={link.path}
                      className="group flex items-center justify-between p-3 rounded-lg border border-slate-800 bg-slate-950 hover:border-primary/50 hover:bg-primary/5 transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`text-slate-500 group-hover:text-primary transition-colors`}>
                          {link.icon}
                        </div>
                        <span className="text-sm font-medium text-slate-300 group-hover:text-primary-foreground transition-colors">
                          {link.name}
                        </span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-600 group-hover:text-primary transition-transform group-hover:translate-x-1" />
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ))}
          
          {/* End cap */}
          <div className="absolute -left-[5px] bottom-0 w-2.5 h-2.5 rounded-full border border-slate-700 bg-slate-950" />
        </div>
      </div>
    </div>
  );
}
