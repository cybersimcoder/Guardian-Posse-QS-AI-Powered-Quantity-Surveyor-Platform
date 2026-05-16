import { useMemo, useState } from "react";
import { Shield, Plus, Trash2, Download, Printer, AlertTriangle, ShieldCheck, Atom } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import {
  ALGORITHMS,
  OT_ASSETS,
  hndlScore,
  hndlBand,
  lookupAlgorithm,
  lookupAsset,
  CYCLONEDX_PRIMITIVE,
  CYCLONEDX_FUNCTIONS,
  ALGORITHM_OIDS,
  nistPqCategory,
  type AlgorithmRow,
  type OTAssetTemplate,
  type OTAssetType,
  type QuantumThreat,
} from "@/data/pqcInventory";

// Theme tokens (locked palette)
const bg = "#080b0d";
const card = "#0f1316";
const cardDeep = "#0a0d10";
const border = "rgba(255,255,255,0.07)";
const fg = "#eef2f6";
const muted = "rgba(255,255,255,0.78)";
const mutedHi = "rgba(255,255,255,0.88)";
const teal = "#00c8a0";
const gold = "#d4a843";
const violet = "#a78bfa";

interface InventoryAsset {
  id: string;
  name: string;
  type: OTAssetType;
  zone: string;
  lifetimeYears: number;
  confidentiality: OTAssetTemplate["defaultConfidentiality"];
  algorithmIds: string[];
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function threatLabel(t: QuantumThreat): string {
  if (t === "broken") return "Broken (Shor)";
  if (t === "weakened") return "Weakened (Grover)";
  return "Quantum-secure";
}

function threatColor(t: QuantumThreat): string {
  if (t === "broken") return "#ef4444";
  if (t === "weakened") return "#f97316";
  return "#10b981";
}

function seedFromTemplate(tpl: OTAssetTemplate, name?: string): InventoryAsset {
  return {
    id: uid(),
    name: name ?? tpl.label,
    type: tpl.type,
    zone: "Level-2 (Control LAN)",
    lifetimeYears: tpl.defaultDataLifetimeYears,
    confidentiality: tpl.defaultConfidentiality,
    algorithmIds: [...tpl.typicalAlgorithms],
  };
}

const STARTER_INVENTORY: InventoryAsset[] = [
  seedFromTemplate(OT_ASSETS.find(a => a.type === "historian")!, "PI Historian — Unit 1"),
  seedFromTemplate(OT_ASSETS.find(a => a.type === "plc")!, "PLC-101 (Allen-Bradley CompactLogix)"),
  seedFromTemplate(OT_ASSETS.find(a => a.type === "jump-server")!, "OT Bastion (RG 5.71 §C.10.5)"),
  seedFromTemplate(OT_ASSETS.find(a => a.type === "vendor-rmt")!, "Vendor RMT — Siemens"),
];

interface AssetRollup {
  asset: InventoryAsset;
  template: OTAssetTemplate | undefined;
  rows: { id: string; algo: AlgorithmRow; score: number }[];
  unknown: string[];
  worst: number;
}

function rollupAsset(a: InventoryAsset): AssetRollup {
  const template = lookupAsset(a.type);
  const rows: AssetRollup["rows"] = [];
  const unknown: string[] = [];
  for (const id of a.algorithmIds) {
    const algo = lookupAlgorithm(id);
    if (algo) {
      rows.push({ id, algo, score: hndlScore(a.lifetimeYears, a.confidentiality, algo.quantum) });
    } else {
      unknown.push(id);
    }
  }
  const worst = rows.reduce((m, r) => Math.max(m, r.score), 0);
  return { asset: a, template, rows, unknown, worst };
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function PQCInventory() {
  const [inventory, setInventory] = useState<InventoryAsset[]>(STARTER_INVENTORY);
  const [pickerOpen, setPickerOpen] = useState(false);

  const rollups = useMemo(() => inventory.map(rollupAsset), [inventory]);

  const summary = useMemo(() => {
    let broken = 0, weakened = 0, secure = 0, totalAlgos = 0;
    let critical = 0, high = 0, moderate = 0, low = 0, none = 0;
    for (const r of rollups) {
      for (const row of r.rows) {
        totalAlgos++;
        if (row.algo.quantum === "broken") broken++;
        else if (row.algo.quantum === "weakened") weakened++;
        else secure++;
        const band = hndlBand(row.score).label;
        if (band === "critical") critical++;
        else if (band === "high") high++;
        else if (band === "moderate") moderate++;
        else if (band === "low") low++;
        else none++;
      }
    }
    return { broken, weakened, secure, totalAlgos, critical, high, moderate, low, none };
  }, [rollups]);

  function addFromTemplate(tpl: OTAssetTemplate) {
    setInventory(inv => [...inv, seedFromTemplate(tpl)]);
    setPickerOpen(false);
  }

  function removeAsset(id: string) {
    setInventory(inv => inv.filter(a => a.id !== id));
  }

  function updateAsset(id: string, patch: Partial<InventoryAsset>) {
    setInventory(inv => inv.map(a => (a.id === id ? { ...a, ...patch } : a)));
  }

  function toggleAlgorithm(id: string, algoId: string) {
    setInventory(inv =>
      inv.map(a =>
        a.id === id
          ? {
              ...a,
              algorithmIds: a.algorithmIds.includes(algoId)
                ? a.algorithmIds.filter(x => x !== algoId)
                : [...a.algorithmIds, algoId],
            }
          : a,
      ),
    );
  }

  function exportCBOM() {
    const cbom = {
      bomFormat: "CycloneDX",
      specVersion: "1.6",
      version: 1,
      metadata: {
        timestamp: new Date().toISOString(),
        tools: [{ vendor: "Kojie.works", name: "PQC Inventory", version: "1.0" }],
        component: { type: "platform", name: "SCADA/OT Network — PQC Inventory" },
      },
      components: [
        ...rollups.flatMap(r =>
          r.rows.map(row => {
            const oid = ALGORITHM_OIDS[row.algo.id];
            const comp: Record<string, unknown> = {
              "bom-ref": `${r.asset.id}:${row.algo.id}`,
              type: "cryptographic-asset",
              name: row.algo.name,
              cryptoProperties: {
                assetType: "algorithm",
                algorithmProperties: {
                  primitive: CYCLONEDX_PRIMITIVE[row.algo.family],
                  parameterSetIdentifier: row.algo.id,
                  executionEnvironment: r.asset.name,
                  cryptoFunctions: CYCLONEDX_FUNCTIONS[row.algo.family],
                  classicalSecurityLevel: row.algo.classicalBits,
                  nistQuantumSecurityLevel: nistPqCategory(row.algo.pqBits),
                },
                ...(oid ? { oid } : {}),
              },
              properties: [
                { name: "ot:asset-type", value: r.asset.type },
                { name: "ot:zone", value: r.asset.zone },
                { name: "ot:data-lifetime-years", value: String(r.asset.lifetimeYears) },
                { name: "ot:confidentiality", value: r.asset.confidentiality },
                { name: "pqc:quantum-threat", value: row.algo.quantum },
                { name: "pqc:effective-pq-bits", value: String(row.algo.pqBits) },
                { name: "pqc:hndl-score", value: String(row.score) },
                { name: "pqc:hndl-band", value: hndlBand(row.score).label },
                { name: "pqc:replacement", value: row.algo.pqReplacement },
                { name: "pqc:reference", value: row.algo.reference },
                { name: "pqc:cnsa2-deadline", value: row.algo.cnsa2Deadline },
              ],
            };
            return comp;
          }),
        ),
        // HONESTY: surface unresolved algorithm IDs explicitly rather than
        // dropping them silently.
        ...rollups.flatMap(r =>
          r.unknown.map(id => ({
            "bom-ref": `${r.asset.id}:unknown:${id}`,
            type: "cryptographic-asset",
            name: id,
            cryptoProperties: {
              assetType: "algorithm",
              algorithmProperties: {
                primitive: "unknown",
                parameterSetIdentifier: id,
                executionEnvironment: r.asset.name,
              },
            },
            properties: [
              { name: "ot:asset-type", value: r.asset.type },
              { name: "ot:zone", value: r.asset.zone },
              { name: "pqc:status", value: "UNRESOLVED — not in catalog; treat as quantum-broken until proven otherwise" },
            ],
          })),
        ),
      ],
    };
    downloadJson("pqc-inventory-cbom.json", cbom);
  }

  return (
    <>
      <SiteMeta
        title="PQC Inventory & Math-Mapping for SCADA/OT — Kojie Tools"
        description="Post-quantum cryptography inventory tool for SCADA/OT networks. Maps every algorithm in your OT stack (RSA, ECDSA, ECDH, AES, SHA) to its underlying mathematical hardness assumption, the quantum attack of record (Shor / Grover), the NIST FIPS 203/204/205 replacement (ML-KEM, ML-DSA, SLH-DSA), and the NSA CNSA 2.0 timeline. Computes a Harvest-Now-Decrypt-Later (HNDL) risk score per asset and exports a CycloneDX 1.6 CBOM."
        path="/pqc-inventory"
        keywords="PQC inventory SCADA OT, post-quantum cryptography OT, ML-KEM ML-DSA SLH-DSA migration, CNSA 2.0 OT timeline, HNDL harvest-now-decrypt-later, CycloneDX CBOM 1.6, NIST FIPS 203 204 205, Shor algorithm SCADA, IEC 62443 cipher migration, NRC 10 CFR 73.54 PQC, NERC CIP cipher suite migration"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "PQC Inventory & Math-Mapping for SCADA/OT",
          applicationCategory: "SecurityApplication",
          operatingSystem: "Web",
          url: "https://kojie.works/kojie-tools/pqc-inventory",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          featureList: [
            "Maps OT crypto inventory to mathematical hardness assumptions",
            "Quantum-attack reference (Shor 1994 / Grover 1996)",
            "NIST PQC replacement map (FIPS 203/204/205)",
            "NSA CNSA 2.0 timeline per algorithm",
            "Harvest-Now-Decrypt-Later (HNDL) risk scoring",
            "CycloneDX 1.6 CBOM export",
          ],
        }}
      />

      <style>{`
        .pqc-page input:focus-visible,
        .pqc-page select:focus-visible,
        .pqc-page button:focus-visible,
        .pqc-page summary:focus-visible {
          outline: 2px solid #00c8a0;
          outline-offset: 2px;
          border-radius: 4px;
        }
      `}</style>
      <div className="pqc-page" style={{ background: bg, color: fg, minHeight: "100vh", padding: "32px 24px 64px" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto" }}>
          {/* ── Header ─────────────────────────────────────────── */}
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 13, letterSpacing: "0.2em", color: teal, marginBottom: 8, fontFamily: "'Space Mono', monospace", fontWeight: 700 }}>
              CYBERSECURITY · OT/ICS · POST-QUANTUM
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 42, fontWeight: 600, lineHeight: 1.1, margin: 0, marginBottom: 12 }}>
              PQC Inventory & <span style={{ color: gold, fontStyle: "italic" }}>Math-Mapping</span> for SCADA/OT
            </h1>
            <p style={{ color: mutedHi, fontSize: 15, lineHeight: 1.6, maxWidth: 880, margin: 0 }}>
              Maps every cryptographic algorithm in your OT inventory to (1) its mathematical hardness assumption,
              (2) the quantum attack of record, (3) the NIST FIPS 203/204/205 replacement, and (4) the NSA CNSA 2.0
              migration deadline. Computes a Harvest-Now-Decrypt-Later (HNDL) risk score per asset and exports a
              CycloneDX 1.6 CBOM. Inventory is held in this browser session only — nothing is uploaded.
            </p>
          </div>

          {/* ── Summary tiles ──────────────────────────────────── */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 24 }}>
            <SummaryTile label="Assets" value={inventory.length} sub={`${summary.totalAlgos} crypto entries`} accent={teal} />
            <SummaryTile label="Quantum-Broken" value={summary.broken} sub="Shor — full key recovery" accent="#ef4444" />
            <SummaryTile label="Quantum-Weakened" value={summary.weakened} sub="Grover — security halved" accent="#f97316" />
            <SummaryTile label="Quantum-Secure" value={summary.secure} sub="No classical-quantum gap" accent="#10b981" />
            <SummaryTile label="HNDL Critical" value={summary.critical} sub="Migrate now" accent="#ef4444" />
            <SummaryTile label="HNDL High" value={summary.high} sub="≤12 months" accent="#f97316" />
          </div>

          {/* ── Action bar ─────────────────────────────────────── */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 20 }}>
            <button
              type="button"
              onClick={() => setPickerOpen(o => !o)}
              style={btnPrimary}
              data-testid="add-asset-btn"
            >
              <Plus className="w-4 h-4" /> Add OT asset
            </button>
            <button type="button" onClick={exportCBOM} style={btnSecondary} data-testid="export-cbom-btn">
              <Download className="w-4 h-4" /> Export CycloneDX 1.6 CBOM
            </button>
            <button type="button" onClick={() => window.print()} style={btnSecondary}>
              <Printer className="w-4 h-4" /> Print inventory
            </button>
          </div>

          {/* ── Asset picker ───────────────────────────────────── */}
          {pickerOpen && (
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
              <div style={{ fontSize: 13, color: gold, fontFamily: "'Space Mono', monospace", letterSpacing: "0.12em", marginBottom: 12, fontWeight: 700 }}>
                PICK A TYPICAL OT ASSET
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8 }}>
                {OT_ASSETS.map(tpl => (
                  <button
                    key={tpl.type}
                    onClick={() => addFromTemplate(tpl)}
                    style={{
                      textAlign: "left", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8,
                      padding: 10, color: fg, cursor: "pointer", fontFamily: "inherit",
                    }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{tpl.label}</div>
                    <div style={{ fontSize: 13, color: muted, lineHeight: 1.45 }}>{tpl.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── Inventory table ────────────────────────────────── */}
          {rollups.length === 0 ? (
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 32, textAlign: "center", color: muted }}>
              No assets in inventory. Click <strong style={{ color: teal }}>Add OT asset</strong> to seed from a typical template.
            </div>
          ) : (
            <div style={{ display: "grid", gap: 16 }}>
              {rollups.map(r => (
                <AssetCard
                  key={r.asset.id}
                  rollup={r}
                  onRemove={() => removeAsset(r.asset.id)}
                  onUpdate={patch => updateAsset(r.asset.id, patch)}
                  onToggleAlgo={algoId => toggleAlgorithm(r.asset.id, algoId)}
                />
              ))}
            </div>
          )}

          {/* ── Honest disclosure ──────────────────────────────── */}
          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, padding: 16, marginTop: 28 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <ShieldCheck className="w-4 h-4" style={{ color: teal }} />
              <span style={{ fontSize: 13, fontFamily: "'Space Mono', monospace", letterSpacing: "0.12em", color: teal, fontWeight: 700 }}>
                HONESTY · WHAT THIS TOOL IS AND ISN'T
              </span>
            </div>
            <ul style={{ margin: 0, paddingLeft: 20, color: mutedHi, fontSize: 14, lineHeight: 1.65 }}>
              <li>Algorithm rows are static reference data drawn from NIST FIPS 203/204/205, NSA CNSA 2.0 (Sep 2022 / Apr 2024), and draft NIST IR 8547. Verify the cited source before using in a regulator submission.</li>
              <li><strong style={{ color: teal }}>"Quantum-secure" in this tool means:</strong> post-quantum effective security ≥ 128 bits (NIST PQ Category 1) at the listed parameters. Hash and symmetric primitives still receive a Grover speedup; the rating reflects whether the remaining margin meets NIST recommendations — not that there is zero quantum advantage.</li>
              <li><strong style={{ color: teal }}>CNSA 2.0 timelines</strong> are scoped to U.S. National Security Systems (NSS). For non-NSS OT they are presented as best-practice reference, not regulatory mandate. Per-row text marks NSS-only deadlines explicitly.</li>
              <li>HNDL score is a triage signal — <em>not</em> a CVSS replacement and not a quantitative risk model. It is intentionally simple: lifetime × confidentiality × vulnerability weight.</li>
              <li>Inventory is held in this browser session only. Nothing is uploaded; refreshing the page clears it. Persistent inventory + Guardian QS audit-chain integration is on the roadmap.</li>
              <li>Vendor-specific firmware-signing crypto is often opaque — when the vendor will not disclose the algorithm, mark the asset and treat as <strong>quantum-broken until proven otherwise</strong>. Unresolved algorithm IDs are surfaced in the inventory and the CBOM rather than dropped silently.</li>
              <li>For nuclear CDAs (10 CFR 73.54 / RG 5.71) and CNSA-mandated systems, follow the explicit CNSA 2.0 milestones in each row, not just the HNDL band.</li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}

// ── Small components ─────────────────────────────────────────────────────────

function SummaryTile({ label, value, sub, accent }: { label: string; value: number; sub: string; accent: string }) {
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14 }}>
      <div style={{ fontSize: 13, color: muted, fontFamily: "'Space Mono', monospace", letterSpacing: "0.12em", marginBottom: 6, fontWeight: 700 }}>
        {label.toUpperCase()}
      </div>
      <div style={{ fontSize: 32, fontFamily: "'Cormorant Garamond', serif", fontWeight: 700, color: accent, lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 13, color: muted, marginTop: 4 }}>{sub}</div>
    </div>
  );
}

