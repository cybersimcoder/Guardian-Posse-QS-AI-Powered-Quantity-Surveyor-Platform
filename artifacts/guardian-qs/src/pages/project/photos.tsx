import { useState, useRef, useEffect } from "react";
import { useRoute } from "wouter";
import { Upload, Image as ImageIcon, CheckCircle, Search, Filter, Layers, Zap, X, Bot, AlertTriangle, Eye, Maximize2, GitMerge, GitCompare, Camera, RefreshCw, Building2, Clock, MapPin, Wifi, ExternalLink, ClipboardList, ShieldAlert, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { AiAssistModal } from "@/components/AiAssistModal";
import { PhotoCompareModal, type ComparePhoto } from "@/components/PhotoCompareModal";
import { RegContextPanel } from "@/components/RegContextPanel";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";
import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

// ── Multivista demo dataset ────────────────────────────────────────────────────
// Simulates photos already synced from a Multivista site-documentation integration.
// IDs are negative to distinguish from real DB rows.
interface MultivistaDemoPhoto {
  id: number;
  url: string;
  building: string;
  wing: string;
  status: string;
  captureDate: string;
  isPano: boolean;
  filename: string;
  mvJobId: string;
  mvCaptureCrew: string;
}

const MULTIVISTA_DEMO_PHOTOS: MultivistaDemoPhoto[] = [
  {
    id: -1,
    url: "https://picsum.photos/seed/sv144-reactor-a/800/600",
    building: "Reactor Building",
    wing: "Containment — Level 1",
    status: "analyzed",
    captureDate: "2026-06-15",
    isPano: false,
    filename: "MV_SV144_RB_L1_0001.jpg",
    mvJobId: "MV-2026-0615-A",
    mvCaptureCrew: "Crew Alpha",
  },
  {
    id: -2,
    url: "https://picsum.photos/seed/sv144-reactor-b/800/600",
    building: "Reactor Building",
    wing: "Containment — Level 2",
    status: "analyzed",
    captureDate: "2026-06-15",
    isPano: false,
    filename: "MV_SV144_RB_L2_0002.jpg",
    mvJobId: "MV-2026-0615-A",
    mvCaptureCrew: "Crew Alpha",
  },
  {
    id: -3,
    url: "https://picsum.photos/seed/sv144-sfp-bay/800/600",
    building: "Reactor Building",
    wing: "Spent Fuel Pool Bay",
    status: "analyzed",
    captureDate: "2026-06-15",
    isPano: true,
    filename: "MV_SV144_SFP_PANO_0003.jpg",
    mvJobId: "MV-2026-0615-A",
    mvCaptureCrew: "Crew Alpha",
  },
  {
    id: -4,
    url: "https://picsum.photos/seed/sv144-turbine-a/800/600",
    building: "Turbine Hall",
    wing: "A-Side",
    status: "analyzed",
    captureDate: "2026-06-14",
    isPano: false,
    filename: "MV_SV144_TH_A_0004.jpg",
    mvJobId: "MV-2026-0614-B",
    mvCaptureCrew: "Crew Beta",
  },
  {
    id: -5,
    url: "https://picsum.photos/seed/sv144-turbine-b/800/600",
    building: "Turbine Hall",
    wing: "B-Side",
    status: "analyzed",
    captureDate: "2026-06-14",
    isPano: false,
    filename: "MV_SV144_TH_B_0005.jpg",
    mvJobId: "MV-2026-0614-B",
    mvCaptureCrew: "Crew Beta",
  },
  {
    id: -6,
    url: "https://picsum.photos/seed/sv144-turbine-pano/800/600",
    building: "Turbine Hall",
    wing: "Bay 3 — Full Sweep",
    status: "analyzed",
    captureDate: "2026-06-14",
    isPano: true,
    filename: "MV_SV144_TH_B3_PANO_0006.jpg",
    mvJobId: "MV-2026-0614-B",
    mvCaptureCrew: "Crew Beta",
  },
  {
    id: -7,
    url: "https://picsum.photos/seed/sv144-rwb-east/800/600",
    building: "Radioactive Waste Bldg",
    wing: "East Bay",
    status: "analyzed",
    captureDate: "2026-06-13",
    isPano: false,
    filename: "MV_SV144_RWB_E_0007.jpg",
    mvJobId: "MV-2026-0613-C",
    mvCaptureCrew: "Crew Gamma",
  },
  {
    id: -8,
    url: "https://picsum.photos/seed/sv144-rwb-drum/800/600",
    building: "Radioactive Waste Bldg",
    wing: "Drum Storage",
    status: "analyzed",
    captureDate: "2026-06-13",
    isPano: false,
    filename: "MV_SV144_RWB_DS_0008.jpg",
    mvJobId: "MV-2026-0613-C",
    mvCaptureCrew: "Crew Gamma",
  },
  {
    id: -9,
    url: "https://picsum.photos/seed/sv144-admin-ctrl/800/600",
    building: "Admin Building",
    wing: "Control Room",
    status: "analyzed",
    captureDate: "2026-06-12",
    isPano: false,
    filename: "MV_SV144_AB_CR_0009.jpg",
    mvJobId: "MV-2026-0612-D",
    mvCaptureCrew: "Crew Delta",
  },
  {
    id: -10,
    url: "https://picsum.photos/seed/sv144-admin-tech/800/600",
    building: "Admin Building",
    wing: "Technical Support Centre",
    status: "pending",
    captureDate: "2026-06-12",
    isPano: false,
    filename: "MV_SV144_AB_TSC_0010.jpg",
    mvJobId: "MV-2026-0612-D",
    mvCaptureCrew: "Crew Delta",
  },
  {
    id: -11,
    url: "https://picsum.photos/seed/sv144-perimeter-n/800/600",
    building: "Site Perimeter",
    wing: "North Fence Line",
    status: "pending",
    captureDate: "2026-06-11",
    isPano: false,
    filename: "MV_SV144_PERIM_N_0011.jpg",
    mvJobId: "MV-2026-0611-E",
    mvCaptureCrew: "Crew Epsilon",
  },
  {
    id: -12,
    url: "https://picsum.photos/seed/sv144-perimeter-pano/800/600",
    building: "Site Perimeter",
    wing: "South Gate — 360°",
    status: "analyzed",
    captureDate: "2026-06-11",
    isPano: true,
    filename: "MV_SV144_PERIM_S_PANO_0012.jpg",
    mvJobId: "MV-2026-0611-E",
    mvCaptureCrew: "Crew Epsilon",
  },
];

interface UploadedPhoto {
  id: number;
  fileUrl: string;
  objectPath: string;
  originalFilename: string;
  isPanorama: boolean;
  photoCategory: string;
  building?: string;
  wing?: string;
  analysisStatus: string;
}

interface UploadFile {
  file: File;
  preview: string;
  progress: number;
  status: "pending" | "uploading" | "complete" | "error";
  objectPath?: string;
  error?: string;
}

export default function ProjectPhotos() {
  const [match, params] = useRoute("/projects/:id/photos");
  const projectId = params?.id ? parseInt(params.id) : 1;

  const [demoActive, setDemoActive] = useState(false);
  const [demoSyncing, setDemoSyncing] = useState(false);
  const [enclaveSealed, setEnclaveSealed] = useState<boolean | null>(null);
  const [sealWarning, setSealWarning] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showAiAssist, setShowAiAssist] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<UploadFile[]>([]);
  const [uploadType, setUploadType] = useState<"standard" | "panorama_360" | "panorama_segment">("standard");
  const [building, setBuilding] = useState("");
  const [wing, setWing] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhoto[]>([]);
  const [selectedPhotos, setSelectedPhotos] = useState<Set<number>>(new Set());
  const [showStitchModal, setShowStitchModal] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [stitchJobId, setStitchJobId] = useState<string | null>(null);
  const [stitchStatus, setStitchStatus] = useState<string>("idle");
  const [activeView, setActiveView] = useState<"grid" | "panorama">("grid");
  const [libraryPhotos, setLibraryPhotos] = useState<UploadedPhoto[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const isPanorama = uploadType === "panorama_360" || uploadType === "panorama_segment";

  // Load real photos from DB on mount — also captures enclave seal status
  useEffect(() => {
    setLibraryLoading(true);
    fetch(`${API_BASE}/api/projects/${projectId}/photos`, {
      headers: apiHeaders(),
    })
      .then(r => r.json())
      .then((data: any) => {
        const list: UploadedPhoto[] = Array.isArray(data) ? data : (data.photos ?? []);
        setLibraryPhotos(list);
        // Capture PQE enclave seal state from response
        if (!Array.isArray(data)) {
          setEnclaveSealed(data.sealed ?? false);
          setSealWarning(data.sealWarning ?? false);
        }
      })
      .catch(() => {})
      .finally(() => setLibraryLoading(false));
  }, [projectId]);

  const handleFileSelect = (files: FileList | null) => {
    if (!files) return;
    const newFiles: UploadFile[] = Array.from(files).map(file => ({
      file,
      preview: URL.createObjectURL(file),
      progress: 0,
      status: "pending",
    }));
    setUploadFiles(prev => [...prev, ...newFiles]);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFileSelect(e.dataTransfer.files);
  };

  const uploadSingleFile = async (uploadFile: UploadFile, index: number): Promise<string | null> => {
    try {
      setUploadFiles(prev => prev.map((f, i) => i === index ? { ...f, status: "uploading", progress: 10 } : f));

      // Step 1: Request presigned URL
      const metaRes = await fetch(`${API_BASE}/api/storage/uploads/request-url`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          name: uploadFile.file.name,
          size: uploadFile.file.size,
          contentType: uploadFile.file.type || "image/jpeg",
        }),
      });

      if (!metaRes.ok) throw new Error("Failed to get upload URL");
      const { uploadURL, objectPath } = await metaRes.json();

      setUploadFiles(prev => prev.map((f, i) => i === index ? { ...f, progress: 40 } : f));

      // Step 2: Upload directly to GCS
      const uploadRes = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": uploadFile.file.type || "image/jpeg" },
        body: uploadFile.file,
      });

      if (!uploadRes.ok) throw new Error("GCS upload failed");

      setUploadFiles(prev => prev.map((f, i) => i === index ? { ...f, progress: 80, objectPath } : f));

      // Step 3: Register in DB
      const regRes = await fetch(`${API_BASE}/api/photos/upload-metadata`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          projectId,
          objectPath,
          originalFilename: uploadFile.file.name,
          isPanorama: isPanorama,
          photoCategory: uploadType,
          building: building || undefined,
          wing: wing || undefined,
        }),
      });

      if (!regRes.ok) throw new Error("Failed to register photo");
      const photo = await regRes.json();

      setUploadFiles(prev => prev.map((f, i) => i === index ? { ...f, status: "complete", progress: 100, objectPath } : f));
      setUploadedPhotos(prev => [...prev, photo]);
      return objectPath;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setUploadFiles(prev => prev.map((f, i) => i === index ? { ...f, status: "error", error: msg } : f));
      return null;
    }
  };

  const handleUploadAll = async () => {
    setIsUploading(true);
    const pending = uploadFiles.filter(f => f.status === "pending");
    await Promise.all(pending.map((f, i) => uploadSingleFile(f, i)));
    setIsUploading(false);
    toast({
      title: "Upload Complete",
      description: `${pending.length} photo${pending.length > 1 ? "s" : ""} uploaded and registered.`,
    });
    // Reload library from DB to include newly uploaded photos; refresh seal status too
    fetch(`${API_BASE}/api/projects/${projectId}/photos`, { headers: apiHeaders() })
      .then(r => r.json())
      .then((data: any) => {
        setLibraryPhotos(Array.isArray(data) ? data : (data.photos ?? []));
        if (!Array.isArray(data)) {
          setEnclaveSealed(data.sealed ?? false);
          setSealWarning(data.sealWarning ?? false);
        }
      })
      .catch(() => {});
  };

  const handleStitchRequest = async () => {
    if (selectedPhotos.size < 2) {
      toast({ title: "Select at least 2 photos to stitch", variant: "destructive" });
      return;
    }

    setStitchStatus("queued");
    const photoIds = Array.from(selectedPhotos);

    try {
      const res = await fetch(`${API_BASE}/api/photos/${photoIds[0]}/stitch`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ segmentPhotoIds: photoIds, method: "equirectangular" }),
      });
      const job = await res.json();
      setStitchJobId(job.jobId);
      setStitchStatus("stitching");
      pollStitchJob(job.jobId);
    } catch {
      setStitchStatus("failed");
    }
  };

  const pollStitchJob = (jobId: string) => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/stitch/${jobId}`, { headers: apiHeaders() });
        const job = await res.json();
        setStitchStatus(job.status);
        if (job.status === "complete" || job.status === "failed") {
          clearInterval(interval);
          if (job.status === "complete") {
            toast({ title: "Panorama stitching complete!", description: "Stitched panorama added to photo library." });
            setShowStitchModal(false);
          }
        }
      } catch {
        clearInterval(interval);
      }
    }, 2000);
  };

  const handleDemoSync = () => {
    setDemoSyncing(true);
    setTimeout(() => {
      setDemoSyncing(false);
      setDemoActive(true);
    }, 1800);
  };

  // Map DB photos to display format, then merge Multivista demo photos when active
  const dbPhotos = libraryPhotos.map(p => ({
    id: p.id,
    url: p.fileUrl,
    building: p.building ?? "Site",
    wing: p.wing ?? "",
    status: p.analysisStatus,
    isPano: p.isPanorama,
    filename: p.originalFilename,
    isDemo: false,
  }));

  const allPhotos = demoActive
    ? [
        ...dbPhotos,
        ...MULTIVISTA_DEMO_PHOTOS.map(p => ({
          id: p.id,
          url: p.url,
          building: p.building,
          wing: p.wing,
          status: p.status,
          isPano: p.isPano,
          filename: p.filename,
          isDemo: true,
          captureDate: p.captureDate,
          mvJobId: p.mvJobId,
        })),
      ]
    : dbPhotos;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Photo Library</h1>
          <p className="text-muted-foreground mt-1">Upload and manage progress photography. Supports standard images and panoramas with auto-stitching.</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {!demoActive ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleDemoSync}
              disabled={demoSyncing}
              className="border-orange-500/40 text-orange-400 hover:bg-orange-500/10 font-mono"
            >
              {demoSyncing ? (
                <><RefreshCw className="w-3.5 h-3.5 mr-2 animate-spin" /> Syncing Multivista…</>
              ) : (
                <><Camera className="w-3.5 h-3.5 mr-2" /> Load Multivista Demo</>
              )}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setDemoActive(false); setSelectedPhotos(new Set()); }}
              className="border-border text-muted-foreground hover:bg-muted/20 font-mono text-xs"
            >
              <X className="w-3 h-3 mr-1" /> Clear Demo
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAiAssist(true)}
            className="border-primary/30 text-primary hover:bg-primary/10"
          >
            <Bot className="w-4 h-4 mr-2" /> AI Guide
          </Button>
          <Button onClick={() => setShowUploadModal(true)} className="bg-primary text-primary-foreground font-bold tracking-wide">
            <Upload className="w-4 h-4 mr-2" /> UPLOAD BATCH
          </Button>
        </div>
      </div>

      {/* Multivista integration banner */}
      {demoActive && (
        <div className="rounded-xl border border-orange-500/30 bg-orange-500/5 p-4">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            {/* Multivista brand mark */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-500/30 flex items-center justify-center">
                <Camera className="w-5 h-5 text-orange-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-orange-400 tracking-wide">MULTIVISTA</span>
                  <Badge className="text-[9px] bg-green-500/20 text-green-400 border-green-500/30 font-mono">
                    <Wifi className="w-2.5 h-2.5 mr-1" /> LIVE SYNC
                  </Badge>
                </div>
                <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                  Sovereign 144 Decommissioning Site · Capture runs 2026-06-11 → 2026-06-15
                </p>
              </div>
            </div>

            {/* Stats strip */}
            <div className="flex gap-5 flex-wrap sm:ml-auto">
              {[
                { icon: ImageIcon, label: "Photos imported", value: "12" },
                { icon: Layers, label: "Panoramas", value: "3" },
                { icon: Building2, label: "Buildings covered", value: "5" },
                { icon: Clock, label: "Last sync", value: "Just now" },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label} className="text-center">
                  <div className="flex items-center gap-1 justify-center text-orange-400/70 mb-0.5">
                    <Icon className="w-3 h-3" />
                    <span className="text-[9px] font-mono uppercase tracking-wide">{label}</span>
                  </div>
                  <p className="text-base font-bold font-mono text-orange-400">{value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Crew manifest */}
          <div className="mt-3 pt-3 border-t border-orange-500/20 grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { job: "MV-2026-0615-A", crew: "Crew Alpha", area: "Reactor Bldg", photos: 3, date: "Jun 15" },
              { job: "MV-2026-0614-B", crew: "Crew Beta",  area: "Turbine Hall", photos: 3, date: "Jun 14" },
              { job: "MV-2026-0613-C", crew: "Crew Gamma", area: "RW Building",  photos: 2, date: "Jun 13" },
              { job: "MV-2026-0612-D", crew: "Crew Delta", area: "Admin Bldg",   photos: 2, date: "Jun 12" },
              { job: "MV-2026-0611-E", crew: "Crew Epsilon",area: "Perimeter",   photos: 2, date: "Jun 11" },
            ].map(({ job, crew, area, photos, date }) => (
              <div key={job} className="bg-orange-500/5 border border-orange-500/15 rounded-lg p-2">
                <div className="flex items-center gap-1 mb-0.5">
                  <MapPin className="w-2.5 h-2.5 text-orange-400/60 shrink-0" />
                  <span className="text-[10px] font-bold text-foreground/80 truncate">{area}</span>
                </div>
                <p className="text-[9px] text-muted-foreground font-mono">{crew}</p>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[9px] text-orange-400/70">{photos} photos</span>
                  <span className="text-[9px] text-muted-foreground/60">{date}</span>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[10px] text-muted-foreground/50 font-mono mt-2">
            Demo mode — photos are illustrative placeholders for the Multivista integration flow. In production,
            images are pulled via the Multivista REST API and stored in object storage.{" "}
            <a href="https://www.multivista.com" target="_blank" rel="noopener noreferrer" className="text-orange-400/60 hover:text-orange-400 inline-flex items-center gap-0.5">
              multivista.com <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </p>
        </div>
      )}

      {/* PQE Enclave seal status nudge ─────────────────────────────────────── */}
      {sealWarning && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-sm font-bold text-amber-400 leading-tight">Anchor photos to protect IP</p>
              <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                This project&apos;s enclave is not yet sealed — photos are leaving without a PQPP-CR provenance receipt.
              </p>
            </div>
          </div>
          <div className="sm:ml-auto flex items-center gap-2 flex-wrap">
            <Badge className="text-[9px] bg-amber-500/10 text-amber-400 border-amber-500/30 font-mono uppercase">
              <Lock className="w-2.5 h-2.5 mr-1" /> Unsealed
            </Badge>
            <Button
              size="sm"
              variant="outline"
              className="border-amber-500/40 text-amber-400 hover:bg-amber-500/10 text-xs font-mono h-7"
              onClick={() => window.location.href = `/projects/${projectId}/enclave`}
            >
              <ShieldCheck className="w-3 h-3 mr-1.5" /> Seal Enclave
            </Button>
          </div>
        </div>
      )}

      {/* PQE sealed confirmation badge */}
      {enclaveSealed && (
        <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3 flex items-center gap-3">
          <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
          <p className="text-xs text-cyan-300/80 font-mono">
            Enclave sealed — PQPP-CR retrieval receipt issued for this batch (GP-#1758, FIPS 203/204).
          </p>
          <Badge className="ml-auto text-[9px] bg-cyan-500/15 text-cyan-400 border-cyan-500/30 font-mono shrink-0">
            PQC-PROTECTED
          </Badge>
        </div>
      )}

      {/* Stats bar */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Photos", value: allPhotos.length, icon: ImageIcon, color: "text-primary" },
          { label: "Panoramas", value: allPhotos.filter(p => p.isPano).length, icon: Layers, color: "text-purple-400" },
          { label: "Analyzed", value: allPhotos.filter(p => p.status === "analyzed").length, icon: CheckCircle, color: "text-green-400" },
        ].map(stat => (
          <div key={stat.label} className="glass-panel rounded-xl p-4 border border-border/50">
            <div className="flex items-center gap-2 mb-1">
              <stat.icon className={`w-4 h-4 ${stat.color}`} />
              <p className="text-xs font-mono text-muted-foreground uppercase">{stat.label}</p>
            </div>
            <p className="text-2xl font-mono font-bold text-foreground">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Regulatory Context — always-on compliance backdrop */}
      <RegContextPanel
        pageContext="photos"
        title="Photo Evidence — Regulatory Requirements"
      />

      {/* View controls */}
      <div className="flex gap-4 items-center bg-card p-2 rounded-xl border border-border">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search photos by area, building, or wing..." className="pl-9 bg-transparent border-none focus-visible:ring-0" />
        </div>
        <div className="h-6 w-px bg-border" />
        <Button variant="ghost" size="sm" className="text-muted-foreground"><Filter className="w-4 h-4 mr-2" /> Filter</Button>
        {selectedPhotos.size === 2 && (
          <Button
            size="sm"
            onClick={() => setShowCompareModal(true)}
            className="bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30"
          >
            <GitCompare className="w-4 h-4 mr-2" /> Compare 2 Photos
          </Button>
        )}
        {selectedPhotos.size >= 2 && allPhotos.filter(p => selectedPhotos.has(p.id) && p.isPano).length >= 2 && (
          <Button
            size="sm"
            onClick={() => setShowStitchModal(true)}
            className="bg-purple-500/20 text-purple-400 border border-purple-500/30 hover:bg-purple-500/30"
          >
            <GitMerge className="w-4 h-4 mr-2" /> Stitch {selectedPhotos.size} Panos
          </Button>
        )}
      </div>

      {/* Photo grid */}
      {libraryLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Loading photo library…</p>
        </div>
      ) : allPhotos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
          <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center">
            <ImageIcon className="w-8 h-8 text-muted-foreground/40" />
          </div>
          <p className="text-sm font-medium text-foreground">No photos yet</p>
          <p className="text-xs text-muted-foreground max-w-xs">Upload your first batch of site photos. Supports standard images, 360° panoramas, and panorama segments for auto-stitching.</p>
          <Button onClick={() => setShowUploadModal(true)} className="mt-2 bg-primary text-primary-foreground font-bold">
            <Upload className="w-4 h-4 mr-2" /> Upload First Photos
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {allPhotos.map(photo => (
            <div
              key={photo.id}
              onClick={() => {
                setSelectedPhotos(prev => {
                  const next = new Set(prev);
                  if (next.has(photo.id)) {
                    next.delete(photo.id);
                  } else if (next.size < 2) {
                    next.add(photo.id);
                  } else {
                    toast({ title: "2 photos already selected", description: "Deselect one first to pick a different photo.", variant: "destructive" });
                  }
                  return next;
                });
              }}
              className={`group relative rounded-xl overflow-hidden bg-card border aspect-square cursor-pointer transition-all duration-200 ${
                selectedPhotos.has(photo.id)
                  ? "border-primary ring-2 ring-primary/30"
                  : "border-border hover:border-primary/50"
              }`}
            >
              <img
                src={photo.url}
                alt={photo.filename ?? "Site photo"}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-80 group-hover:opacity-100"
                onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-3 flex flex-col justify-end">
                <p className="font-bold text-xs text-white">{photo.building}</p>
                <p className="text-xs text-muted-foreground">{photo.wing}</p>
                <div className="flex gap-1 mt-1 flex-wrap">
                  <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-white hover:bg-white/10">
                    <Eye className="w-3 h-3 mr-1" /> View
                  </Button>
                  <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-white hover:bg-white/10">
                    <Zap className="w-3 h-3 mr-1" /> Analyze
                  </Button>
                  {photo.id > 0 && (
                    <Button
                      size="sm" variant="ghost"
                      className="h-6 px-2 text-xs text-cyan-400 hover:bg-cyan-500/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        window.location.href = `/projects/${projectId}/marssim?tab=marsame&photoId=${photo.id}`;
                      }}
                    >
                      <ClipboardList className="w-3 h-3 mr-1" /> MARSAME Inventory
                    </Button>
                  )}
                </div>
              </div>
              <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
                {"isDemo" in photo && photo.isDemo && (
                  <Badge className="bg-orange-500/20 text-orange-400 border-orange-500/30 text-[9px] font-bold">MV</Badge>
                )}
                {photo.isPano && <Badge className="bg-purple-500/20 text-purple-400 border-purple-500/30 text-[10px]">360°</Badge>}
                {photo.status === "analyzed" ? (
                  <Badge className="bg-primary/20 text-primary border-primary/30 text-[10px]"><CheckCircle className="w-2.5 h-2.5 mr-1" /> OK</Badge>
                ) : (
                  <Badge variant="secondary" className="bg-background/80 backdrop-blur text-[10px]">Pending</Badge>
                )}
              </div>
              {selectedPhotos.has(photo.id) && (
                <div className="absolute top-2 left-2 flex items-center gap-1">
                  <div className="w-5 h-5 bg-primary rounded-full flex items-center justify-center shadow-lg shadow-primary/30">
                    <CheckCircle className="w-3 h-3 text-primary-foreground" />
                  </div>
                  <span className="text-[9px] font-mono bg-black/70 text-primary px-1.5 py-0.5 rounded-full">
                    {Array.from(selectedPhotos).indexOf(photo.id) === 0 ? "A" : "B"}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Upload Modal */}
      <Dialog open={showUploadModal} onOpenChange={setShowUploadModal}>
        <DialogContent className="max-w-2xl bg-[#0d1424] border border-border">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="font-display text-xl flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
                  <Upload className="w-4 h-4 text-primary" />
                </div>
                Upload Photos
              </DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-primary"
                onClick={() => setShowAiAssist(true)}
              >
                <Bot className="w-5 h-5" />
              </Button>
            </div>
          </DialogHeader>

          <div className="space-y-5 mt-2">
            {/* Photo type selector */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { value: "standard", label: "Standard Photos", icon: ImageIcon, desc: "Individual construction photos" },
                { value: "panorama_360", label: "Full 360° Pano", icon: Maximize2, desc: "Single equirectangular panorama" },
                { value: "panorama_segment", label: "Pano Segments", icon: Layers, desc: "Multiple segments to auto-stitch" },
              ].map(type => (
                <button
                  key={type.value}
                  onClick={() => setUploadType(type.value as typeof uploadType)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    uploadType === type.value
                      ? "border-primary bg-primary/10"
                      : "border-border bg-card hover:border-border/80"
                  }`}
                >
                  <type.icon className={`w-5 h-5 mb-2 ${uploadType === type.value ? "text-primary" : "text-muted-foreground"}`} />
                  <p className={`text-sm font-bold ${uploadType === type.value ? "text-primary" : "text-foreground"}`}>{type.label}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{type.desc}</p>
                </button>
              ))}
            </div>

            {uploadType === "panorama_segment" && (
              <div className="flex items-start gap-3 p-3 bg-purple-500/10 border border-purple-500/20 rounded-lg">
                <Layers className="w-4 h-4 text-purple-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-purple-400">Auto-Stitch Mode</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Upload 2–12 overlapping panorama segments. The system will automatically detect overlap and stitch them into a full 360° panorama with ~10° overlap compensation.</p>
                </div>
              </div>
            )}

            {/* Location metadata */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase">Building</Label>
                <Input value={building} onChange={e => setBuilding(e.target.value)} placeholder="e.g., Building 1" className="bg-background/50 border-border" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase">Wing / Area</Label>
                <Input value={wing} onChange={e => setWing(e.target.value)} placeholder="e.g., Wing A, Core" className="bg-background/50 border-border" />
              </div>
            </div>

            {/* Drop zone */}
            <div
              onDrop={handleDrop}
              onDragOver={e => e.preventDefault()}
              className="border-2 border-dashed border-primary/30 rounded-xl p-8 text-center bg-primary/5 hover:bg-primary/10 hover:border-primary/50 transition-all cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-3">
                <Upload className="w-7 h-7 text-primary" />
              </div>
              <p className="font-bold text-foreground mb-1">Drop photos here or click to browse</p>
              <p className="text-sm text-muted-foreground">JPEG, PNG, TIFF — up to 50MB per file</p>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                multiple
                accept="image/*"
                onChange={e => handleFileSelect(e.target.files)}
              />
            </div>

            {/* File list with progress */}
            {uploadFiles.length > 0 && (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {uploadFiles.map((f, i) => (
                  <div key={i} className="flex items-center gap-3 p-3 bg-card rounded-lg border border-border">
                    <div className="w-8 h-8 rounded bg-primary/10 flex items-center justify-center shrink-0">
                      <ImageIcon className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{f.file.name}</p>
                      <p className="text-[10px] text-muted-foreground">{(f.file.size / 1024 / 1024).toFixed(1)} MB</p>
                      {f.status === "uploading" && <Progress value={f.progress} className="h-1 mt-1" />}
                    </div>
                    <div className="shrink-0">
                      {f.status === "pending" && <Badge variant="secondary" className="text-[10px]">Ready</Badge>}
                      {f.status === "uploading" && <Badge className="bg-primary/20 text-primary border-primary/30 text-[10px]">{f.progress}%</Badge>}
                      {f.status === "complete" && <Badge className="bg-green-500/20 text-green-400 border-green-500/30 text-[10px]"><CheckCircle className="w-2.5 h-2.5 mr-1" /> Done</Badge>}
                      {f.status === "error" && <Badge className="bg-destructive/20 text-destructive border-destructive/30 text-[10px]"><AlertTriangle className="w-2.5 h-2.5 mr-1" /> Error</Badge>}
                    </div>
                    {f.status === "pending" && (
                      <button onClick={() => setUploadFiles(prev => prev.filter((_, j) => j !== i))}>
                        <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowUploadModal(false)} className="flex-1 border-border">Cancel</Button>
              <Button
                onClick={handleUploadAll}
                disabled={isUploading || uploadFiles.filter(f => f.status === "pending").length === 0}
                className="flex-1 bg-primary text-primary-foreground font-bold"
              >
                {isUploading ? (
                  <><div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin mr-2" /> Uploading...</>
                ) : (
                  <><Upload className="w-4 h-4 mr-2" /> Upload {uploadFiles.filter(f => f.status === "pending").length} Files</>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Stitch Modal */}
      <Dialog open={showStitchModal} onOpenChange={setShowStitchModal}>
        <DialogContent className="bg-[#0d1424] border border-border max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-3">
              <GitMerge className="w-5 h-5 text-purple-400" />
              Stitch Panorama Segments
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <p className="text-sm text-muted-foreground">
              Stitching {selectedPhotos.size} panorama segments using equirectangular overlap detection with ~16.7% overlap compensation between 60° segments.
            </p>

            {stitchStatus === "idle" && (
              <Button onClick={handleStitchRequest} className="w-full bg-purple-500 hover:bg-purple-600 text-white font-bold">
                <GitMerge className="w-4 h-4 mr-2" /> Start Stitching
              </Button>
            )}

            {stitchStatus === "queued" || stitchStatus === "stitching" ? (
              <div className="text-center py-6 space-y-3">
                <div className="w-12 h-12 rounded-full border-2 border-purple-500 border-t-transparent animate-spin mx-auto" />
                <p className="text-sm font-mono text-purple-400 animate-pulse">STITCHING PANORAMA...</p>
                <p className="text-xs text-muted-foreground">Job ID: {stitchJobId}</p>
              </div>
            ) : null}

            {stitchStatus === "complete" && (
              <div className="text-center py-4">
                <CheckCircle className="w-12 h-12 text-green-400 mx-auto mb-2" />
                <p className="text-sm font-bold text-green-400">Panorama stitched successfully!</p>
              </div>
            )}

            {stitchStatus === "failed" && (
              <div className="text-center py-4">
                <AlertTriangle className="w-12 h-12 text-destructive mx-auto mb-2" />
                <p className="text-sm text-destructive">Stitching failed. Check photo compatibility.</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Photo Compare Modal */}
      {showCompareModal && selectedPhotos.size === 2 && (() => {
        const [idA, idB] = Array.from(selectedPhotos);
        const pA = allPhotos.find(p => p.id === idA);
        const pB = allPhotos.find(p => p.id === idB);
        if (!pA || !pB) return null;
        const toComparePhoto = (p: typeof pA): ComparePhoto => ({
          id: p.id,
          url: p.url,
          building: p.building,
          wing: p.wing,
          status: p.status,
          isPanorama: p.isPano,
        });
        return (
          <PhotoCompareModal
            open={showCompareModal}
            onClose={() => { setShowCompareModal(false); setSelectedPhotos(new Set()); }}
            photoA={toComparePhoto(pA)}
            photoB={toComparePhoto(pB)}
          />
        );
      })()}

      {/* AI Assist */}
      <AiAssistModal
        open={showAiAssist}
        onClose={() => setShowAiAssist(false)}
        context="upload"
        contextLabel="Photo Upload"
      />
    </div>
  );
}
