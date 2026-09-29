/**
 * VeriGate² — Pricing & API Key Management
 * Route: /verigate-squared (guardian-qs)
 * GP-#1272–#1279 · FAM-VG2
 */
import { useState, useEffect, useRef } from "react";
// NOTE: Do NOT import useClerk/useUser from @clerk/react directly in page
// components — those hooks throw on the Pi (no ClerkProvider). Use useAuth()
// from @/lib/authContext instead, which is always safe.
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import {
  CheckCircle, Copy, Eye, EyeOff, GitMerge, Key, Plus, RefreshCw,
  ShieldCheck, Trash2, Zap, Lock, Globe, Terminal, AlertTriangle,
  ExternalLink,
} from "lucide-react";

// ── Brand tokens ───────────────────────────────────────────────────────────────
const F600 = "#c026d3";
const F400 = "#e879f9";
const F300 = "#f0abfc";
const CYAN = "#22d3ee";

// ── Tier definitions ──────────────────────────────────────────────────────────
const TIERS = [
  {
    id: "evaluate",
    name: "Evaluate",
    price: "Free",
    sub: "forever",
    accent: "#64748b",
    accentLight: "#94a3b8",
    badge: null,
    features: [
      { label: "500 records / day",           icon: Zap },
      { label: "All 5 dual-gate verdicts",    icon: ShieldCheck },
      { label: "JSON + CSV intake",           icon: Terminal },
      { label: "Watermarked receipts",        icon: CheckCircle },
      { label: "Handshake hash on receipt",   icon: Lock, muted: true },
      { label: "Audit JSON export",           icon: Lock, muted: true },
      { label: "SLA guarantee",               icon: Lock, muted: true },
    ],
    cta: "Try It Now",
    ctaHref: "/guardianposse-grid/verigate-squared",
    ctaExternal: true,
    ctaStyle: "secondary",
  },
  {
    id: "standard",
    name: "Standard",
    price: "Contact BFS",
    sub: "pricing confirmed soon",
    accent: F600,
    accentLight: F400,
    badge: "Most Popular",
    features: [
      { label: "Up to 50,000 records / run",         icon: Zap },
      { label: "All 5 dual-gate verdicts",         icon: ShieldCheck },
      { label: "JSON + CSV + custom intake",       icon: Terminal },
      { label: "Full-length receipt hashes (not signatures)", icon: CheckCircle },
      { label: "Handshake hash on every record",   icon: CheckCircle },
      { label: "Admin-access audit JSON export",   icon: CheckCircle },
      { label: "API key for system integration",   icon: Key },
      { label: "Support terms by agreement",       icon: Globe },
    ],
    cta: "Start Standard",
    ctaHref: null, // triggers Stripe checkout
    ctaExternal: false,
    ctaStyle: "primary",
  },
  {
    id: "enterprise",
    name: "Enterprise",
    price: "Custom",
    sub: "contact us",
    accent: CYAN,
    accentLight: "#67e8f9",
    badge: null,
    features: [
      { label: "Up to 50,000 records per API run",    icon: Zap },
      { label: "On-prem / Air-gap deployment",       icon: Globe },
      { label: "White-label receipts",               icon: ShieldCheck },
      { label: "Custom data connectors",             icon: Terminal },
      { label: "Audit SLA + dedicated support",      icon: CheckCircle },
      { label: "Volume pricing",                     icon: Key },
      { label: "NDA + signed BAA available",         icon: Lock },
      { label: "ITAR / export-controlled configs",   icon: ShieldCheck },
    ],
    cta: "Contact Us",
    ctaHref: "mailto:sales@gpcybersecurity.com?subject=VeriGate%C2%B2%20Enterprise",
    ctaExternal: true,
    ctaStyle: "secondary",
  },
];

// ── Key row type ───────────────────────────────────────────────────────────────
interface ApiKey {
  key_id: string;
  tier: string;
  label: string;
  active: boolean;
  records_today: number;
  created_at: string;
  last_used_at: string | null;
}

// ── Dot-grid background ────────────────────────────────────────────────────────
function DotGrid() {
  return (
    <div
      style={{
        position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none",
        backgroundImage: `radial-gradient(circle, rgba(192,38,211,0.18) 1px, transparent 1px)`,
        backgroundSize: "28px 28px",
      }}
    >
      <div style={{
        position: "absolute", inset: 0,
        background: "radial-gradient(ellipse 60% 55% at 50% 40%, rgba(192,38,211,0.13) 0%, transparent 70%)",
      }} />
    </div>
  );
}