function AssetCard({
  rollup,
  onRemove,
  onUpdate,
  onToggleAlgo,
}: {
  rollup: AssetRollup;
  onRemove: () => void;
  onUpdate: (patch: Partial<InventoryAsset>) => void;
  onToggleAlgo: (id: string) => void;
}) {
  const { asset, template, rows, unknown, worst } = rollup;
  const band = hndlBand(worst);
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16 }}>
      {/* Header row */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start", marginBottom: 12 }}>
        <div style={{ flex: "1 1 280px", minWidth: 240 }}>
          <input
            value={asset.name}
            onChange={e => onUpdate({ name: e.target.value })}
            style={inpInline}
            aria-label="Asset name"
          />
          <div style={{ fontSize: 13, color: muted, marginTop: 4 }}>
            {template?.label ?? asset.type} · {template?.desc}
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Field label="Zone">
            <input value={asset.zone} onChange={e => onUpdate({ zone: e.target.value })} style={inpStyle} />
          </Field>
          <Field label="Lifetime (yrs)">
            <input
              type="number"
              min={0}
              max={50}
              value={asset.lifetimeYears}
              onChange={e => onUpdate({ lifetimeYears: Number(e.target.value) || 0 })}
              style={{ ...inpStyle, width: 90 }}
            />
          </Field>
          <Field label="Confidentiality">
            <select
              value={asset.confidentiality}
              onChange={e => onUpdate({ confidentiality: e.target.value as InventoryAsset["confidentiality"] })}
              style={inpStyle}
            >
              <option value="low">Low</option>
              <option value="moderate">Moderate</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </Field>
          <button onClick={onRemove} style={btnDanger} aria-label={`Remove ${asset.name}`}>
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Worst-case banner */}
      <div
        style={{
          display: "flex", alignItems: "center", gap: 10,
          background: `${band.color}1a`, border: `1px solid ${band.color}55`,
          borderRadius: 8, padding: "8px 12px", marginBottom: 12,
        }}
      >
        {band.label === "critical" || band.label === "high" ? (
          <AlertTriangle className="w-4 h-4" style={{ color: band.color }} />
        ) : (
          <Atom className="w-4 h-4" style={{ color: band.color }} />
        )}
        <span style={{ fontSize: 13, fontFamily: "'Space Mono', monospace", letterSpacing: "0.08em", color: band.color, fontWeight: 700 }}>
          HNDL {band.label.toUpperCase()} · worst-case score {worst}
        </span>
        <span style={{ fontSize: 13, color: mutedHi }}>{band.action}</span>
      </div>

      {/* HONESTY: surface unresolved algorithm IDs */}
      {unknown.length > 0 && (
        <div
          style={{
            display: "flex", alignItems: "flex-start", gap: 10,
            background: "#ef44441a", border: "1px solid #ef444455",
            borderRadius: 8, padding: "10px 12px", marginBottom: 12,
          }}
          data-testid="unknown-algos"
        >
          <AlertTriangle className="w-4 h-4" style={{ color: "#ef4444", flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 13, color: "#ffe1e1", lineHeight: 1.5 }}>
            <strong style={{ color: "#ef4444", fontFamily: "'Space Mono', monospace", letterSpacing: "0.06em" }}>
              UNRESOLVED ALGORITHMS:
            </strong>{" "}
            {unknown.join(", ")} — not in the catalog. Treated as quantum-broken until proven otherwise (per HONESTY rule). These are exported in the CBOM with an UNRESOLVED status flag.
          </div>
        </div>
      )}

      {/* Algorithms — math + replacement table */}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ background: cardDeep, color: muted, textAlign: "left" }}>
              <th style={th}>Algorithm</th>
              <th style={th}>Math / Hardness</th>
              <th style={th}>Quantum Attack</th>
              <th style={th}>NIST PQC Replacement</th>
              <th style={th}>CNSA 2.0 Deadline</th>
              <th style={th}>HNDL</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ algo, score }) => {
              const b = hndlBand(score);
              return (
                <tr key={algo.id} style={{ borderTop: `1px solid ${border}` }}>
                  <td style={td}>
                    <div style={{ fontWeight: 600, color: fg }}>{algo.name}</div>
                    <div style={{ fontSize: 13, color: muted }}>
                      {algo.classicalBits}-bit classical · {algo.pqBits}-bit post-quantum
                    </div>
                  </td>
                  <td style={td}>
                    <div style={{ color: mutedHi }}>{algo.math}</div>
                    <div style={{ fontSize: 13, color: muted, marginTop: 4 }}>{algo.family}</div>
                  </td>
                  <td style={td}>
                    <div style={{ color: threatColor(algo.quantum), fontWeight: 600 }}>{threatLabel(algo.quantum)}</div>
                    <div style={{ fontSize: 13, color: muted, marginTop: 4 }}>{algo.attack}</div>
                  </td>
                  <td style={td}>
                    <div style={{ color: violet, fontWeight: 600 }}>{algo.pqReplacement}</div>
                    <div style={{ fontSize: 13, color: muted, marginTop: 4 }}>{algo.reference}</div>
                  </td>
                  <td style={td}>
                    <div style={{ color: gold }}>{algo.cnsa2Deadline}</div>
                  </td>
                  <td style={td}>
                    <div style={{ color: b.color, fontWeight: 700 }}>{score}</div>
                    <div style={{ fontSize: 13, color: muted }}>{b.label}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Toggle other algorithms */}
      <details style={{ marginTop: 12 }}>
        <summary style={{ cursor: "pointer", color: teal, fontSize: 13, fontFamily: "'Space Mono', monospace", letterSpacing: "0.08em", fontWeight: 700 }}>
          + ADD / REMOVE ALGORITHMS ON THIS ASSET
        </summary>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 6, marginTop: 10 }}>
          {ALGORITHMS.map(a => {
            const checked = asset.algorithmIds.includes(a.id);
            return (
              <label key={a.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: 8, background: cardDeep, border: `1px solid ${border}`, borderRadius: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleAlgo(a.id)}
                  style={{ accentColor: teal }}
                />
                <span style={{ fontSize: 13, color: fg }}>{a.name}</span>
                <span style={{ marginLeft: "auto", fontSize: 13, color: threatColor(a.quantum) }}>
                  {a.quantum === "broken" ? "✕" : a.quantum === "weakened" ? "△" : "✓"}
                </span>
              </label>
            );
          })}
        </div>
      </details>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 13, color: muted, fontFamily: "'Space Mono', monospace", letterSpacing: "0.08em", marginBottom: 4, fontWeight: 700 }}>
        {label.toUpperCase()}
      </div>
      {children}
    </div>
  );
}

