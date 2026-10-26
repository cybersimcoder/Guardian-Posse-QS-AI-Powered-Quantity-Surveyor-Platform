import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Package } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}eoq-calculator`;

function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color ?? "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

function fmt(n: number, decimals = 2) {
  return n.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

export default function EOQCalculator() {
  const [demand,        setDemand]        = useState("");
  const [orderCost,     setOrderCost]     = useState("");
  const [holdingCost,   setHoldingCost]   = useState("");
  const [leadTime,      setLeadTime]      = useState("");
  const [safetyStock,   setSafetyStock]   = useState("");
  const [unitCost,      setUnitCost]      = useState("");
  const [period,        setPeriod]        = useState<"year" | "month">("year");

  type Result = {
    eoq: number; ordersPerYear: number; orderInterval: number;
    avgInventory: number; holdingCostAnn: number; orderCostAnn: number;
    totalCost: number; rop: number; ss: number; annDemand: number;
    purchaseCost: number; grandTotal: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    let D = parseFloat(demand);
    const S = parseFloat(orderCost);
    const H = parseFloat(holdingCost);
    const L = parseFloat(leadTime) || 0;
    const ss = parseFloat(safetyStock) || 0;
    const uc = parseFloat(unitCost) || 0;

    if (!D || D <= 0) { setError("Annual demand must be > 0."); return; }
    if (!S || S <= 0) { setError("Order / setup cost must be > 0."); return; }
    if (!H || H <= 0) { setError("Annual holding cost per unit must be > 0."); return; }

    if (period === "month") D = D * 12;

    const eoq            = Math.sqrt((2 * D * S) / H);
    const ordersPerYear  = D / eoq;
    const orderInterval  = 365 / ordersPerYear;
    const avgInventory   = eoq / 2 + ss;
    const holdingCostAnn = avgInventory * H;
    const orderCostAnn   = ordersPerYear * S;
    const totalCost      = holdingCostAnn + orderCostAnn;
    const rop            = (D / 365) * L + ss;
    const purchaseCost   = uc > 0 ? D * uc : 0;
    const grandTotal     = totalCost + purchaseCost;

    setResult({ eoq, ordersPerYear, orderInterval, avgInventory, holdingCostAnn, orderCostAnn, totalCost, rop, ss, annDemand: D, purchaseCost, grandTotal });
  }

  return (
    <>
      <SiteMeta
        title="EOQ Calculator — Economic Order Quantity, Reorder Point, Safety Stock"
        description="Calculate EOQ, reorder point (ROP), average inventory, total annual cost, and optimal order frequency. Licensed inventory optimization tool — Wilson formula."
        keywords="EOQ calculator, economic order quantity, reorder point calculator, safety stock, inventory optimization, Wilson formula"
        canonical={canonical}
        jsonLd={{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "EOQ / Reorder Point Calculator", "applicationCategory": "Engineering",
          "description": "Wilson EOQ formula — optimal order quantity, reorder point, total annual holding and order cost.",
          "url": canonical, "isAccessibleForFree": true,
        }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 shrink-0">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold text-foreground">EOQ / Reorder Point Calculator</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-lime-400/10 text-lime-400 border-lime-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Wilson EOQ formula — calculates the optimal order quantity that minimizes total annual holding and ordering cost. Includes reorder point (ROP) and safety stock.
            </p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="flex gap-2 items-center">
            <span className="text-xs text-muted-foreground">Demand period:</span>
            {(["year", "month"] as const).map(p => (
              <button key={p} onClick={() => setPeriod(p)}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-colors ${period === p ? "bg-lime-400/20 text-lime-400 border border-lime-400/30" : "border border-border text-muted-foreground hover:text-foreground"}`}>
                Per {p}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Annual Demand D (units{period === "month" ? " / mo" : " / yr"})</Label>
              <Input value={demand} onChange={e => setDemand(e.target.value)} placeholder="e.g. 1200" />
            </div>
            <div className="space-y-1.5">
              <Label>Order / Setup Cost S ($ / order)</Label>
              <Input value={orderCost} onChange={e => setOrderCost(e.target.value)} placeholder="e.g. 75" />
              <p className="text-xs text-muted-foreground">Cost to place + receive one order (admin, freight, setup)</p>
            </div>
            <div className="space-y-1.5">
              <Label>Annual Holding Cost H ($ / unit / yr)</Label>
              <Input value={holdingCost} onChange={e => setHoldingCost(e.target.value)} placeholder="e.g. 4.50" />
              <p className="text-xs text-muted-foreground">Storage, capital, obsolescence, insurance per unit per year</p>
            </div>
            <div className="space-y-1.5">
              <Label>Lead Time (days)</Label>
              <Input value={leadTime} onChange={e => setLeadTime(e.target.value)} placeholder="e.g. 14" />
              <p className="text-xs text-muted-foreground">Supplier lead time — used to calculate reorder point</p>
            </div>
            <div className="space-y-1.5">
              <Label>Safety Stock (units) — optional</Label>
              <Input value={safetyStock} onChange={e => setSafetyStock(e.target.value)} placeholder="e.g. 50" />
              <p className="text-xs text-muted-foreground">Buffer stock added to ROP for demand variability</p>
            </div>
            <div className="space-y-1.5">
              <Label>Unit Purchase Cost ($ / unit) — optional</Label>
              <Input value={unitCost} onChange={e => setUnitCost(e.target.value)} placeholder="e.g. 12.00" />
              <p className="text-xs text-muted-foreground">Used to calculate total annual purchase cost</p>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-lime-500 hover:bg-lime-400 text-black font-bold">
            Calculate EOQ & Reorder Point
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="p-5 bg-lime-400/5 border border-lime-400/25 rounded-2xl text-center">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">Economic Order Quantity</p>
              <p className="text-5xl font-mono font-bold text-lime-400">{Math.round(result.eoq)}<span className="text-xl ml-1">units</span></p>
              <p className="text-sm text-muted-foreground mt-1">EOQ = √(2DS/H) = √(2 × {result.annDemand} × {orderCost} ÷ {holdingCost})</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="Reorder Point (ROP)" value={`${Math.ceil(result.rop)} units`} sub={`Incl. ${result.ss} safety stock`} />
              <Stat label="Orders per Year" value={result.ordersPerYear.toFixed(1)} sub={`every ${result.orderInterval.toFixed(0)} days`} />
              <Stat label="Avg. Inventory" value={`${Math.round(result.avgInventory)} units`} sub={`EOQ/2 + SS`} />
              <Stat label="Total Inventory Cost" value={`$${fmt(result.totalCost)}`} sub="holding + ordering" color="text-lime-400" />
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Annual Cost Breakdown</p>
              {[
                { label: "Annual holding cost",           value: `$${fmt(result.holdingCostAnn)}`, note: `${Math.round(result.avgInventory)} units avg × $${holdingCost}/unit/yr` },
                { label: "Annual ordering cost",          value: `$${fmt(result.orderCostAnn)}`,   note: `${result.ordersPerYear.toFixed(1)} orders × $${orderCost}/order` },
                { label: "Total inventory cost",          value: `$${fmt(result.totalCost)}`,      note: "Minimized at EOQ — holding = ordering" },
                ...(result.purchaseCost > 0 ? [{ label: "Annual purchase cost", value: `$${fmt(result.purchaseCost)}`, note: `${result.annDemand} units × $${unitCost}` }] : []),
                ...(result.purchaseCost > 0 ? [{ label: "Grand total annual cost", value: `$${fmt(result.grandTotal)}`, note: "Purchase + inventory" }] : []),
              ].map(r => (
                <div key={r.label} className="flex justify-between items-start text-sm py-1.5 border-b border-border/40 last:border-0 gap-4">
                  <div>
                    <p className="text-xs font-semibold text-foreground">{r.label}</p>
                    <p className="text-xs text-muted-foreground/70">{r.note}</p>
                  </div>
                  <span className="font-mono font-bold text-sm shrink-0">{r.value}</span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-lime-400/5 border border-lime-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-lime-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>Wilson EOQ formula (1913). Assumes constant demand rate, instantaneous replenishment, and no quantity discounts. Reorder Point ROP = (D/365) × L + SS. At EOQ, annual holding cost = annual ordering cost (balanced). For variable demand, apply safety stock using: SS = z × σ_d × √L where z is service level z-score.</p>
            </div>
            <SaveToProject
              tool="eoq-calculator"
              toolLabel="EOQ Inventory Calculator"
              inputs={{ demand, orderCost, holdingCost, leadTime, safetyStock, unitCost, period }}
              outputs={{ eoq_units: Math.round(result.eoq), rop_units: Math.ceil(result.rop), totalInventoryCost: +result.totalCost.toFixed(2), ordersPerYear: +result.ordersPerYear.toFixed(1) }}
              resultSummary={`EOQ ${Math.round(result.eoq)} units · ROP ${Math.ceil(result.rop)} · $${result.totalCost.toFixed(0)}/yr`}
            />
          </div>
        )}
      </div>
    </>
  );
}
