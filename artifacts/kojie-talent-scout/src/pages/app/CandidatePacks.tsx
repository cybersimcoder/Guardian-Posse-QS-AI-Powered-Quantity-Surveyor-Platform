import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Package, Plus, Trash2, Users, ChevronRight,
  Sparkles, Building2, Briefcase, Clock,
} from "lucide-react";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import {
  card, border, muted, text, teal, gold,
  btnPrimary, btnSecondary, inpStyle,
} from "@/lib/jobsShared";
import { AppLayout } from "@/components/layout/AppLayout";

type Pack = {
  id: number;
  name: string;
  role_title: string | null;
  client_company: string | null;
  description: string | null;
  status: "draft" | "ready" | "presented";
  member_count: number;
  created_at: string;
  updated_at: string;
};

const STATUS_STYLE: Record<string, { color: string; bg: string; border: string; label: string }> = {
  draft:     { color: gold,    bg: `${gold}18`,    border: `${gold}44`,    label: "DRAFT" },
  ready:     { color: teal,    bg: `${teal}18`,    border: `${teal}44`,    label: "READY" },
  presented: { color: "#a78bfa", bg: "#a78bfa18", border: "#a78bfa44", label: "PRESENTED" },
};

export default function CandidatePacks() {
  const [, setLocation] = useLocation();
  const [packs, setPacks] = useState<Pack[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", role_title: "", client_company: "", description: "" });

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs`, { headers: apiHeaders() });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setPacks(await r.json());
    } catch (e: any) {
      setError(e?.message || "Failed to load packs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify(form),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      setLocation(`/app/candidate-packs/${j.id}`);
    } catch (e: any) {
      setError(e?.message || "Failed to create pack");
      setCreating(false);
    }
  };

  const deletePack = async (id: number) => {
    if (!confirm("Delete this presentation pack? This cannot be undone.")) return;
    await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}`, {
      method: "DELETE", headers: apiHeaders(),
    });
    setPacks(p => p.filter(x => x.id !== id));
  };

  const relativeTime = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    if (diff < 60_000) return "just now";
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
    return `${Math.floor(diff / 86_400_000)}d ago`;
  };

  return (
    <AppLayout>
      <div style={{ color: text }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          {/* Header */}
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 8, flexWrap: "wrap" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                <Package size={20} color={teal} />
                <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Candidate Presentation Packs</h1>
              </div>
              <p style={{ color: muted, fontSize: 13, margin: 0, maxWidth: 680 }}>
                Curate candidates from your pipeline for a specific role and client. Each pack becomes an
                exportable, client-facing presentation — professional candidate cards with AI-written bios,
                fit scores, and contact details.
              </p>
            </div>
            <button
              style={{ ...btnPrimary, display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}
              onClick={() => setShowForm(v => !v)}
            >
              <Plus size={14} /> New Pack
            </button>
          </div>

          {/* How it works strip */}
          <div style={{
            background: `${teal}08`, border: `1px solid ${teal}22`, borderRadius: 10,
            padding: "10px 14px", marginBottom: 20, display: "flex", gap: 20,
            flexWrap: "wrap", alignItems: "center",
          }}>
            {[
              { icon: "1", label: "Create a pack for a role + client" },
              { icon: "2", label: "Add candidates from pipeline" },
              { icon: "3", label: "Generate AI bios per candidate" },
              { icon: "4", label: "Export polished PDF to client" },
            ].map((s, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{
                  width: 20, height: 20, borderRadius: "50%", background: `${teal}28`,
                  border: `1px solid ${teal}55`, display: "flex", alignItems: "center",
                  justifyContent: "center", fontSize: 10, color: teal, fontWeight: 700, flexShrink: 0,
                }}>
                  {s.icon}
                </div>
                <span style={{ fontSize: 12, color: muted }}>{s.label}</span>
                {i < 3 && <ChevronRight size={12} style={{ color: `rgba(255,255,255,0.2)` }} />}
              </div>
            ))}
          </div>

          {/* Create form */}
          {showForm && (
            <div style={{ background: card, border: `1px solid ${teal}44`, borderRadius: 12, padding: 18, marginBottom: 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <Sparkles size={14} color={teal} />
                <span style={{ fontSize: 13, fontWeight: 600 }}>Create presentation pack</span>
              </div>
              <div style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11, color: muted, display: "block", marginBottom: 4 }}>Pack name *</label>
                    <input
                      style={inpStyle}
                      placeholder="e.g. Senior Nuclear Engineers – SecureGrid Q3"
                      value={form.name}
                      onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: muted, display: "block", marginBottom: 4 }}>Client company</label>
                    <input
                      style={inpStyle}
                      placeholder="e.g. SecureGrid Corp"
                      value={form.client_company}
                      onChange={e => setForm(f => ({ ...f, client_company: e.target.value }))}
                    />
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 11, color: muted, display: "block", marginBottom: 4 }}>Role title</label>
                  <input
                    style={inpStyle}
                    placeholder="e.g. Senior Nuclear Engineer – Decommissioning"
                    value={form.role_title}
                    onChange={e => setForm(f => ({ ...f, role_title: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: muted, display: "block", marginBottom: 4 }}>Description / context (internal)</label>
                  <textarea
                    style={{ ...inpStyle, minHeight: 60, resize: "vertical", fontFamily: "inherit" }}
                    placeholder="Any context for this package — key requirements, client priorities, etc."
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  />
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <button style={btnSecondary} onClick={() => setShowForm(false)}>Cancel</button>
                  <button
                    style={{ ...btnPrimary, opacity: !form.name.trim() || creating ? 0.5 : 1 }}
                    disabled={!form.name.trim() || creating}
                    onClick={create}
                  >
                    {creating ? "Creating…" : "Create & open pack"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div style={{ marginBottom: 16, padding: 10, borderRadius: 8, background: "#ef444412", border: "1px solid #ef444444", color: "#fca5a5", fontSize: 12 }}>
              {error}
            </div>
          )}

          {/* Pack list */}
          {loading ? (
            <div style={{ color: muted, fontSize: 13 }}>Loading…</div>
          ) : packs.length === 0 ? (
            <div style={{
              background: card, border: `1px dashed ${border}`, borderRadius: 12,
              padding: 40, textAlign: "center", color: muted, fontSize: 13,
            }}>
              <Package size={32} style={{ color: `rgba(255,255,255,0.15)`, margin: "0 auto 12px" }} />
              <div style={{ fontWeight: 600, marginBottom: 6, color: text }}>No presentation packs yet</div>
              <div>Click <strong style={{ color: teal }}>New Pack</strong> to build your first candidate package for a client.</div>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {packs.map(p => {
                const ss = STATUS_STYLE[p.status] ?? STATUS_STYLE.draft;
                return (
                  <div
                    key={p.id}
                    style={{
                      background: card, border: `1px solid ${border}`, borderRadius: 12,
                      padding: "14px 16px", display: "flex", alignItems: "center", gap: 14,
                      transition: "border-color 150ms",
                    }}
                  >
                    {/* Icon */}
                    <div style={{
                      width: 40, height: 40, borderRadius: 10, background: `${teal}14`,
                      border: `1px solid ${teal}30`, display: "flex", alignItems: "center",
                      justifyContent: "center", flexShrink: 0,
                    }}>
                      <Package size={18} color={teal} />
                    </div>

                    {/* Main info */}
                    <Link href={`/app/candidate-packs/${p.id}`} style={{ flex: 1, minWidth: 0, textDecoration: "none", color: text }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</span>
                        <span style={{
                          fontSize: 9.5, padding: "1px 7px", borderRadius: 4,
                          color: ss.color, background: ss.bg, border: `1px solid ${ss.border}`,
                          fontFamily: "monospace", letterSpacing: 0.5,
                        }}>
                          {ss.label}
                        </span>
                      </div>
                      <div style={{ marginTop: 4, display: "flex", flexWrap: "wrap", gap: 10, fontSize: 12, color: muted }}>
                        {p.client_company && (
                          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <Building2 size={11} /> {p.client_company}
                          </span>
                        )}
                        {p.role_title && (
                          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <Briefcase size={11} /> {p.role_title}
                          </span>
                        )}
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <Users size={11} /> {p.member_count} candidate{p.member_count !== 1 ? "s" : ""}
                        </span>
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <Clock size={11} /> updated {relativeTime(p.updated_at)}
                        </span>
                      </div>
                    </Link>

                    {/* Actions */}
                    <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                      <Link
                        href={`/app/candidate-packs/${p.id}`}
                        style={{ ...btnSecondary, textDecoration: "none", padding: "6px 12px", fontSize: 12 }}
                      >
                        Open
                      </Link>
                      <button
                        onClick={() => deletePack(p.id)}
                        style={{ ...btnSecondary, padding: "6px 10px", fontSize: 11, color: "#fca5a5", borderColor: "#ef444444" }}
                        title="Delete pack"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