// ── Style tokens ─────────────────────────────────────────────────────────────
const inpStyle: React.CSSProperties = {
  background: cardDeep,
  border: `1px solid ${border}`,
  borderRadius: 6,
  color: fg,
  padding: "6px 10px",
  fontSize: 13,
  fontFamily: "inherit",
  outline: "none",
};

const inpInline: React.CSSProperties = {
  background: "transparent",
  border: "none",
  borderBottom: `1px dashed ${border}`,
  color: fg,
  fontSize: 18,
  fontFamily: "'Cormorant Garamond', serif",
  fontWeight: 600,
  padding: "4px 0",
  outline: "none",
  width: "100%",
};

const btnPrimary: React.CSSProperties = {
  background: teal,
  color: "#001512",
  border: "none",
  borderRadius: 8,
  padding: "10px 16px",
  fontSize: 14,
  fontFamily: "inherit",
  fontWeight: 700,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
};

const btnSecondary: React.CSSProperties = {
  background: cardDeep,
  color: fg,
  border: `1px solid ${border}`,
  borderRadius: 8,
  padding: "10px 16px",
  fontSize: 14,
  fontFamily: "inherit",
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
};

const btnDanger: React.CSSProperties = {
  background: "transparent",
  color: "#ef4444",
  border: `1px solid #ef444455`,
  borderRadius: 6,
  padding: "6px 10px",
  fontSize: 13,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
};

const th: React.CSSProperties = {
  padding: "8px 10px",
  fontSize: 13,
  fontFamily: "'Space Mono', monospace",
  letterSpacing: "0.08em",
  fontWeight: 700,
  borderBottom: `1px solid ${border}`,
};

const td: React.CSSProperties = {
  padding: "10px",
  verticalAlign: "top",
};
