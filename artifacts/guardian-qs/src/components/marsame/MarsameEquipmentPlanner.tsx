import { useEffect, useMemo, useState } from "react";
import {
  Truck, Wrench, Armchair, CircleDot, Package, Plus, Trash2,
  ClipboardList, FileCheck, AlertTriangle, Info, Download, Scale,
  Camera, Bot, Loader2, CheckCircle2, XCircle, Drill, Beaker, Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getApiBase, apiHeaders } from "@/lib/api";
import { openPrintReport } from "@/lib/print-report";

const API_BASE = getApiBase();

// ── MARSAME item template catalog ───────────────────────────────────────────
// Templates provide a realistic starting surface-area / accessibility estimate
// so planners are not asked to hand-compute geometry for every item. All
// numbers are planning estimates only (NUREG-1575 Supp. 1 "MARSAME" general
// methodology) — actual survey design must be finalized by the site RSO/HP.
type TemplateKey =
  | "bulldozer" | "excavator" | "forklift" | "pickup_truck" | "tire"
  | "hand_tool" | "table_4x6" | "drum_55gal" | "duct_segment" | "scrap_metal" | "custom";

interface ItemTemplate {
  key: TemplateKey;
  label: string;
  icon: any;
  category: "Heavy Mobile Equipment" | "Vehicles" | "Tires / Elastomer" | "Furniture" | "Containers" | "Piping / Ductwork" | "Tools / Small Metal" | "Custom";
  defaultMaterial: string;
  // Estimated total surface area to survey (accessible + inaccessible), cm^2
  estAreaCm2: number;
  // Fraction of surface area that is NOT directly accessible for scan/smear
  // (engine internals, tire carcass interior, table underside joints, etc.)
  inaccessibleFraction: number;
  volumetricConcern: boolean; // e.g. rubber/porous materials can absorb contamination
  note: string;
}

const ITEM_TEMPLATES: ItemTemplate[] = [
  {
    key: "bulldozer", label: "Bulldozer / Heavy Dozer", icon: Truck,
    category: "Heavy Mobile Equipment", defaultMaterial: "Steel / rubber track pads / hydraulic fluid",
    estAreaCm2: 4_200_000, inaccessibleFraction: 0.35, volumetricConcern: true,
    note: "Undercarriage, track links, and engine bay are largely inaccessible without teardown — treat as biased/judgmental survey points, not random grid.",
  },
  {
    key: "excavator", label: "Excavator", icon: Truck,
    category: "Heavy Mobile Equipment", defaultMaterial: "Steel / hydraulic fluid",
    estAreaCm2: 3_600_000, inaccessibleFraction: 0.3, volumetricConcern: true,
    note: "Bucket teeth, boom pin joints, and hydraulic lines require biased sampling — soil/sediment ingress is a common contamination pathway.",
  },
  {
    key: "forklift", label: "Forklift", icon: Truck,
    category: "Heavy Mobile Equipment", defaultMaterial: "Steel / rubber tires",
    estAreaCm2: 950_000, inaccessibleFraction: 0.2, volumetricConcern: true,
    note: "Fork tines and mast channel are common contamination traps if used inside RCAs.",
  },
  {
    key: "pickup_truck", label: "Pickup Truck / Van", icon: Truck,
    category: "Vehicles", defaultMaterial: "Steel / paint / upholstery",
    estAreaCm2: 2_800_000, inaccessibleFraction: 0.25, volumetricConcern: true,
    note: "Bed liner, wheel wells, and cab carpet/upholstery are porous — treat separately from painted sheet metal.",
  },
  {
    key: "tire", label: "Tire (single, incl. wheel)", icon: CircleDot,
    category: "Tires / Elastomer", defaultMaterial: "Rubber / steel belt / wheel rim",
    estAreaCm2: 45_000, inaccessibleFraction: 0.4, volumetricConcern: true,
    note: "Rubber is porous and can absorb/retain contamination below the surface — surface smear alone may not be sufficient; consider volumetric screening guidance (NUREG-1575 Supp.1 App. B) if RCA history exists.",
  },
  {
    key: "hand_tool", label: "Hand Tool / Small Metal Item", icon: Wrench,
    category: "Tools / Small Metal", defaultMaterial: "Steel / aluminum",
    estAreaCm2: 900, inaccessibleFraction: 0.1, volumetricConcern: false,
    note: "Low mass, fully accessible — typically batch-surveyed by tray/tote rather than individually.",
  },
  {
    key: "table_4x6", label: 'Table (4\u2032\u00d76\u2032 work surface)', icon: Armchair,
    category: "Furniture", defaultMaterial: "Laminate top / steel or wood frame",
    estAreaCm2: 55_000, inaccessibleFraction: 0.15, volumetricConcern: false,
    note: "Underside frame joints and leg welds are the typical biased-smear points; tabletop itself is fully accessible.",
  },
  {
    key: "drum_55gal", label: "55-gal Drum / Container", icon: Package,
    category: "Containers", defaultMaterial: "Steel or poly",
    estAreaCm2: 65_000, inaccessibleFraction: 0.3, volumetricConcern: true,
    note: "Interior surface and former contents matter — verify empty/rinsed status before release survey.",
  },
  {
    key: "duct_segment", label: "Duct / Pipe Segment (per 3 m)", icon: Package,
    category: "Piping / Ductwork", defaultMaterial: "Galvanized steel / PVC",
    estAreaCm2: 120_000, inaccessibleFraction: 0.6, volumetricConcern: true,
    note: "Interior bore is largely inaccessible without cutting/scoping — internal survey typically requires cut sections or a swipe-on-a-rod method; document access method used.",
  },
  {
    key: "scrap_metal", label: "Scrap Metal (per estimated batch)", icon: Package,
    category: "Tools / Small Metal", defaultMaterial: "Mixed ferrous/non-ferrous",
    estAreaCm2: 40_000, inaccessibleFraction: 0.2, volumetricConcern: false,
    note: "Irregular geometry — batch survey by container/tote with representative sampling, not per-piece.",
  },
  {
    key: "custom", label: "Custom Item…", icon: Plus,
    category: "Custom", defaultMaterial: "",
    estAreaCm2: 10_000, inaccessibleFraction: 0.15, volumetricConcern: false,
    note: "Enter your own surface-area estimate and material below.",
  },
];

