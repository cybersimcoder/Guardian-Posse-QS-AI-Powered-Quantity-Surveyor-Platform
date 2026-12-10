import { useState } from "react";
import { ChevronDown, ChevronRight, ShoppingCart, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { type GearItem, type PriceTier, PRICE_TIER_LABEL, PRICE_TIER_COLOR } from "@/data/gear";

interface GearPanelProps {
  title: string;
  subtitle: string;
  items: GearItem[];
  emptyMessage?: string;
}

const TIER_ORDER: PriceTier[] = ["budget", "mid", "premium"];

function tierSort(a: GearItem, b: GearItem) {
  return TIER_ORDER.indexOf(a.priceTier) - TIER_ORDER.indexOf(b.priceTier);
}

function PriceBadge({ tier }: { tier: PriceTier }) {
  const colors: Record<PriceTier, string> = {
    budget: "bg-green-500/10 text-green-400 border-green-500/30",
    mid: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30",
    premium: "bg-orange-500/10 text-orange-400 border-orange-500/30",
  };
  const labels: Record<PriceTier, string> = {
    budget: "$ BUDGET",
    mid: "$$ MID",
    premium: "$$$ PREMIUM",
  };
  return (
    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${colors[tier]}`}>
      {labels[tier]}
    </span>
  );
}

function GearCard({ item, index }: { item: GearItem; index: number }) {
  const [open, setOpen] = useState(index === 0);

  return (
    <Card className="border-border bg-card">
      <CardHeader
        className="pb-2 cursor-pointer hover:bg-muted/30 transition-colors rounded-t-lg"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-[10px] font-mono text-primary/70 uppercase tracking-widest">{item.brand}</span>
              <PriceBadge tier={item.priceTier} />
            </div>
            <CardTitle className="font-mono text-base text-foreground leading-snug">{item.series}</CardTitle>
            <p className="text-xs font-mono text-muted-foreground mt-0.5">{item.fullName}</p>
          </div>
          <span className="text-muted-foreground mt-1 shrink-0">
            {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </span>
        </div>
        <p className="text-xs font-mono text-muted-foreground mt-2 leading-relaxed">{item.summary}</p>
      </CardHeader>

      {open && (
        <CardContent className="space-y-4 pt-0">
          <hr className="border-border" />

          {/* Best For */}
          {item.bestFor.length > 0 && (
            <div>
              <div className="text-[10px] font-mono text-primary uppercase tracking-widest mb-2">BEST FOR</div>
              <div className="flex flex-wrap gap-1.5">
                {item.bestFor.map(b => (
                  <span key={b} className="text-[11px] font-mono bg-primary/10 text-primary/80 border border-primary/20 px-2 py-0.5 rounded">
                    {b}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Strengths vs Considerations — side by side on larger screens */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center gap-1 mb-2">
                <CheckCircle2 className="w-3 h-3 text-green-400" />
                <span className="text-[10px] font-mono text-green-400 uppercase tracking-widest">Strengths</span>
              </div>
              <ul className="space-y-1">
                {item.strengths.map((s, i) => (
                  <li key={i} className="text-[11px] font-mono text-muted-foreground leading-snug flex gap-1.5">
                    <span className="text-green-500 shrink-0 mt-0.5">+</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="flex items-center gap-1 mb-2">
                <AlertTriangle className="w-3 h-3 text-amber-400" />
                <span className="text-[10px] font-mono text-amber-400 uppercase tracking-widest">Considerations</span>
              </div>
              <ul className="space-y-1">
                {item.considerations.map((c, i) => (
                  <li key={i} className="text-[11px] font-mono text-muted-foreground leading-snug flex gap-1.5">
                    <span className="text-amber-500 shrink-0 mt-0.5">!</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Comms */}
          {item.comms && item.comms.length > 0 && (
            <div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-1.5">COMMUNICATIONS</div>
              <div className="flex flex-wrap gap-1.5">
                {item.comms.map(c => (
                  <span key={c} className="text-[11px] font-mono bg-muted/40 text-muted-foreground border border-border px-2 py-0.5 rounded">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Enclosures */}
          {item.enclosures && item.enclosures.length > 0 && (
            <div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-1.5">ENCLOSURES</div>
              <div className="flex flex-wrap gap-1.5">
                {item.enclosures.map(e => (
                  <span key={e} className="text-[11px] font-mono bg-muted/40 text-muted-foreground border border-border px-2 py-0.5 rounded">
                    {e}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Price / Lead Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="bg-muted/20 border border-border rounded p-3">
              <div className="text-[10px] font-mono text-muted-foreground uppercase mb-1">PRICE RANGE</div>
              <div className={`text-sm font-mono font-bold ${PRICE_TIER_COLOR[item.priceTier]} mb-1`}>
                {PRICE_TIER_LABEL[item.priceTier]}
              </div>
              <p className="text-[11px] font-mono text-muted-foreground leading-snug">{item.priceNote}</p>
            </div>
            <div className="bg-muted/20 border border-border rounded p-3">
              <div className="text-[10px] font-mono text-muted-foreground uppercase mb-1">LEAD TIME</div>
              <p className="text-[11px] font-mono text-muted-foreground leading-snug">{item.leadTimeNote}</p>
            </div>
          </div>

          {/* Certs */}
          {item.certifications.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {item.certifications.map(c => (
                <span key={c} className="text-[10px] font-mono text-muted-foreground/60 bg-muted/20 border border-border/50 px-1.5 py-0.5 rounded">
                  {c}
                </span>
              ))}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}

export function GearPanel({ title, subtitle, items, emptyMessage }: GearPanelProps) {
  const [open, setOpen] = useState(false);
  const sorted = [...items].sort(tierSort);

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="border border-primary/30 rounded-lg bg-primary/5">
      <CollapsibleTrigger className="flex items-center justify-between w-full p-4 font-mono text-sm hover:bg-primary/10 transition-colors rounded-lg group">
        <div className="flex items-center gap-3">
          <ShoppingCart className="w-4 h-4 text-primary" />
          <div className="text-left">
            <div className="text-primary font-bold tracking-wide">{title}</div>
            <div className="text-[11px] text-primary/60 mt-0.5">{subtitle}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {sorted.length > 0 && (
            <span className="text-[10px] font-mono bg-primary/20 text-primary px-2 py-0.5 rounded-full">
              {sorted.length} OPTIONS
            </span>
          )}
          <ChevronDown className={`w-4 h-4 text-primary/60 transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
      </CollapsibleTrigger>

      <CollapsibleContent>
        <div className="px-4 pb-4 space-y-4">
          {/* Disclaimer */}
          <div className="flex items-start gap-2 bg-muted/30 border border-border rounded p-3">
            <Info className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
            <p className="text-[11px] font-mono text-muted-foreground leading-relaxed">
              No affiliate relationships. Data from public manufacturer specifications and distributor catalogs.
              Prices and availability change — verify with a local distributor before purchasing. All products shown
              are representative; others may fit your requirements equally well.
            </p>
          </div>

          {sorted.length === 0 ? (
            <div className="text-center py-8 font-mono text-muted-foreground text-sm">
              {emptyMessage ?? "No gear in database matches these exact parameters. Consult manufacturer for custom configurations."}
            </div>
          ) : (
            <div className="space-y-3">
              {sorted.map((item, i) => (
                <GearCard key={item.id} item={item} index={i} />
              ))}
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
