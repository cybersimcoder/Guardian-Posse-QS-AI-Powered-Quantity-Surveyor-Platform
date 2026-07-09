import { useMemo, useState } from "react";
import {
  Truck, Wrench, Armchair, CircleDot, Package, Plus, Trash2,
  ClipboardList, FileCheck, AlertTriangle, Info, Download, Scale,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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

export default function MarsameEquipmentPlanner() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [pendingTemplate, setPendingTemplate] = useState<TemplateKey>("bulldozer");
  const [pendingLabel, setPendingLabel] = useState("");
  const [pendingMaterial, setPendingMaterial] = useState("");
  const [pendingArea, setPendingArea] = useState<number | "">("");
  const [pendingQty, setPendingQty] = useState(1);
  const [pendingCategorization, setPendingCategorization] = useState<Categorization>("impacted_class1");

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
          <span className="text-[10px] font-mono text-muted-foreground">{cart.length} line{cart.length !== 1 ? "s" : ""} · {totals.items} unit{totals.items !== 1 ? "s" : ""}</span>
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
    </div>
  );
}