type Categorization = "non_impacted" | "impacted_class1" | "impacted_class2" | "impacted_class3";

const CATEGORIZATION_META: Record<Categorization, { label: string; color: string; scanFraction: number; minSmears: number }> = {
  non_impacted: { label: "Non-Impacted (no radiological history)", color: "text-green-400 border-green-500/30 bg-green-500/10", scanFraction: 0, minSmears: 0 },
  impacted_class1: { label: "Impacted — Class 1 (highest potential, was in RCA / suspect contact)", color: "text-red-400 border-red-500/30 bg-red-500/10", scanFraction: 1.0, minSmears: 7 },
  impacted_class2: { label: "Impacted — Class 2 (adjacent / intermittent contact)", color: "text-orange-400 border-orange-500/30 bg-orange-500/10", scanFraction: 0.25, minSmears: 5 },
  impacted_class3: { label: "Impacted — Class 3 (low potential, judgmental)", color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10", scanFraction: 0, minSmears: 4 },
};

const GRID_SPACING_CM2 = 10_000; // 1 smear per ~1 m^2 of accessible area, MARSAME judgmental default

// ── Deep core / borehole isotope lab panel ──────────────────────────────────
// Common actinide/fission-product analytes requested from a lab for a deep
// tubular core sampler (direct-push or auger, sampling at any depth down to
// the equipment's rated reach). This is a lab-request checklist, not a field
// screening tool — none of these isotopes are field-detectable and all
// require radiochemical separation + alpha spec, LSC, or ICP-MS at the lab.
// Full site isotope ontology lives in the Isotopes of Concern list on the
// Land/Soil Survey Planner tab and kojie-tools ontology — this is a working
// subset for borehole lab requests, not the complete list.
interface CoreIsotope {
  id: string;
  label: string;
  category: "Uranium" | "Transuranic" | "Fission/Activation Product" | "Thorium Series";
}

const CORE_ISOTOPES: CoreIsotope[] = [
  { id: "U-234", label: "Uranium-234 (U-234)", category: "Uranium" },
  { id: "U-235", label: "Uranium-235 (U-235)", category: "Uranium" },
  { id: "U-238", label: "Uranium-238 (U-238)", category: "Uranium" },
  { id: "Tc-99", label: "Technetium-99 (Tc-99)", category: "Fission/Activation Product" },
  { id: "Am-241", label: "Americium-241 (Am-241)", category: "Transuranic" },
  { id: "Pu-238", label: "Plutonium-238 (Pu-238)", category: "Transuranic" },
  { id: "Pu-239", label: "Plutonium-239 (Pu-239)", category: "Transuranic" },
  { id: "Pu-240", label: "Plutonium-240 (Pu-240)", category: "Transuranic" },
  { id: "Th-232", label: "Thorium-232 (Th-232)", category: "Thorium Series" },
];

const MAX_RATED_DEPTH_FT = 16; // rated reach of the tubular deep-core sampler

interface CoreSample {
  id: string;
  boreholeId: string;
  depthFt: number;
  sampleId: string;
  isotopes: string[];
  notes: string;
}

interface CartItem {
  id: string;
  templateKey: TemplateKey;
  label: string;
  material: string;
  qty: number;
  areaCm2: number;
  inaccessibleFraction: number;
  volumetricConcern: boolean;
  categorization: Categorization;
  note: string;
}

let nextId = 1;

// ── AI photo → inventory bridge types ───────────────────────────────────────
interface ProjectPhoto {
  id: number;
  url: string;
  filename?: string;
  building?: string;
  wing?: string;
}

interface AiInventoryItem {
  label: string;
  templateKeyGuess: TemplateKey | null;
  qty: number;
  material: string;
  estLengthCm: number | null;
  estWidthCm: number | null;
  estHeightCm: number | null;
  confidence: number;
  note: string;
}

interface StagedItem extends AiInventoryItem {
  stagedId: string;
  categorization: Categorization;
  dismissed: boolean;
}

export default function MarsameEquipmentPlanner({ projectId, initialPhotoId }: { projectId?: number; initialPhotoId?: number | null } = {}) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [pendingTemplate, setPendingTemplate] = useState<TemplateKey>("bulldozer");
  const [pendingLabel, setPendingLabel] = useState("");
  const [pendingMaterial, setPendingMaterial] = useState("");
  const [pendingArea, setPendingArea] = useState<number | "">("");
  const [pendingQty, setPendingQty] = useState(1);
  const [pendingCategorization, setPendingCategorization] = useState<Categorization>("impacted_class1");

  // Borehole / deep core sample log state
  const [coreSamples, setCoreSamples] = useState<CoreSample[]>([]);
  const [pendingBoreholeId, setPendingBoreholeId] = useState("BH-1");
  const [pendingDepthFt, setPendingDepthFt] = useState<number | "">(0);
  const [pendingSampleId, setPendingSampleId] = useState("");
  const [pendingIsotopes, setPendingIsotopes] = useState<Set<string>>(new Set(["U-238", "Tc-99", "Am-241", "Pu-239", "Th-232"]));
  const [pendingCoreNotes, setPendingCoreNotes] = useState("");

  // AI photo → inventory bridge state
  const [projectPhotos, setProjectPhotos] = useState<ProjectPhoto[]>([]);
  const [selectedPhotoId, setSelectedPhotoId] = useState<number | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractMeta, setExtractMeta] = useState<{ agentUsed: string; confidence: number; flags: string[] } | null>(null);
  const [stagedItems, setStagedItems] = useState<StagedItem[]>([]);

  useEffect(() => {
    if (!projectId) return;
    fetch(`${API_BASE}/api/projects/${projectId}/photos`, { headers: apiHeaders() })
      .then(r => (r.ok ? r.json() : []))
      .then((data: any) => {
        const rawList: any[] = Array.isArray(data) ? data : (data.photos ?? []);
        const photos: ProjectPhoto[] = rawList.map(p => ({
          id: p.id, url: p.url ?? p.fileUrl ?? p.objectPath, filename: p.filename, building: p.building, wing: p.wing,
        })).filter(p => p.url);
        setProjectPhotos(photos);
        if (initialPhotoId && photos.some(p => p.id === initialPhotoId)) {
          setSelectedPhotoId(initialPhotoId);
        } else if (photos.length > 0) {
          setSelectedPhotoId(photos[0].id);
        }
      })
      .catch(() => setProjectPhotos([]));
  }, [projectId, initialPhotoId]);

  async function runExtraction() {
    if (!selectedPhotoId) return;
    setExtracting(true);
    setExtractError(null);
    setExtractMeta(null);
    try {
      const res = await fetch(`${API_BASE}/api/photos/${selectedPhotoId}/extract-inventory`, {
        method: "POST",
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error(`Extraction request failed (${res.status})`);
      const result = await res.json();
      if (!result.items || result.items.length === 0) {
        setExtractError(result.agentUsed?.includes("failed") || result.agentUsed?.includes("no API key")
          ? `AI extraction unavailable (${result.agentUsed}).`
          : "No MARSAME-relevant items detected in this photo.");
      }
      setExtractMeta({ agentUsed: result.agentUsed, confidence: result.confidence, flags: result.flags ?? [] });
      const staged: StagedItem[] = (result.items ?? []).map((it: AiInventoryItem) => ({
        ...it,
        stagedId: `ai-${nextId++}`,
        categorization: "impacted_class1",
        dismissed: false,
      }));
      setStagedItems(staged);
    } catch (err: any) {
      setExtractError(err?.message ?? "Extraction failed.");
    } finally {
      setExtracting(false);
    }
  }

  function confirmStagedItem(stagedId: string) {
    const staged = stagedItems.find(s => s.stagedId === stagedId);
    if (!staged) return;
    const key = staged.templateKeyGuess ?? "custom";
    const tpl = ITEM_TEMPLATES.find(t => t.key === key) ?? ITEM_TEMPLATES.find(t => t.key === "custom")!;
    // Prefer AI-estimated dimensions (converted to a footprint-style area) when present;
    // otherwise fall back to the template's planning-estimate surface area.
    const area = staged.estLengthCm && staged.estWidthCm
      ? 2 * (staged.estLengthCm * staged.estWidthCm + (staged.estHeightCm ?? staged.estLengthCm) * (staged.estLengthCm + staged.estWidthCm))
      : tpl.estAreaCm2;
    const item: CartItem = {
      id: `item-${nextId++}`,
      templateKey: key,
      label: staged.label,
      material: staged.material && staged.material !== "unknown" ? staged.material : tpl.defaultMaterial,
      qty: Math.max(1, staged.qty),
      areaCm2: Math.round(area),
      inaccessibleFraction: tpl.inaccessibleFraction,
      volumetricConcern: tpl.volumetricConcern,
      categorization: staged.categorization,
      note: `${tpl.note} [AI-detected from photo, confidence ${(staged.confidence * 100).toFixed(0)}%${staged.note ? " — " + staged.note : ""}]`,
    };
    setCart(prev => [...prev, item]);
    setStagedItems(prev => prev.filter(s => s.stagedId !== stagedId));
  }

  function dismissStagedItem(stagedId: string) {
    setStagedItems(prev => prev.filter(s => s.stagedId !== stagedId));
  }

  const template = ITEM_TEMPLATES.find(t => t.key === pendingTemplate)!;

  function addItem() {
    const area = pendingArea === "" ? template.estAreaCm2 : Number(pendingArea);
    const item: CartItem = {
      id: `item-${nextId++}`,
      templateKey: template.key,
      label: pendingLabel.trim() || template.label,
      material: pendingMaterial.trim() || template.defaultMaterial,
      qty: Math.max(1, pendingQty),
      areaCm2: area,
      inaccessibleFraction: template.inaccessibleFraction,
      volumetricConcern: template.volumetricConcern,
      categorization: pendingCategorization,
      note: template.note,
    };
    setCart(prev => [...prev, item]);
    setPendingLabel("");
    setPendingMaterial("");
    setPendingArea("");
    setPendingQty(1);
  }

  function removeItem(id: string) {
    setCart(prev => prev.filter(i => i.id !== id));
  }

  function toggleIsotope(id: string) {
    setPendingIsotopes(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function addCoreSample() {
    if (pendingDepthFt === "" || pendingIsotopes.size === 0) return;
    const sample: CoreSample = {
      id: `core-${nextId++}`,
      boreholeId: pendingBoreholeId.trim() || "BH-1",
      depthFt: Number(pendingDepthFt),
      sampleId: pendingSampleId.trim() || `${pendingBoreholeId.trim() || "BH-1"}-${Number(pendingDepthFt)}FT`,
      isotopes: Array.from(pendingIsotopes),
      notes: pendingCoreNotes.trim(),
    };
    setCoreSamples(prev => [...prev, sample].sort((a, b) =>
      a.boreholeId === b.boreholeId ? a.depthFt - b.depthFt : a.boreholeId.localeCompare(b.boreholeId)
    ));
    setPendingSampleId("");
    setPendingCoreNotes("");
  }

  function removeCoreSample(id: string) {
    setCoreSamples(prev => prev.filter(s => s.id !== id));
  }

  const coreBoreholeIds = useMemo(() => Array.from(new Set(coreSamples.map(s => s.boreholeId))), [coreSamples]);
  const coreOverDepth = coreSamples.filter(s => s.depthFt > MAX_RATED_DEPTH_FT);
  const coreIsotopeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    coreSamples.forEach(s => s.isotopes.forEach(iso => counts.set(iso, (counts.get(iso) ?? 0) + 1)));
    return counts;
  }, [coreSamples]);

  function handlePrintCoreLog() {
    const rowsHtml = coreSamples.map(s => `
      <tr>
        <td>${s.boreholeId}</td>
        <td style="text-align:right${s.depthFt > MAX_RATED_DEPTH_FT ? ';color:#b45309;font-weight:bold' : ''}">${s.depthFt}</td>
        <td>${s.sampleId}</td>
        <td>${s.isotopes.join(", ")}</td>
        <td>${s.notes || "—"}</td>
      </tr>`).join("");
    const labHtml = CORE_ISOTOPES.filter(iso => coreIsotopeCounts.has(iso.id)).map(iso => `
      <tr><td>${iso.label}</td><td style="text-align:right">${coreIsotopeCounts.get(iso.id)}</td></tr>`).join("");
    openPrintReport("Borehole / Deep Core Log", `
      <div class="grid">
        <div class="stat"><div class="label">Samples Logged</div><div class="value">${coreSamples.length}</div></div>
        <div class="stat"><div class="label">Boreholes</div><div class="value">${coreBoreholeIds.length}</div></div>
        <div class="stat"><div class="label">Sampler Rated Depth</div><div class="value">${MAX_RATED_DEPTH_FT} ft</div></div>
        <div class="stat"><div class="label">Over-Depth Samples</div><div class="value ${coreOverDepth.length > 0 ? "warn" : "pass"}">${coreOverDepth.length}</div></div>
      </div>
      <h2>Core Sample Log</h2>
      <table><thead><tr><th>Borehole</th><th style="text-align:right">Depth (ft)</th><th>Sample ID</th><th>Isotope Panel</th><th>Notes</th></tr></thead>
      <tbody>${rowsHtml || `<tr><td colspan="5">No samples logged.</td></tr>`}</tbody></table>
      ${coreOverDepth.length > 0 ? `<p class="warn">⚠ ${coreOverDepth.length} sample(s) logged beyond the sampler's rated ${MAX_RATED_DEPTH_FT} ft reach: ${coreOverDepth.map(s => s.sampleId).join(", ")}. Confirm actual equipment used before submitting to the lab.</p>` : ""}
      <h2>Lab Request Summary (Chain-of-Custody Planning Aid)</h2>
      <table><thead><tr><th>Isotope</th><th style="text-align:right">Samples</th></tr></thead>
      <tbody>${labHtml || `<tr><td colspan="2">No isotopes selected.</td></tr>`}</tbody></table>
    `);
  }

  const rows = useMemo(() => cart.map(item => {
    const meta = CATEGORIZATION_META[item.categorization];
    const accessibleAreaEach = item.areaCm2 * (1 - item.inaccessibleFraction);
    const totalAccessibleArea = accessibleAreaEach * item.qty;
    const scanAreaCm2 = totalAccessibleArea * meta.scanFraction;
    // Smear count: greater of MARSAME minimum-n floor, or 1 per grid-spacing area
    // of accessible surface, plus 1 biased smear per unit at the least-accessible point.
    const gridSmears = meta.minSmears > 0 ? Math.ceil(totalAccessibleArea / GRID_SPACING_CM2) : 0;
    const smearCount = meta.minSmears === 0 ? 0 : Math.max(meta.minSmears, gridSmears) + (item.inaccessibleFraction > 0.2 ? item.qty : 0);
    return { item, meta, scanAreaCm2, smearCount, totalAccessibleArea };
  }), [cart]);

  const totals = useMemo(() => rows.reduce((acc, r) => ({
    scanAreaM2: acc.scanAreaM2 + r.scanAreaCm2 / 10_000,
    smears: acc.smears + r.smearCount,
    items: acc.items + r.item.qty,
  }), { scanAreaM2: 0, smears: 0, items: 0 }), [rows]);

  const volumetricFlags = rows.filter(r => r.item.volumetricConcern && r.item.categorization !== "non_impacted");

  function handlePrintInventory() {
    const rowsHtml = rows.map(({ item, meta, scanAreaCm2, smearCount }) => `
      <tr>
        <td>${item.label}</td>
        <td>${item.material || "—"}</td>
        <td>${meta.label.split(" (")[0]}</td>
        <td style="text-align:right">${item.qty}</td>
        <td style="text-align:right">${meta.scanFraction === 0 ? "—" : `${(meta.scanFraction * 100).toFixed(0)}% · ${(scanAreaCm2 / 10_000).toFixed(1)} m²`}</td>
        <td style="text-align:right">${smearCount || "—"}</td>
      </tr>`).join("");
    openPrintReport("MARSAME Release Survey Plan — Items", `
      <div class="grid">
        <div class="stat"><div class="label">Line Items</div><div class="value">${cart.length}</div></div>
        <div class="stat"><div class="label">Total Units</div><div class="value">${totals.items}</div></div>
        <div class="stat"><div class="label">Total Scan Area</div><div class="value">${totals.scanAreaM2.toFixed(1)} m²</div></div>
        <div class="stat"><div class="label">Total Smears Req'd</div><div class="value">${totals.smears}</div></div>
      </div>
      <h2>Release Survey Plan — Items (NUREG-1575 Supp. 1 / MARSAME)</h2>
      <table><thead><tr><th>Item</th><th>Material</th><th>Categorization</th><th style="text-align:right">Qty</th><th style="text-align:right">Scan Coverage</th><th style="text-align:right">Smears Req'd</th></tr></thead>
      <tbody>${rowsHtml || `<tr><td colspan="6">No items in plan.</td></tr>`}</tbody></table>
      ${volumetricFlags.length > 0 ? `<p class="warn">⚠ ${volumetricFlags.length} item(s) flagged for porous/volumetric material — surface smear alone may under-detect absorbed contamination: ${volumetricFlags.map(r => r.item.label).join(", ")}. See NUREG-1575 Supp. 1 App. B.</p>` : ""}
      <p style="font-size:9px;color:#666">Planning aid, not a certified release determination — final categorization and DCGL derivation must be reviewed by the site RSO/HP.</p>
    `);
  }

  return (
    <div className="space-y-5">
      {/* Honesty banner */}
      <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 px-4 py-3 flex items-start gap-2">
        <Info className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          <span className="text-cyan-400 font-bold">Planning aid, not a certified release determination.</span>{" "}
          This planner applies NUREG-1575 Supplement 1 (MARSAME) general survey-design logic — categorization,
          scan coverage, and minimum smear counts — to build a starting survey plan for equipment and materials.
          Final categorization (Historical Site Assessment), statistical test selection, and DCGL derivation must
          be reviewed and approved by the site RSO/HP before any item is released. Volumetric/porous-material
          contamination cannot be ruled out by surface smear alone.
        </p>
      </div>

      <Tabs defaultValue="inventory">
        <TabsList className="bg-background/50 border border-border">
          <TabsTrigger value="inventory" className="text-xs flex items-center gap-1.5">
            <ClipboardList className="w-3.5 h-3.5" /> Equipment / Materials Inventory
          </TabsTrigger>
          <TabsTrigger value="corelog" className="text-xs flex items-center gap-1.5">
            <Drill className="w-3.5 h-3.5" /> Borehole / Deep Core Log
          </TabsTrigger>
        </TabsList>

        <TabsContent value="inventory" className="space-y-5 mt-4">

      {/* AI photo → inventory bridge */}
      {projectId && (
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <Camera className="w-4 h-4 text-cyan-400" />
            <p className="text-sm font-bold text-foreground">Generate Inventory From Photo</p>
            <Badge className="text-[9px] bg-cyan-500/10 text-cyan-400 border-cyan-500/20">Single-model AI, unverified</Badge>
          </div>
          <p className="text-[10px] text-muted-foreground mb-3">
            Pick a project photo — the AI will identify equipment/materials and estimate quantities and dimensions.
            Nothing is added to the plan automatically; review each detected item below before confirming.
          </p>

          {projectPhotos.length === 0 ? (
            <p className="text-[11px] text-muted-foreground font-mono">No photos found for this project yet — upload photos in the Photos tab first.</p>
          ) : (
            <div className="flex flex-col md:flex-row gap-3 items-start md:items-end">
              <div className="flex-1 w-full">
                <Label className="text-[10px] font-mono text-muted-foreground uppercase">Project Photo</Label>
                <Select value={selectedPhotoId != null ? String(selectedPhotoId) : undefined} onValueChange={v => setSelectedPhotoId(Number(v))}>
                  <SelectTrigger className="bg-background/50 text-xs h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {projectPhotos.map(p => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.filename || `Photo #${p.id}`}{p.building ? ` — ${p.building}${p.wing ? "/" + p.wing : ""}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {selectedPhotoId != null && (
                <img
                  src={projectPhotos.find(p => p.id === selectedPhotoId)?.url}
                  alt="Selected"
                  className="w-16 h-16 rounded-lg object-cover border border-border shrink-0"
                  onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                />
              )}
              <Button size="sm" onClick={runExtraction} disabled={extracting || !selectedPhotoId}
                className="bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/30 text-xs h-9 shrink-0">
                {extracting ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Bot className="w-3.5 h-3.5 mr-1" />}
                {extracting ? "Analyzing…" : "Extract Inventory"}
              </Button>
            </div>
          )}

          {extractError && (
            <p className="text-[10px] text-orange-400 mt-2 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {extractError}</p>
          )}

          {extractMeta && (
            <p className="text-[9px] text-muted-foreground font-mono mt-2">
              Model: {extractMeta.agentUsed} · Overall confidence: {(extractMeta.confidence * 100).toFixed(0)}%
              {extractMeta.flags.length > 0 && ` · ${extractMeta.flags.join("; ")}`}
            </p>
          )}

          {stagedItems.length > 0 && (
            <div className="mt-4 space-y-2">
              <p className="text-[10px] font-mono uppercase text-muted-foreground">Detected items — review before adding</p>
              {stagedItems.map(s => (
                <div key={s.stagedId} className="border border-cyan-500/20 bg-cyan-500/5 rounded-lg p-3 flex flex-col md:flex-row md:items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-foreground">
                      {s.label} <span className="text-muted-foreground font-normal">× {s.qty}</span>
                      <Badge className="ml-2 text-[9px] bg-background/60 text-cyan-400 border-cyan-500/20">
                        {(s.confidence * 100).toFixed(0)}% confidence
                      </Badge>
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Material: {s.material || "unknown"}
                      {(s.estLengthCm || s.estWidthCm || s.estHeightCm) &&
                        ` · Est. dims: ${s.estLengthCm ?? "?"}×${s.estWidthCm ?? "?"}×${s.estHeightCm ?? "?"} cm`}
                      {s.templateKeyGuess ? ` · Template match: ${ITEM_TEMPLATES.find(t => t.key === s.templateKeyGuess)?.label}` : " · No template match — will import as Custom"}
                    </p>
                    {s.note && <p className="text-[10px] text-muted-foreground/80 italic mt-0.5">{s.note}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Select value={s.categorization} onValueChange={v => setStagedItems(prev => prev.map(x => x.stagedId === s.stagedId ? { ...x, categorization: v as Categorization } : x))}>
                      <SelectTrigger className="bg-background/50 text-[10px] h-8 w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {(Object.entries(CATEGORIZATION_META) as [Categorization, typeof CATEGORIZATION_META[Categorization]][]).map(([k, m]) => (
                          <SelectItem key={k} value={k} className="text-[10px]">{m.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <button onClick={() => confirmStagedItem(s.stagedId)} title="Confirm and add to plan" className="text-green-400 hover:text-green-300">
                      <CheckCircle2 className="w-5 h-5" />
                    </button>
                    <button onClick={() => dismissStagedItem(s.stagedId)} title="Dismiss" className="text-muted-foreground hover:text-red-400">
                      <XCircle className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Item builder */}
      <div className="bg-card border border-border rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <ClipboardList className="w-4 h-4 text-cyan-400" />
          <p className="text-sm font-bold text-foreground">Add Item to Release Survey Plan</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Item Template</Label>
            <Select value={pendingTemplate} onValueChange={(v) => setPendingTemplate(v as TemplateKey)}>
              <SelectTrigger className="bg-background/50 text-xs h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(
                  ITEM_TEMPLATES.reduce<Record<string, ItemTemplate[]>>((acc, t) => {
                    (acc[t.category] ||= []).push(t);
                    return acc;
                  }, {})
                ).map(([cat, items]) => (
                  <div key={cat}>
                    <div className="px-2 pt-1.5 pb-0.5 text-[9px] font-mono uppercase text-muted-foreground/70">{cat}</div>
                    {items.map(t => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}
                  </div>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Label (optional)</Label>
            <Input value={pendingLabel} onChange={e => setPendingLabel(e.target.value)} placeholder={template.label} className="bg-background/50 text-xs h-9" />
          </div>
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Material</Label>
            <Input value={pendingMaterial} onChange={e => setPendingMaterial(e.target.value)} placeholder={template.defaultMaterial} className="bg-background/50 text-xs h-9" />
          </div>
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Est. Surface Area (cm²)</Label>
            <Input type="number" value={pendingArea} onChange={e => setPendingArea(e.target.value === "" ? "" : Number(e.target.value))}
              placeholder={template.estAreaCm2.toLocaleString()} className="bg-background/50 text-xs h-9 font-mono" />
          </div>
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Quantity</Label>
            <Input type="number" min={1} value={pendingQty} onChange={e => setPendingQty(Math.max(1, Number(e.target.value)))} className="bg-background/50 text-xs h-9 font-mono" />
          </div>
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Categorization</Label>
            <Select value={pendingCategorization} onValueChange={(v) => setPendingCategorization(v as Categorization)}>
              <SelectTrigger className="bg-background/50 text-xs h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.entries(CATEGORIZATION_META) as [Categorization, typeof CATEGORIZATION_META[Categorization]][]).map(([k, m]) => (
                  <SelectItem key={k} value={k}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <p className="text-[10px] text-muted-foreground mt-3 italic">{template.note}</p>

        <Button size="sm" onClick={addItem} className="mt-3 bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/30 text-xs h-8">
          <Plus className="w-3.5 h-3.5 mr-1" /> Add to Plan
        </Button>
      </div>

      {/* Cart / plan table */}
      <div className="bg-card border border-border rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-cyan-400" />
            <p className="text-sm font-bold text-foreground">Release Survey Plan — Items</p>
            <Badge className="text-[9px] bg-cyan-500/10 text-cyan-400 border-cyan-500/20">NUREG-1575 Supp. 1 (MARSAME)</Badge>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-mono text-muted-foreground">{cart.length} line{cart.length !== 1 ? "s" : ""} · {totals.items} unit{totals.items !== 1 ? "s" : ""}</span>
            <Button size="sm" variant="outline" onClick={handlePrintInventory} className="h-7 gap-1.5 text-[10px]">
              <Printer className="w-3 h-3" /> Print
            </Button>
          </div>
        </div>

        {cart.length === 0 ? (
          <div className="text-center py-8 text-xs text-muted-foreground font-mono">
            No items yet — add equipment, tires, furniture, or other property above to build a release survey plan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] font-mono">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-1.5 text-muted-foreground font-medium">Item</th>
                  <th className="text-left py-1.5 text-muted-foreground font-medium">Material</th>
                  <th className="text-left py-1.5 text-muted-foreground font-medium">Categorization</th>
                  <th className="text-right py-1.5 text-muted-foreground font-medium">Qty</th>
                  <th className="text-right py-1.5 text-muted-foreground font-medium">Scan Coverage</th>
                  <th className="text-right py-1.5 text-muted-foreground font-medium">Smears Req'd</th>
                  <th className="text-right py-1.5 text-muted-foreground font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ item, meta, scanAreaCm2, smearCount }) => (
                  <tr key={item.id} className="border-b border-border/30 align-top">
                    <td className="py-2 text-foreground">{item.label}</td>
                    <td className="py-2 text-muted-foreground">{item.material || "—"}</td>
                    <td className="py-2">
                      <Badge className={`text-[9px] ${meta.color}`}>{meta.label.split(" (")[0]}</Badge>
                    </td>
                    <td className="py-2 text-right text-foreground">{item.qty}</td>
                    <td className="py-2 text-right text-foreground">
                      {meta.scanFraction === 0 ? "—" : `${(meta.scanFraction * 100).toFixed(0)}% · ${(scanAreaCm2 / 10_000).toFixed(1)} m²`}
                    </td>
                    <td className="py-2 text-right text-foreground">
                      {smearCount || "—"}
                    </td>
                    <td className="py-2 text-right">
                      <button onClick={() => removeItem(item.id)} className="text-muted-foreground hover:text-red-400">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td colSpan={4} className="pt-2 text-foreground">TOTALS</td>
                  <td className="pt-2 text-right text-foreground">{totals.scanAreaM2.toFixed(1)} m²</td>
                  <td className="pt-2 text-right text-cyan-400">{totals.smears}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {volumetricFlags.length > 0 && (
          <div className="mt-3 pt-3 border-t border-border/50 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-orange-400 mt-0.5 shrink-0" />
            <p className="text-[10px] text-orange-300/90 leading-relaxed">
              {volumetricFlags.length} item{volumetricFlags.length !== 1 ? "s" : ""} flagged for porous/volumetric
              material (rubber, fluids, painted/porous surfaces) — surface smear alone may under-detect
              contamination absorbed below the surface. Reference NUREG-1575 Supp. 1 App. B for volumetric
              screening guidance before final release determination on: {volumetricFlags.map(r => r.item.label).join(", ")}.
            </p>
          </div>
        )}
      </div>

      {/* Per-item survey guidance */}
      {cart.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <Scale className="w-4 h-4 text-cyan-400" />
            <p className="text-sm font-bold text-foreground">Item-Specific Survey Guidance</p>
          </div>
          <div className="space-y-3">
            {cart.map(item => (
              <div key={item.id} className="border-b border-border/30 pb-2.5 last:border-0">
                <p className="text-cyan-400 font-mono text-[11px] font-bold mb-1">{item.label} × {item.qty}</p>
                <p className="text-[10px] text-muted-foreground leading-relaxed">{item.note}</p>
                {item.categorization === "non_impacted" && (
                  <p className="text-[10px] text-green-400 mt-1">
                    Categorized Non-Impacted — document the basis (no radiological use/location history) per
                    NUREG-1575 Supp. 1 Ch. 2 Historical Site Assessment. No survey required unless HSA is challenged.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Export */}
      {cart.length > 0 && (
        <div className="flex justify-end">
          <Button size="sm" variant="outline" className="border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10 text-xs h-8" disabled>
            <Download className="w-3.5 h-3.5 mr-1" /> Export PDF (coming soon)
          </Button>
        </div>
      )}
        </TabsContent>

        <TabsContent value="corelog" className="space-y-5 mt-4">
          {/* Honesty banner */}
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 px-4 py-3 flex items-start gap-2">
            <Info className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              <span className="text-cyan-400 font-bold">Sample log &amp; lab-request planner, not a lab result.</span>{" "}
              For a tubular deep-core sampler rated to {MAX_RATED_DEPTH_FT} ft, sampling at any depth along the
              core. This tool only logs where samples were pulled from and what isotope panel to request — actual
              activity concentrations come back from the analytical lab (radiochemical separation + alpha spectrometry,
              LSC, or ICP-MS as applicable per isotope). None of these isotopes are field-detectable in soil/core matrix.
            </p>
          </div>

          {/* Sample entry form */}
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <Drill className="w-4 h-4 text-cyan-400" />
              <p className="text-sm font-bold text-foreground">Log a Core Sample</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <Label className="text-[10px] font-mono text-muted-foreground uppercase">Borehole / Location ID</Label>
                <Input value={pendingBoreholeId} onChange={e => setPendingBoreholeId(e.target.value)} placeholder="BH-1" className="bg-background/50 text-xs h-9 font-mono" />
              </div>
              <div>
                <Label className="text-[10px] font-mono text-muted-foreground uppercase">Depth (ft below grade)</Label>
                <Input type="number" min={0} max={MAX_RATED_DEPTH_FT} step="0.5" value={pendingDepthFt}
                  onChange={e => setPendingDepthFt(e.target.value === "" ? "" : Number(e.target.value))}
                  className="bg-background/50 text-xs h-9 font-mono" />
              </div>
              <div>
                <Label className="text-[10px] font-mono text-muted-foreground uppercase">Sample ID (optional)</Label>
                <Input value={pendingSampleId} onChange={e => setPendingSampleId(e.target.value)}
                  placeholder={`${pendingBoreholeId.trim() || "BH-1"}-${pendingDepthFt === "" ? "0" : pendingDepthFt}FT`}
                  className="bg-background/50 text-xs h-9 font-mono" />
              </div>
              <div>
                <Label className="text-[10px] font-mono text-muted-foreground uppercase">Field Notes (optional)</Label>
                <Input value={pendingCoreNotes} onChange={e => setPendingCoreNotes(e.target.value)} placeholder="Soil type, moisture, staining…" className="bg-background/50 text-xs h-9" />
              </div>
            </div>

            {pendingDepthFt !== "" && Number(pendingDepthFt) > MAX_RATED_DEPTH_FT && (
              <p className="text-[10px] text-orange-400 mt-2 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Depth exceeds the sampler's rated {MAX_RATED_DEPTH_FT} ft reach — verify equipment capability before pulling this sample.
              </p>
            )}

            <div className="mt-3">
              <Label className="text-[10px] font-mono text-muted-foreground uppercase">Isotope Panel to Request From Lab</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 mt-1.5">
                {CORE_ISOTOPES.map(iso => (
                  <label key={iso.id} className="flex items-center gap-2 text-xs bg-background/40 rounded-lg px-2.5 py-2 border border-border/50 cursor-pointer">
                    <Checkbox checked={pendingIsotopes.has(iso.id)} onCheckedChange={() => toggleIsotope(iso.id)} />
                    <span className="text-foreground font-mono">{iso.label}</span>
                  </label>
                ))}
              </div>
              <p className="text-[9px] text-muted-foreground mt-1.5">
                This is a working subset (uranium, technetium, americium, plutonium, thorium isotopes) for deep-core
                lab requests — the full site isotope ontology is on the Land/Soil Survey Planner tab.
              </p>
            </div>

            <Button size="sm" onClick={addCoreSample} disabled={pendingDepthFt === "" || pendingIsotopes.size === 0}
              className="mt-3 bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/30 text-xs h-8">
              <Plus className="w-3.5 h-3.5 mr-1" /> Log Sample
            </Button>
          </div>

          {/* Sample log table */}
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Beaker className="w-4 h-4 text-cyan-400" />
                <p className="text-sm font-bold text-foreground">Core Sample Log</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[10px] font-mono text-muted-foreground">
                  {coreSamples.length} sample{coreSamples.length !== 1 ? "s" : ""} · {coreBoreholeIds.length} borehole{coreBoreholeIds.length !== 1 ? "s" : ""}
                </span>
                <Button size="sm" variant="outline" onClick={handlePrintCoreLog} className="h-7 gap-1.5 text-[10px]">
                  <Printer className="w-3 h-3" /> Print
                </Button>
              </div>
            </div>

            {coreSamples.length === 0 ? (
              <div className="text-center py-8 text-xs text-muted-foreground font-mono">
                No samples logged yet — log the first pull above to start building the lab chain-of-custody request.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[10px] font-mono">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-1.5 text-muted-foreground font-medium">Borehole</th>
                      <th className="text-right py-1.5 text-muted-foreground font-medium">Depth (ft)</th>
                      <th className="text-left py-1.5 text-muted-foreground font-medium">Sample ID</th>
                      <th className="text-left py-1.5 text-muted-foreground font-medium">Isotope Panel</th>
                      <th className="text-left py-1.5 text-muted-foreground font-medium">Notes</th>
                      <th className="text-right py-1.5 text-muted-foreground font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {coreSamples.map(s => (
                      <tr key={s.id} className={`border-b border-border/30 align-top ${s.depthFt > MAX_RATED_DEPTH_FT ? "bg-orange-500/5" : ""}`}>
                        <td className="py-2 text-foreground">{s.boreholeId}</td>
                        <td className={`py-2 text-right ${s.depthFt > MAX_RATED_DEPTH_FT ? "text-orange-400 font-bold" : "text-foreground"}`}>{s.depthFt}</td>
                        <td className="py-2 text-muted-foreground">{s.sampleId}</td>
                        <td className="py-2">
                          <div className="flex flex-wrap gap-1">
                            {s.isotopes.map(iso => (
                              <Badge key={iso} className="text-[9px] bg-cyan-500/10 text-cyan-400 border-cyan-500/20">{iso}</Badge>
                            ))}
                          </div>
                        </td>
                        <td className="py-2 text-muted-foreground">{s.notes || "—"}</td>
                        <td className="py-2 text-right">
                          <button onClick={() => removeCoreSample(s.id)} className="text-muted-foreground hover:text-red-400">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {coreOverDepth.length > 0 && (
              <div className="mt-3 pt-3 border-t border-border/50 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-orange-400 mt-0.5 shrink-0" />
                <p className="text-[10px] text-orange-300/90 leading-relaxed">
                  {coreOverDepth.length} sample{coreOverDepth.length !== 1 ? "s" : ""} logged beyond the sampler's
                  rated {MAX_RATED_DEPTH_FT} ft reach ({coreOverDepth.map(s => s.sampleId).join(", ")}) — confirm the
                  actual equipment used for these pulls before submitting to the lab.
                </p>
              </div>
            )}
          </div>

          {/* Lab request summary */}
          {coreSamples.length > 0 && (
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <FileCheck className="w-4 h-4 text-cyan-400" />
                <p className="text-sm font-bold text-foreground">Lab Request Summary</p>
                <Badge className="text-[9px] bg-cyan-500/10 text-cyan-400 border-cyan-500/20">Chain-of-custody planning aid</Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CORE_ISOTOPES.filter(iso => coreIsotopeCounts.has(iso.id)).map(iso => (
                  <div key={iso.id} className="flex items-center justify-between bg-background/40 rounded-lg px-3 py-2 text-xs">
                    <span className="text-foreground font-mono">{iso.label}</span>
                    <span className="text-cyan-400 font-mono">{coreIsotopeCounts.get(iso.id)} sample{coreIsotopeCounts.get(iso.id) !== 1 ? "s" : ""}</span>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground mt-3">
                Send this panel breakdown to the analytical lab alongside a completed chain-of-custody form for each
                sample ID above — include sample date/time, sampler name, and preservation method per the site QAPP.
              </p>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