// ── TierCard ─────────────────────────────────────────────────────────────────
function TierCard({
  tier, email, onStartCheckout,
}: {
  tier: typeof TIERS[number];
  email: string;
  onStartCheckout: () => void;
}) {
  const isPopular = !!tier.badge;

  function handleCta() {
    if (tier.ctaHref && tier.ctaExternal) {
      window.open(tier.ctaHref, "_self");
    } else if (tier.ctaHref) {
      window.open(tier.ctaHref, "_self");
    } else {
      // Stripe checkout
      if (!email) {
        window.location.href = "/sign-in?redirect=/verigate-squared";
        return;
      }
      onStartCheckout();
    }
  }

  return (
    <div style={{
      position: "relative",
      background: isPopular
        ? `linear-gradient(145deg, rgba(192,38,211,0.12) 0%, rgba(15,8,25,0.95) 100%)`
        : "rgba(10,6,20,0.7)",
      border: `1px solid ${isPopular ? tier.accent : "rgba(255,255,255,0.07)"}`,
      borderRadius: 16,
      padding: "32px 28px",
      display: "flex",
      flexDirection: "column",
      gap: 0,
      flex: 1,
      minWidth: 0,
      boxShadow: isPopular
        ? `0 0 40px rgba(192,38,211,0.18), inset 0 1px 0 rgba(240,171,252,0.1)`
        : "none",
      transition: "transform 0.2s, box-shadow 0.2s",
    }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLDivElement).style.transform = "translateY(-4px)";
        (e.currentTarget as HTMLDivElement).style.boxShadow = isPopular
          ? `0 8px 48px rgba(192,38,211,0.3), inset 0 1px 0 rgba(240,171,252,0.15)`
          : `0 8px 32px rgba(0,0,0,0.4)`;
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLDivElement).style.transform = "translateY(0)";
        (e.currentTarget as HTMLDivElement).style.boxShadow = isPopular
          ? `0 0 40px rgba(192,38,211,0.18), inset 0 1px 0 rgba(240,171,252,0.1)`
          : "none";
      }}
    >
      {/* Badge */}
      {tier.badge && (
        <div style={{
          position: "absolute", top: -14, left: "50%", transform: "translateX(-50%)",
          background: `linear-gradient(90deg, ${F600}, #db2777)`,
          color: "#fff", fontSize: 11, fontWeight: 700, letterSpacing: "0.1em",
          padding: "4px 16px", borderRadius: 99, whiteSpace: "nowrap",
        }}>
          {tier.badge}
        </div>
      )}

      {/* Name + price */}
      <p style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.12em", color: tier.accentLight, margin: "0 0 8px" }}>
        {tier.name.toUpperCase()}
      </p>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 6, marginBottom: 4 }}>
        <span style={{ fontSize: 40, fontWeight: 800, color: "#fff", lineHeight: 1 }}>{tier.price}</span>
        <span style={{ fontSize: 14, color: "#94a3b8", paddingBottom: 6 }}>{tier.sub}</span>
      </div>

      <hr style={{ border: "none", borderTop: `1px solid ${isPopular ? "rgba(192,38,211,0.3)" : "rgba(255,255,255,0.06)"}`, margin: "20px 0" }} />

      {/* Features */}
      <ul style={{ listStyle: "none", margin: "0 0 28px", padding: 0, display: "flex", flexDirection: "column", gap: 11 }}>
        {tier.features.map((f, i) => {
          const Icon = f.icon;
          return (
            <li key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Icon
                size={14}
                style={{ color: (f as any).muted ? "#475569" : tier.accentLight, flexShrink: 0 }}
              />
              <span style={{
                fontSize: 13,
                color: (f as any).muted ? "#475569" : "#cbd5e1",
                textDecoration: (f as any).muted ? "line-through" : "none",
              }}>
                {f.label}
              </span>
            </li>
          );
        })}
      </ul>

      {/* CTA */}
      <button
        onClick={handleCta}
        style={{
          marginTop: "auto",
          padding: "12px 0",
          borderRadius: 8,
          border: isPopular ? "none" : `1px solid ${tier.accent}`,
          background: isPopular
            ? `linear-gradient(135deg, ${F600}, #9333ea)`
            : "transparent",
          color: isPopular ? "#fff" : tier.accentLight,
          fontSize: 14,
          fontWeight: 700,
          letterSpacing: "0.04em",
          cursor: "pointer",
          transition: "opacity 0.15s",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
        }}
        onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.opacity = "0.85"; }}
        onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.opacity = "1"; }}
      >
        {tier.ctaExternal && tier.ctaHref?.startsWith("/guardianposse") && <ExternalLink size={14} />}
        {tier.cta}
      </button>
    </div>
  );
}

