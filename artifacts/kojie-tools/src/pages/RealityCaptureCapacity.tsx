import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  Box,
  CheckCircle2,
  Clock3,
  Cpu,
  Database,
  HardDrive,
  Network,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { trackCalcUse } from "@/lib/calcTrack";

type Regulation = "nqa" | "cfr" | "both";
type Platform = "blk2go" | "blk2fly" | "blk-arc" | "mixed";

const BASE = import.meta.env.BASE_URL;
const MEMORY_TIERS = [32, 64, 96, 128, 192, 256, 512];

const PLATFORM_BYTES: Record<Platform, number> = {
  blk2go: 30,
  blk2fly: 38,
  "blk-arc": 34,
  mixed: 40,
};

function positive(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function roundTier(value: number, tiers: number[]) {
  return tiers.find((tier) => tier >= value) ?? tiers[tiers.length - 1];
}

function formatGb(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(2)} TB` : `${value.toFixed(1)} GB`;
}

function formatDuration(hours: number) {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${hours.toFixed(1)} hr`;
  return `${(hours / 24).toFixed(1)} days`;
}

function Field({
  id,
  label,
  value,
  onChange,
  suffix,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  suffix?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="font-mono text-xs uppercase tracking-[0.16em] text-slate-300">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          min="0"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 border-slate-700 bg-slate-950/70 pr-16 font-mono text-white"
          data-testid={`input-${id}`}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3 top-3 font-mono text-xs text-slate-500">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  detail,
  testId,
}: {
  icon: typeof Database;
  label: string;
  value: string;
  detail: string;
  testId: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/65 p-4">
      <div className="mb-3 flex items-center gap-2 text-slate-400">
        <Icon className="h-4 w-4 text-cyan-400" />
        <span className="font-mono text-[11px] uppercase tracking-[0.15em]">{label}</span>
      </div>
      <div className="text-2xl font-black tracking-tight text-white" data-testid={testId}>
        {value}
      </div>
      <p className="mt-1 text-xs leading-5 text-slate-400">{detail}</p>
    </div>
  );
}

