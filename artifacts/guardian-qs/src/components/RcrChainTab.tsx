/**
 * PCM-XCVIII · FAM-AA: RCR Chain Tab
 *
 * Guardian QS panel for sealing calculator runs into the Regulatory Calculation
 * Receipt chain.  Embeds into any calculator page — pass calcId and citation,
 * optionally pass pre-hashed inputs/outputs.
 *
 * Each receipt seals: calcId · calcVersion · inputHash · outputHash ·
 * regulationCitation · userId → rcrRoot (sha256) → rcrTag (HMAC chain).
 *
 * CMMC: AU.2-3.3.1, AC.3-3.1.2, IA.3-3.5.3
 * NRC:  10 CFR 20.2003, 10 CFR 50.75(g), NUREG-1757 Vol.1 §4.2
 */
import { useState, useCallback } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Shield, CheckCircle2, Loader2, ChevronDown, ChevronUp,
  Link2, FileText,
} from "lucide-react";

const API_BASE = getApiBase();

interface RcrChainHead {
  id: number;
  rcr_serial: number;
  calc_id: string;
  regulation_citation: string;
  rcr_root: string;
  rcr_tag: string | null;
  keyed: boolean;
  issued_at: string;
}

interface RcrReceiptResult {
  rcrSerial: number;
  rcrRoot: string;
  rcrTag: string | null;
  prevRcrTag: string;
  keyed: boolean;
  issuedAt: string;
}

interface Props {
  calcId: string;
  calcVersion?: string;
  citation: string;
  userId?: string;
  inputPayload?: Record<string, unknown>;
  outputPayload?: Record<string, unknown>;
}

async function sha256hex(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(msg),
  );
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPayload(payload: Record<string, unknown>): Promise<string> {
  const sorted = Object.fromEntries(
    Object.entries(payload).sort(([a], [b]) => a.localeCompare(b)),
  );
  return sha256hex(JSON.stringify(sorted));
}

export function RcrChainTab({
  calcId,
  calcVersion = "1.0.0",
  citation,
  userId = "anonymous",
  inputPayload,
  outputPayload,
}: Props) {
  const [open, setOpen]           = useState(false);
  const [sealing, setSealing]     = useState(false);
  const [receipt, setReceipt]     = useState<RcrReceiptResult | null>(null);
  const [error, setError]         = useState<string | null>(null);
  const [manualIn, setManualIn]   = useState("");
  const [manualOut, setManualOut] = useState("");

  const sealRun = useCallback(async () => {
    setSealing(true);
    setError(null);
    try {
      const inputHash = inputPayload
        ? await hashPayload(inputPayload)
        : manualIn.trim()
          ? await sha256hex(manualIn.trim())
          : await sha256hex("{}");
      const outputHash = outputPayload
        ? await hashPayload(outputPayload)
        : manualOut.trim()
          ? await sha256hex(manualOut.trim())
          : await sha256hex("{}");

      const res = await fetch(`${API_BASE}/api/rcr-receipt`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          calcId,
          calcVersion,
          inputHash,
          outputHash,
          regulationCitation: citation,
          userId,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      const { receipt: r } = await res.json() as { receipt: RcrReceiptResult };
      setReceipt(r);
    } catch (e) {
      setError((e as Error).message ?? "seal failed");
    } finally {
      setSealing(false);
    }
  }, [calcId, calcVersion, citation, userId, inputPayload, outputPayload, manualIn, manualOut]);

  return (
    <div className="border border-violet-500/30 bg-violet-500/5 rounded-lg overflow-hidden">
      {/* ── Header ── */}
      <button
        className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-violet-500/8 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <Shield className="w-4 h-4 text-violet-400 shrink-0" />
        <span className="text-sm font-mono font-semibold text-violet-300">
          PCM-XCVIII · Regulatory Calculation Receipt (RCR)
        </span>
        <Badge variant="outline" className="ml-auto text-[9px] text-violet-400 border-violet-500/40">
          FAM-AA
        </Badge>
        {open
          ? <ChevronUp className="w-3 h-3 text-muted-foreground ml-1" />
          : <ChevronDown className="w-3 h-3 text-muted-foreground ml-1" />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4 border-t border-violet-500/20">
          {/* ── Meta ── */}
          <div className="flex flex-wrap gap-2 pt-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <FileText className="w-3 h-3" />
              <span className="font-mono">{calcId}</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Link2 className="w-3 h-3" />
              <span>{citation}</span>
            </div>
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed">
            Seals this calculator run — inputs, outputs, and regulatory citation — into
            a HMAC-chained tamper-evident receipt.  The receipt can be attached to NRC
            submissions as proof that no calculation was altered after completion.
          </p>

          {/* ── Manual hash fields (shown when no payload props) ── */}
          {!inputPayload && (
            <div className="grid grid-cols-1 gap-2">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">
                  Input description (optional — hashed to inputHash)
                </Label>
                <Input
                  className="text-xs font-mono h-7"
                  placeholder='e.g. {"dcgl_w":350000,"area_m2":42}'
                  value={manualIn}
                  onChange={e => setManualIn(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">
                  Output description (optional — hashed to outputHash)
                </Label>
                <Input
                  className="text-xs font-mono h-7"
                  placeholder='e.g. {"verdict":"PASS","margin_pct":12}'
                  value={manualOut}
                  onChange={e => setManualOut(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* ── Seal button ── */}
          <Button
            size="sm"
            className="bg-violet-600 hover:bg-violet-500 text-white text-xs"
            onClick={sealRun}
            disabled={sealing}
          >
            {sealing
              ? <><Loader2 className="w-3 h-3 animate-spin mr-1.5" /> Sealing…</>
              : <><Shield className="w-3 h-3 mr-1.5" /> Seal Calculator Run</>}
          </Button>

          {error && (
            <p className="text-xs text-red-400 font-mono">{error}</p>
          )}

          {/* ── Receipt display ── */}
          {receipt && (
            <div className="bg-black/30 rounded border border-violet-500/20 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 mb-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-xs font-semibold text-emerald-300">
                  RCR #{receipt.rcrSerial} sealed
                </span>
                <Badge
                  variant="outline"
                  className={`ml-auto text-[9px] ${receipt.keyed
                    ? "text-emerald-400 border-emerald-500/40"
                    : "text-yellow-400 border-yellow-500/40"}`}
                >
                  {receipt.keyed ? "keyed" : "unkeyed"}
                </Badge>
              </div>
              {[
                { label: "rcrRoot",    value: receipt.rcrRoot },
                { label: "rcrTag",     value: receipt.rcrTag ?? "(unkeyed)" },
                { label: "prevRcrTag", value: receipt.prevRcrTag },
                { label: "issuedAt",   value: receipt.issuedAt },
              ].map(({ label, value }) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <span className="text-[9px] text-muted-foreground/60 uppercase tracking-wider">
                    {label}
                  </span>
                  <span className="text-[10px] font-mono text-violet-300/90 break-all">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* ── CMMC + NRC tags ── */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {["AU.2-3.3.1", "AC.3-3.1.2", "IA.3-3.5.3"].map(t => (
              <Badge key={t} variant="outline"
                className="text-[9px] text-cyan-400 border-cyan-500/30 bg-cyan-500/5">
                CMMC {t}
              </Badge>
            ))}
            {["10 CFR 20.2003", "10 CFR 50.75(g)", "NUREG-1757"].map(t => (
              <Badge key={t} variant="outline"
                className="text-[9px] text-amber-400 border-amber-500/30 bg-amber-500/5">
                {t}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