// ── API key management section ────────────────────────────────────────────────
function ApiKeyManager({
  email,
  getApiToken,
}: {
  email: string;
  getApiToken: () => Promise<string | null>;
}) {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newSecret, setNewSecret] = useState<{ keyId: string; secret: string; tier: string } | null>(null);
  const [secretVisible, setSecretVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const API = getApiBase();

  async function loadKeys() {
    setLoading(true);
    try {
      const token = await getApiToken();
      if (!token) throw new Error("Your secure session could not be verified. Please sign in again.");
      const r = await fetch(`${API}/api/verigate2/keys`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Failed to load keys.");
      setKeys(data.keys ?? []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load keys.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadKeys(); }, [email, getApiToken]);

  async function issueKey() {
    if (issuing) return;
    setIssuing(true);
    setError("");
    try {
      const token = await getApiToken();
      if (!token) throw new Error("Your secure session could not be verified. Please sign in again.");
      const r = await fetch(`${API}/api/verigate2/keys`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ label: newLabel || "API Key" }),
      });
      const data = await r.json();
      if (!r.ok || !data.ok) { setError(data.error ?? "Failed to issue key"); return; }
      setNewSecret({ keyId: data.keyId, secret: data.secret, tier: data.tier });
      setNewLabel("");
      await loadKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error. Try again.");
    } finally {
      setIssuing(false);
    }
  }

  async function revokeKey(keyId: string) {
    if (!confirm(`Revoke key ${keyId}? This cannot be undone.`)) return;
    try {
      const token = await getApiToken();
      if (!token) throw new Error("Your secure session could not be verified. Please sign in again.");
      const response = await fetch(`${API}/api/verigate2/keys/${keyId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Failed to revoke key.");
      await loadKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke key.");
    }
  }

  function copySecret() {
    if (!newSecret) return;
    navigator.clipboard.writeText(newSecret.secret).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const tierBadgeColor: Record<string, string> = {
    evaluate: "#64748b",
    standard: F600,
    enterprise: CYAN,
  };

  return (
    <div style={{
      background: "rgba(10,6,20,0.8)",
      border: "1px solid rgba(192,38,211,0.2)",
      borderRadius: 16,
      padding: "32px",
      maxWidth: 760,
      margin: "0 auto",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
        <Key size={20} style={{ color: F400 }} />
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#fff" }}>API Keys</h3>
        <button
          onClick={loadKeys}
          style={{ marginLeft: "auto", background: "none", border: "none", cursor: "pointer", color: "#64748b", padding: 4 }}
          title="Refresh"
        >
          <RefreshCw size={15} />
        </button>
      </div>

      {/* New secret banner — shown once after issuance */}
      {newSecret && (
        <div style={{
          background: "rgba(192,38,211,0.1)",
          border: "1px solid rgba(192,38,211,0.4)",
          borderRadius: 10,
          padding: "16px 20px",
          marginBottom: 24,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <AlertTriangle size={14} style={{ color: F400 }} />
            <span style={{ color: F300, fontSize: 13, fontWeight: 600 }}>
              Copy your secret now — it will not be shown again.
            </span>
          </div>
          <div style={{ fontFamily: "monospace", fontSize: 12, color: "#e2e8f0", marginBottom: 6 }}>
            <span style={{ color: "#64748b" }}>Key ID: </span>{newSecret.keyId}
            <span style={{ marginLeft: 16, color: "#64748b" }}>Tier: </span>
            <span style={{ color: tierBadgeColor[newSecret.tier] ?? "#94a3b8" }}>{newSecret.tier}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              flex: 1, fontFamily: "monospace", fontSize: 12,
              background: "rgba(0,0,0,0.4)", borderRadius: 6, padding: "8px 12px",
              color: secretVisible ? "#f0abfc" : "#64748b",
              letterSpacing: secretVisible ? "normal" : "0.15em",
              overflowX: "auto", whiteSpace: "nowrap",
            }}>
              {secretVisible ? newSecret.secret : "vg2s_••••••••_••••••••••••••••••••••••••••••"}
            </div>
            <button
              onClick={() => setSecretVisible(v => !v)}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b", flexShrink: 0 }}
            >
              {secretVisible ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <button
              onClick={copySecret}
              style={{
                background: copied ? "rgba(34,211,238,0.15)" : "rgba(192,38,211,0.15)",
                border: `1px solid ${copied ? CYAN : F600}`,
                borderRadius: 6, padding: "6px 12px", cursor: "pointer",
                color: copied ? CYAN : F400, fontSize: 12, fontWeight: 600,
                display: "flex", alignItems: "center", gap: 5, flexShrink: 0,
              }}
            >
              {copied ? <CheckCircle size={13} /> : <Copy size={13} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <button
            onClick={() => setNewSecret(null)}
            style={{ marginTop: 10, background: "none", border: "none", color: "#475569", fontSize: 12, cursor: "pointer" }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Issue new key form */}
      <div style={{
        display: "flex", gap: 10, marginBottom: 24, flexWrap: "wrap",
      }}>
        <input
          type="text"
          placeholder="Label (e.g. Production Feed)"
          value={newLabel}
          onChange={e => setNewLabel(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") issueKey(); }}
          style={{
            flex: 1, minWidth: 180,
            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 8, padding: "9px 14px", color: "#e2e8f0", fontSize: 13,
            outline: "none",
          }}
        />
        <button
          onClick={issueKey}
          disabled={issuing}
          style={{
            background: `linear-gradient(135deg, ${F600}, #9333ea)`,
            border: "none", borderRadius: 8, padding: "9px 18px",
            color: "#fff", fontSize: 13, fontWeight: 600, cursor: issuing ? "not-allowed" : "pointer",
            display: "flex", alignItems: "center", gap: 6, opacity: issuing ? 0.7 : 1,
          }}
        >
          <Plus size={14} />
          {issuing ? "Issuing…" : "Issue Key"}
        </button>
      </div>

      {error && (
        <p style={{ color: "#f87171", fontSize: 13, margin: "0 0 16px" }}>{error}</p>
      )}

      {/* Key list */}
      {loading ? (
        <p style={{ color: "#475569", fontSize: 13, textAlign: "center" }}>Loading…</p>
      ) : keys.length === 0 ? (
        <div style={{
          textAlign: "center", padding: "32px 0",
          borderTop: "1px solid rgba(255,255,255,0.05)",
        }}>
          <Key size={28} style={{ color: "#334155", marginBottom: 10 }} />
          <p style={{ color: "#475569", fontSize: 13, margin: 0 }}>No keys yet — issue one above.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          {keys.map((k, i) => (
            <div key={k.key_id} style={{
              display: "flex", alignItems: "center", gap: 12, padding: "12px 0",
              borderTop: i > 0 ? "1px solid rgba(255,255,255,0.05)" : "1px solid rgba(255,255,255,0.05)",
            }}>
              <div style={{
                width: 8, height: 8, borderRadius: "50%", flexShrink: 0,
                background: k.active ? "#22c55e" : "#ef4444",
                boxShadow: k.active ? "0 0 6px #22c55e" : "none",
              }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                  <span style={{ fontFamily: "monospace", fontSize: 12, color: "#e2e8f0" }}>
                    {k.key_id}
                  </span>
                  <span style={{
                    fontSize: 10, fontWeight: 700, letterSpacing: "0.08em",
                    color: tierBadgeColor[k.tier] ?? "#94a3b8",
                    background: `${tierBadgeColor[k.tier] ?? "#94a3b8"}18`,
                    border: `1px solid ${tierBadgeColor[k.tier] ?? "#94a3b8"}40`,
                    borderRadius: 4, padding: "1px 6px",
                  }}>
                    {k.tier.toUpperCase()}
                  </span>
                  {k.label !== "API Key" && (
                    <span style={{ fontSize: 11, color: "#64748b" }}>{k.label}</span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: "#475569", display: "flex", gap: 12 }}>
                  <span>Created {new Date(k.created_at).toLocaleDateString()}</span>
                  {k.last_used_at && (
                    <span>Last used {new Date(k.last_used_at).toLocaleDateString()}</span>
                  )}
                  {k.tier === "evaluate" && (
                    <span style={{ color: k.records_today >= 450 ? "#f59e0b" : "#475569" }}>
                      {k.records_today}/500 records today
                    </span>
                  )}
                </div>
              </div>
              {k.active && (
                <button
                  onClick={() => revokeKey(k.key_id)}
                  style={{
                    background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
                    borderRadius: 6, padding: "5px 8px", cursor: "pointer", color: "#f87171",
                    display: "flex", alignItems: "center", gap: 4, fontSize: 11, flexShrink: 0,
                  }}
                  title="Revoke key"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Integration snippet */}
      {(() => {
        const snippet = `curl -s -X POST /api/verigate2/run \\\n  -H "Authorization: Bearer vg2s_<your-key>" \\\n  -H "Content-Type: application/json" \\\n  -d '{"records":[{"ts":1700000000,"val":42.1}],"source_label":"sensor-feed"}'`;
        return (
          <div style={{
            marginTop: 24,
            background: "rgba(0,0,0,0.4)", border: "1px solid rgba(255,255,255,0.07)",
            borderRadius: 10, padding: "16px 18px",
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <p style={{ margin: 0, fontSize: 12, color: "#64748b", letterSpacing: "0.08em", fontWeight: 600 }}>
                INTEGRATION EXAMPLE
              </p>
              <button
                onClick={() => navigator.clipboard.writeText(snippet).catch(() => {})}
                style={{
                  display: "flex", alignItems: "center", gap: 5, padding: "3px 10px",
                  background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: 6, cursor: "pointer", color: "#94a3b8", fontSize: 11, fontWeight: 600,
                }}
                title="Copy curl snippet"
              >
                <Copy size={11} /> Copy
              </button>
            </div>
            <pre style={{ margin: 0, fontSize: 11, color: "#94a3b8", overflowX: "auto", lineHeight: 1.7 }}>
{snippet}
            </pre>
          </div>
        );
      })()}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function VeigateSquaredPricing() {
  const {
    userEmail: email,
    isLoaded,
    isSignedIn,
    apiSessionStatus,
    getApiToken,
  } = useAuth();
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const keysSectionRef = useRef<HTMLDivElement>(null);
  const API = getApiBase();

  // Auto-scroll to keys section on checkout success
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("checkout") === "success") {
      setTimeout(() => {
        keysSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 600);
    }
  }, []);

  async function startCheckout() {
    setCheckoutLoading(true);
    setCheckoutError("");
    try {
      const token = await getApiToken?.();
      if (!token) throw new Error("Your secure session could not be verified. Please sign in again.");
      const r = await fetch(`${API}/api/verigate2/checkout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const data = await r.json();
      if (r.ok && data.url) {
        window.location.href = data.url;
      } else {
        setCheckoutError(data.error ?? "Failed to start checkout.");
        setCheckoutLoading(false);
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : "Network error. Try again.");
      setCheckoutLoading(false);
    }
  }

  // Check URL params for checkout status
  const params = typeof window !== "undefined"
    ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const checkoutSuccess = params.get("checkout") === "success";
  const checkoutCancel  = params.get("checkout") === "cancel";

  return (
    <div style={{ minHeight: "100vh", background: "#07030f", color: "#fff", fontFamily: "inherit" }}>
      {/* Spectrum top bar */}
      <div style={{
        position: "fixed", top: 0, left: 0, right: 0, height: 3, zIndex: 100,
        background: "linear-gradient(90deg, #06b6d4, #a855f7, #ec4899, #f97316, #eab308, #22c55e, #06b6d4)",
      }} />

      {/* Hero */}
      <div style={{
        position: "relative", overflow: "hidden",
        padding: "100px 24px 80px",
        textAlign: "center",
      }}>
        <DotGrid />

        {/* Live badge */}
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 8,
          background: "rgba(192,38,211,0.12)",
          border: "1px solid rgba(192,38,211,0.35)",
          borderRadius: 99, padding: "6px 16px",
          fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: F300,
          marginBottom: 28,
        }}>
          <span style={{
            width: 7, height: 7, borderRadius: "50%",
            background: F400,
            animation: "vg2-pulse 2s ease-in-out infinite",
            boxShadow: `0 0 8px ${F400}`,
          }} />
          VERIGATE² · DUAL GATE ANALYSIS · PRICING
        </div>

        <h1 style={{ margin: "0 0 16px", fontSize: "clamp(32px, 6vw, 56px)", fontWeight: 800, lineHeight: 1.1 }}>
          <span style={{ color: F300 }}>Veri</span>
          <span style={{ color: "#e879f9", textShadow: `0 0 32px ${F600}` }}>Gate</span>
          <sup style={{
            fontSize: "0.45em", fontWeight: 900, color: F300,
            textShadow: `0 0 16px ${F400}`, verticalAlign: "super",
          }}>²</sup>
          {" "}
          <span style={{ color: "#fff" }}>Access</span>
        </h1>

        <p style={{
          margin: "0 auto 12px", maxWidth: 540,
          fontSize: 16, color: "#94a3b8", lineHeight: 1.6,
        }}>
          Two gates. One handshake. Choose the tier that matches your data volume.
        </p>

        <p style={{ fontSize: 12, color: "#475569", margin: "0 auto 40px" }}>
          GP-#1272–#1279 · FAM-VG2 · USPTO Pending
        </p>

        {/* Stats row */}
        {[
          { v: "7", l: "Gate A layers" },
          { v: "6", l: "Gate B layers" },
          { v: "5", l: "Verdicts" },
          { v: "50k", l: "Max records / API run" },
        ].map(s => (
          <span key={s.l} style={{
            display: "inline-block", margin: "0 20px 8px",
            textAlign: "center",
          }}>
            <span style={{ fontSize: 24, fontWeight: 800, color: F300, display: "block" }}>{s.v}</span>
            <span style={{ fontSize: 11, color: "#64748b", letterSpacing: "0.06em" }}>{s.l.toUpperCase()}</span>
          </span>
        ))}
      </div>

      {/* Checkout status banners */}
      {checkoutSuccess && (
        <div style={{
          maxWidth: 640, margin: "0 auto 24px", padding: "14px 20px",
          background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.4)",
          borderRadius: 10, display: "flex", alignItems: "center", gap: 10,
        }}>
          <CheckCircle size={16} style={{ color: "#22c55e" }} />
          <span style={{ color: "#86efac", fontSize: 14 }}>
            Checkout returned. Standard access depends on confirmed billing; check your key tier below.
          </span>
        </div>
      )}
      {checkoutCancel && (
        <div style={{
          maxWidth: 640, margin: "0 auto 24px", padding: "14px 20px",
          background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)",
          borderRadius: 10, display: "flex", alignItems: "center", gap: 10,
        }}>
          <AlertTriangle size={16} style={{ color: "#f87171" }} />
          <span style={{ color: "#fca5a5", fontSize: 14 }}>
            Checkout cancelled — no charge made.
          </span>
        </div>
      )}
      {checkoutError && (
        <div style={{ maxWidth: 640, margin: "0 auto 24px", textAlign: "center" }}>
          <p style={{ color: "#f87171", fontSize: 13 }}>{checkoutError}</p>
        </div>
      )}
      {checkoutLoading && (
        <div style={{ maxWidth: 640, margin: "0 auto 24px", textAlign: "center" }}>
          <p style={{ color: F300, fontSize: 13 }}>Redirecting to Stripe…</p>
        </div>
      )}

      {/* Tier cards */}
      <div style={{
        display: "flex", gap: 20, maxWidth: 960,
        margin: "0 auto 64px", padding: "0 24px",
        alignItems: "stretch", flexWrap: "wrap",
      }}>
        {TIERS.map(tier => (
          <TierCard
            key={tier.id}
            tier={tier}
            email={email}
            onStartCheckout={startCheckout}
          />
        ))}
      </div>

      {/* FAQ strip */}
      <div style={{
        maxWidth: 760, margin: "0 auto 64px", padding: "0 24px",
        display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16,
      }}>
        {[
          { q: "Can I upgrade mid-month?", a: "Yes. Stripe prorates to the day." },
          { q: "What formats does the API accept?", a: "JSON arrays and CSV with a header row." },
          { q: "Is the Evaluate tier time-limited?", a: "No — it's free forever, limited to 500 records/day." },
          { q: "Can I run on-prem?", a: "Enterprise tier includes full air-gap deployment." },
        ].map(f => (
          <div key={f.q} style={{
            background: "rgba(255,255,255,0.03)",
            border: "1px solid rgba(255,255,255,0.06)",
            borderRadius: 10, padding: "18px 20px",
          }}>
            <p style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 600, color: "#e2e8f0" }}>{f.q}</p>
            <p style={{ margin: 0, fontSize: 12, color: "#64748b", lineHeight: 1.6 }}>{f.a}</p>
          </div>
        ))}
      </div>

      {/* API key management */}
      <div ref={keysSectionRef} style={{
        maxWidth: 960, margin: "0 auto 80px", padding: "0 24px",
      }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            background: "rgba(192,38,211,0.08)", border: "1px solid rgba(192,38,211,0.2)",
            borderRadius: 99, padding: "5px 14px", fontSize: 11, fontWeight: 700,
            letterSpacing: "0.1em", color: "#a78bfa", marginBottom: 16,
          }}>
            <Key size={12} /> API KEY MANAGEMENT
          </div>
          <h2 style={{ margin: "0 0 8px", fontSize: 26, fontWeight: 700, color: "#fff" }}>
            Your API Keys
          </h2>
          <p style={{ margin: 0, fontSize: 14, color: "#64748b" }}>
            Keys are scoped to your account and tier. Secrets are shown once at creation.
          </p>
        </div>

        {!isLoaded ? (
          <p style={{ textAlign: "center", color: "#475569" }}>Loading…</p>
        ) : !isSignedIn ? (
          <div style={{
            textAlign: "center",
            background: "rgba(10,6,20,0.8)",
            border: "1px solid rgba(255,255,255,0.07)",
            borderRadius: 16, padding: "40px 32px",
            maxWidth: 440, margin: "0 auto",
          }}>
            <ShieldCheck size={32} style={{ color: F600, marginBottom: 16 }} />
            <p style={{ color: "#94a3b8", fontSize: 14, marginBottom: 20 }}>
              Sign in to issue and manage VeriGate² API keys.
            </p>
            <a
              href="/sign-in?redirect=/verigate-squared"
              style={{
                display: "inline-block",
                background: `linear-gradient(135deg, ${F600}, #9333ea)`,
                color: "#fff", fontSize: 14, fontWeight: 700,
                padding: "11px 28px", borderRadius: 8, textDecoration: "none",
              }}
            >
              Sign In
            </a>
          </div>
        ) : apiSessionStatus === "loading" ? (
          <p style={{ textAlign: "center", color: "#475569" }}>Verifying your secure session…</p>
        ) : apiSessionStatus === "error" ? (
          <div style={{
            textAlign: "center",
            background: "rgba(10,6,20,0.8)",
            border: "1px solid rgba(248,113,113,0.25)",
            borderRadius: 16, padding: "32px",
            maxWidth: 520, margin: "0 auto",
          }}>
            <AlertTriangle size={28} style={{ color: "#f87171", marginBottom: 12 }} />
            <p style={{ color: "#fca5a5", fontSize: 14, margin: 0 }}>
              Your sign-in is active, but we could not verify the secure API session. Refresh the page or sign in again to manage keys.
            </p>
          </div>
        ) : (
          <ApiKeyManager email={email} getApiToken={getApiToken ?? (async () => null)} />
        )}
      </div>

      {/* Compatible GP receipt chains */}
      <div style={{ maxWidth: 960, margin: "0 auto 64px", padding: "0 24px" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <p style={{
            fontSize: 11, fontWeight: 700, letterSpacing: "0.12em",
            color: "#64748b", marginBottom: 8,
          }}>
            COMPATIBLE GP RECEIPT CHAINS
          </p>
          <p style={{ fontSize: 14, color: "#475569", margin: 0 }}>
            VeriGate² is designed to ingest and dual-gate any GP sovereignty receipt chain.
          </p>
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 14,
        }}>
          {/* MINT — featured */}
          <a href="/guardian-qs/mint-networking" style={{ textDecoration: "none" }}>
            <div style={{
              background: "linear-gradient(140deg, rgba(192,38,211,0.12) 0%, rgba(20,184,166,0.08) 100%)",
              border: `1px solid ${F600}`,
              borderRadius: 12, padding: "18px 20px",
              cursor: "pointer", transition: "transform 0.15s",
              display: "flex", flexDirection: "column", gap: 8,
            }}
              onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.transform = "translateY(-3px)"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.transform = "translateY(0)"; }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{
                  fontSize: 10, fontWeight: 700, letterSpacing: "0.1em",
                  background: `linear-gradient(90deg, ${F600}, #0d9488)`,
                  WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
                }}>
                  FEATURED INTEGRATION
                </span>
                <span style={{
                  fontSize: 9, fontWeight: 700, letterSpacing: "0.1em", color: F300,
                  background: "rgba(192,38,211,0.15)", border: `1px solid ${F600}50`,
                  borderRadius: 4, padding: "2px 6px",
                }}>NEW</span>
              </div>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#fff" }}>
                MINT Networking
              </p>
              <p style={{ margin: 0, fontSize: 11, color: "#94a3b8", lineHeight: 1.5 }}>
                Layer 3 OT switch sovereignty. MNTSD-CR Merkle root of 7 receipt chains → Gate A structural + Gate B ISA/IEC 62443 · NERC CIP · CMMC L2 compliance attestation.
              </p>
              <p style={{ margin: 0, fontSize: 10, fontFamily: "monospace", color: "#475569" }}>
                MNTLS · MNTVR · MNTOB · MNTSC · MNTRL · MNTAR · MNTFW → MNTSD-CR
              </p>
            </div>
          </a>

          {[
            {
              href: "/linac-optical-lab",
              label: "FAM-LCC · Linac Comms Chain",
              sub: "Beam/interlock/payload governance. LCSD-CR dual ML-DSA-65 co-sig.",
              tags: "LCBC · LCDI · LCIL · LCSF · LCSD-CR",
            },
            {
              href: "/sovereign-messenger-service",
              label: "FAM-SMC · Sovereign Messenger",
              sub: "C2 message governance. SMSA/SMAU receipts per session epoch.",
              tags: "SMVG · SMRR · SMSA · SMC2 · SMSD-CR",
            },
            {
              href: "/gov-agent-chain",
              label: "FAM-GGA · Agent Governance",
              sub: "Cryptographic agent-watches-agent attestation chain.",
              tags: "GGAD · GGAV · GGAW · GGAP · GGASD-CR",
            },
          ].map(c => (
            <a key={c.href} href={c.href} style={{ textDecoration: "none" }}>
              <div style={{
                background: "rgba(255,255,255,0.025)",
                border: "1px solid rgba(255,255,255,0.07)",
                borderRadius: 12, padding: "18px 20px",
                cursor: "pointer", transition: "all 0.15s",
                display: "flex", flexDirection: "column", gap: 8, height: "100%",
              }}
                onMouseEnter={e => {
                  const d = e.currentTarget as HTMLDivElement;
                  d.style.borderColor = "rgba(192,38,211,0.3)";
                  d.style.transform = "translateY(-3px)";
                }}
                onMouseLeave={e => {
                  const d = e.currentTarget as HTMLDivElement;
                  d.style.borderColor = "rgba(255,255,255,0.07)";
                  d.style.transform = "translateY(0)";
                }}
              >
                <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "#e2e8f0" }}>{c.label}</p>
                <p style={{ margin: 0, fontSize: 11, color: "#64748b", lineHeight: 1.5 }}>{c.sub}</p>
                <p style={{ margin: 0, fontSize: 10, fontFamily: "monospace", color: "#334155" }}>{c.tags}</p>
              </div>
            </a>
          ))}
        </div>
      </div>

      {/* Back links */}
      <div style={{ textAlign: "center", paddingBottom: 60, display: "flex", gap: 24, justifyContent: "center", flexWrap: "wrap" }}>
        <a href="/products" style={{ color: "#475569", fontSize: 13, textDecoration: "none" }}>
          ← All Products
        </a>
        <a href="/guardianposse-grid/verigate-squared" style={{ color: F600, fontSize: 13, textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}>
          <GitMerge size={13} /> Open Dual Gate Tool
        </a>
      </div>

      <style>{`
        @keyframes vg2-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(0.85); }
        }
      `}</style>
    </div>
  );
}