export default function RealityCaptureCapacity() {
  const [regulation, setRegulation] = useState<Regulation>("both");
  const [platform, setPlatform] = useState<Platform>("mixed");
  const [scans, setScans] = useState("24");
  const [pointsPerScan, setPointsPerScan] = useState("180");
  const [imageryGb, setImageryGb] = useState("160");
  const [metadataGb, setMetadataGb] = useState("8");
  const [projectsPerYear, setProjectsPerYear] = useState("12");
  const [operators, setOperators] = useState("3");
  const [retentionYears, setRetentionYears] = useState("7");
  const [copies, setCopies] = useState("3");
  const [networkGbps, setNetworkGbps] = useState("2.5");
  const [createCopc, setCreateCopc] = useState(true);
  const [createTiles, setCreateTiles] = useState(true);

  useEffect(() => {
    trackCalcUse("reality-capture-capacity");
  }, []);

  const result = useMemo(() => {
    const scanCount = positive(scans, 1);
    const pointMillions = positive(pointsPerScan, 1);
    const imageSize = positive(imageryGb, 0);
    const metadataSize = positive(metadataGb, 0);
    const annualProjects = positive(projectsPerYear, 1);
    const concurrentOperators = positive(operators, 1);
    const years = positive(retentionYears, 1);
    const replicaCount = positive(copies, 1);
    const linkGbps = positive(networkGbps, 1);

    const totalPointMillions = scanCount * pointMillions;
    const cloudGb = totalPointMillions * PLATFORM_BYTES[platform] / 1000;
    const rawGb = cloudGb + imageSize + metadataSize;
    const registrationGb = rawGb * 1.45;
    const copcGb = createCopc ? cloudGb * 0.72 : 0;
    const tilesGb = createTiles ? (cloudGb * 0.18) + (imageSize * 0.35) : 0;
    const evidenceGb = Math.max(2, rawGb * 0.015);
    const projectWorkingGb = rawGb + registrationGb + copcGb + tilesGb + evidenceGb;
    const retainedTb = projectWorkingGb * annualProjects * years * replicaCount / 1000;

    const activePointMillions = pointMillions * Math.min(scanCount, 8);
    const ramNeed = 24 + activePointMillions * 0.045 + concurrentOperators * 8 + (createCopc ? 12 : 0);
    const ramGb = roundTier(ramNeed, MEMORY_TIERS);
    const cpuCores = roundTier(8 + Math.ceil(totalPointMillions / 500) + concurrentOperators * 2, [12, 18, 24, 32, 36]);
    const gpuClass = activePointMillions > 1800 || concurrentOperators > 6
      ? "48–80 GPU cores"
      : activePointMillions > 900 || concurrentOperators > 3
        ? "30–48 GPU cores"
        : activePointMillions > 350
          ? "18–30 GPU cores"
          : "12–20 GPU cores";

    const transferHours = rawGb * 8 / (linkGbps * 1000 * 0.82) / 3600 * 1000;
    const localSsdTb = roundTier(projectWorkingGb * 1.5 / 1000, [2, 4, 8, 16]);

    let recommendation = {
      name: "Mac mini with M5 Pro",
      configuration: "64GB unified memory · 2–4TB internal SSD · 10Gb Ethernet",
      posture: "Adequate hub",
      reason: "Best always-on value for moderate projects and up to three active operators.",
    };
    if (ramGb <= 32 && projectWorkingGb < 1400 && concurrentOperators <= 2) {
      recommendation = {
        name: "Mac mini with M6",
        configuration: "32GB unified memory · 2TB internal SSD · 10Gb Ethernet option",
        posture: "Demo / light production",
        reason: "Appropriate for demonstrations, intake, metadata control, and smaller COPC jobs.",
      };
    } else if (ramGb > 64 || projectWorkingGb > 3500 || concurrentOperators > 4) {
      recommendation = {
        name: "Mac Studio",
        configuration: `${Math.max(128, ramGb)}GB unified memory · 4–8TB internal SSD · external redundant NVMe`,
        posture: "Recommended production hub",
        reason: "The workload exceeds the practical memory or concurrency ceiling of the Mac mini tier.",
      };
    }

    return {
      totalPointMillions,
      rawGb,
      registrationGb,
      copcGb,
      tilesGb,
      evidenceGb,
      projectWorkingGb,
      retainedTb,
      ramGb,
      cpuCores,
      gpuClass,
      transferHours,
      localSsdTb,
      recommendation,
    };
  }, [
    copies,
    createCopc,
    createTiles,
    imageryGb,
    metadataGb,
    networkGbps,
    operators,
    platform,
    pointsPerScan,
    projectsPerYear,
    retentionYears,
    scans,
  ]);

  const regulationLabel = regulation === "both"
    ? "NQA-1 planning + 36 CFR 1236 records controls"
    : regulation === "nqa"
      ? "NQA-1 acquired-data control planning"
      : "36 CFR 1236 electronic records controls";

  return (
    <>
      <SiteMeta
        title="Reality Capture Capacity Calculator | Kojie Tools"
        description="Estimate storage, memory, compute, networking, and Mac hardware for governed Leica point-cloud workflows."
        canonical={`https://kojie.works${BASE}reality-capture-capacity`}
      />
      <main className="min-h-screen bg-[#06182b] px-4 py-10 text-slate-100 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <header className="mb-8 border-b border-cyan-400/20 pb-7">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Badge className="border-cyan-400/30 bg-cyan-400/10 text-cyan-300">Reality Capture</Badge>
              <Badge variant="outline" className="border-amber-400/30 text-amber-300">Regulation-driven sizing</Badge>
            </div>
            <h1 className="max-w-4xl text-4xl font-black tracking-tight text-white sm:text-5xl">
              Reality Capture Capacity Calculator
            </h1>
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-300">
              Size a Guardian Posse hub for Leica-compatible E57, LAS/LAZ, COPC, imagery,
              trajectory, timestamps, scan metadata, and survey control information.
            </p>
          </header>

          <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
            <Card className="h-fit border-slate-700 bg-slate-900/75">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-white">
                  <ScanLine className="h-5 w-5 text-cyan-400" />
                  Acquisition envelope
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label className="font-mono text-xs uppercase tracking-[0.16em] text-slate-300">Control basis</Label>
                    <Select value={regulation} onValueChange={(value) => setRegulation(value as Regulation)}>
                      <SelectTrigger data-testid="select-regulation" className="h-11 border-slate-700 bg-slate-950/70">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="both">NQA-1 + 36 CFR 1236</SelectItem>
                        <SelectItem value="nqa">NQA-1 planning</SelectItem>
                        <SelectItem value="cfr">36 CFR 1236</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs uppercase tracking-[0.16em] text-slate-300">Capture platform</Label>
                    <Select value={platform} onValueChange={(value) => setPlatform(value as Platform)}>
                      <SelectTrigger data-testid="select-platform" className="h-11 border-slate-700 bg-slate-950/70">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="blk2go">Leica BLK2GO</SelectItem>
                        <SelectItem value="blk2fly">Leica BLK2FLY</SelectItem>
                        <SelectItem value="blk-arc">BLK ARC / Spot</SelectItem>
                        <SelectItem value="mixed">Mixed fleet</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="scans" label="Scans per project" value={scans} onChange={setScans} />
                  <Field id="points-per-scan" label="Points per scan" value={pointsPerScan} onChange={setPointsPerScan} suffix="million" />
                  <Field id="imagery" label="Imagery per project" value={imageryGb} onChange={setImageryGb} suffix="GB" />
                  <Field id="metadata" label="Trajectory + metadata" value={metadataGb} onChange={setMetadataGb} suffix="GB" />
                  <Field id="projects-year" label="Projects per year" value={projectsPerYear} onChange={setProjectsPerYear} />
                  <Field id="operators" label="Concurrent operators" value={operators} onChange={setOperators} />
                  <Field id="retention" label="Retention period" value={retentionYears} onChange={setRetentionYears} suffix="years" />
                  <Field id="copies" label="Controlled copies" value={copies} onChange={setCopies} />
                  <Field id="network" label="Sustained network" value={networkGbps} onChange={setNetworkGbps} suffix="Gbps" />
                </div>

                <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-3 text-sm text-slate-200">
                    <Checkbox
                      checked={createCopc}
                      onCheckedChange={(checked) => setCreateCopc(checked === true)}
                      data-testid="checkbox-copc"
                    />
                    Generate COPC derivative
                  </label>
                  <label className="flex cursor-pointer items-center gap-3 text-sm text-slate-200">
                    <Checkbox
                      checked={createTiles}
                      onCheckedChange={(checked) => setCreateTiles(checked === true)}
                      data-testid="checkbox-tiles"
                    />
                    Generate browser tiles
                  </label>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card className="overflow-hidden border-cyan-400/30 bg-gradient-to-br from-cyan-400/10 via-slate-900/90 to-slate-950 teal-glow">
                <CardContent className="p-6 sm:p-8">
                  <div className="flex flex-col justify-between gap-6 lg:flex-row">
                    <div>
                      <div className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-cyan-300">
                        <Cpu className="h-4 w-4" />
                        Hardware verdict
                      </div>
                      <h2 className="text-3xl font-black text-white" data-testid="recommendation-mac">
                        {result.recommendation.name}
                      </h2>
                      <p className="mt-2 font-mono text-sm text-cyan-200" data-testid="recommendation-configuration">
                        {result.recommendation.configuration}
                      </p>
                      <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300">
                        {result.recommendation.reason}
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 lg:w-56">
                      <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-amber-300">Hub posture</div>
                      <div className="mt-2 text-lg font-bold text-white" data-testid="recommendation-posture">
                        {result.recommendation.posture}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Metric icon={Database} label="Raw acquisition" value={formatGb(result.rawGb)} detail={`${(result.totalPointMillions / 1000).toFixed(2)} billion points plus imagery and metadata`} testId="metric-raw" />
                <Metric icon={HardDrive} label="Working project" value={formatGb(result.projectWorkingGb)} detail="Original, registration workspace, derivatives, and evidence overhead" testId="metric-working" />
                <Metric icon={Archive} label="Retained capacity" value={`${result.retainedTb.toFixed(1)} TB`} detail="Annual volume × retention × controlled copies" testId="metric-retained" />
                <Metric icon={Cpu} label="Unified memory" value={`${result.ramGb} GB`} detail="Recommended tier, not the mathematical minimum" testId="metric-ram" />
                <Metric icon={Box} label="Compute class" value={`${result.cpuCores}+ CPU cores`} detail={`${result.gpuClass} for registration and visualization`} testId="metric-compute" />
                <Metric icon={Network} label="Project transfer" value={formatDuration(result.transferHours)} detail={`At ${networkGbps} Gbps with 82% sustained utilization`} testId="metric-transfer" />
              </div>

              <Card className="border-slate-700 bg-slate-900/75">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-white">
                    <ShieldCheck className="h-5 w-5 text-amber-300" />
                    Regulation-driven controls
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/55 p-4">
                    <div className="font-mono text-xs uppercase tracking-[0.15em] text-slate-400">Selected basis</div>
                    <div className="mt-2 font-semibold text-white" data-testid="text-regulation-basis">{regulationLabel}</div>
                  </div>
                  <div className="grid gap-3 text-sm text-slate-300 sm:grid-cols-2">
                    {[
                      "Retain the exact original bytes and acquisition digest.",
                      "Keep derived COPC and tiles subordinate to the original record.",
                      "Bind transformations to software version, parameters, operator, and output digest.",
                      "Preserve timestamps, coordinate system, trajectory, imagery, controls, and unknown sidecars.",
                      "Use access controls, audit trails, retention, disposition, and independent review.",
                      `Plan at least ${result.localSsdTb}TB of fast local workspace before archive capacity.`,
                    ].map((item) => (
                      <div key={item} className="flex gap-2 rounded-lg border border-slate-800/80 p-3">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-amber-400/25 bg-amber-400/8 p-5">
                  <div className="flex items-center gap-2 font-semibold text-amber-200">
                    <Clock3 className="h-4 w-4" />
                    September Mac note
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-300">
                    Apple announced Mac mini with M6 and M5 Pro on August 25, 2026, with availability beginning
                    September 22. M6 supports up to 32GB memory; M5 Pro supports up to 64GB, an 18-core CPU,
                    20-core GPU, Thunderbolt 5, and optional 10Gb Ethernet.
                  </p>
                  <a
                    href="https://www.apple.com/newsroom/2026/08/apple-unveils-a-more-powerful-mac-mini-featuring-the-all-new-m6-and-m5-pro"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex text-sm font-semibold text-cyan-300 hover:text-cyan-200"
                    data-testid="link-apple-source"
                  >
                    Apple announcement source
                  </a>
                </div>
                <div className="rounded-xl border border-slate-700 bg-slate-900/75 p-5">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    <AlertTriangle className="h-4 w-4 text-amber-300" />
                    Scope boundary
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-300">
                    This calculator supports planning around Leica-compatible E57, LAS/LAZ, and COPC exports.
                    Native Leica project-file support remains subject to validated vendor export or SDK access.
                    Results are capacity guidance, not an NQA-1 certification, records determination, survey
                    accuracy statement, or hardware performance guarantee.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}