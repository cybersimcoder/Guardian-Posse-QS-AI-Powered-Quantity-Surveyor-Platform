import { useEffect, useState } from "react";
import { escapePresentationText } from "@/lib/scoutPresentation";
import { Link } from "wouter";
import {
  ArrowLeft, Package, Plus, Trash2, Sparkles, Star, StarOff,
  Download, RefreshCw, Building2, Briefcase, Users, Edit2, Check,
  X, ChevronUp, ChevronDown, Mail, Linkedin, BarChart2, AlertTriangle,
  Printer, Eye, EyeOff,
} from "lucide-react";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import {
  bg, card, border, muted, text, teal, gold,
  btnPrimary, btnSecondary, inpStyle, selStyle,
} from "@/lib/jobsShared";
import { AppLayout } from "@/components/layout/AppLayout";

// ── Types ──────────────────────────────────────────────────────────────────────

type Member = {
  id: number;
  pack_id: number;
  resume_id: number | null;
  contact_id: number | null;
  pipeline_row_id: number | null;
  contact_name: string | null;
  contact_title: string | null;
  contact_company: string | null;
  contact_email: string | null;
  contact_linkedin: string | null;
  stage: string | null;
  bem_score: number | null;
  bio: string | null;
  bio_generated_at: string | null;
  notes: string | null;
  is_featured: boolean;
  sort_order: number;
  added_at: string;
};

type Pack = {
  id: number;
  name: string;
  role_title: string | null;
  client_company: string | null;
  description: string | null;
  status: "draft" | "ready" | "presented";
  members: Member[];
  created_at: string;
  updated_at: string;
};

type VaultCandidate = {
  resume_id: number;
  contact_id: number | null;
  filename: string;
  candidate_name: string | null;
  candidate_title: string | null;
  candidate_company: string | null;
  candidate_email: string | null;
  candidate_linkedin: string | null;
  created_at: string;
};

type PipelineRow = {
  id: number;
  contactId: number;
  contactName: string | null;
  contactTitle: string | null;
  contactCompany: string | null;
  contactEmail: string | null;
  stage: string;
  bemScore: number | null;
  sequenceName: string | null;
  roleTitle: string | null;
};

export function filterUnselectedVaultCandidates(
  candidates: VaultCandidate[],
  members: Pick<Member, "resume_id" | "contact_id">[],
): VaultCandidate[] {
  const resumeIds = new Set(members.map(member => member.resume_id).filter((value): value is number => value != null));
  const contactIds = new Set(members.map(member => member.contact_id).filter((value): value is number => value != null));
  return candidates.filter(candidate =>
    !resumeIds.has(candidate.resume_id) && (candidate.contact_id == null || !contactIds.has(candidate.contact_id))
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const FIT_COLOR = (score: number | null) => {
  if (score == null) return muted;
  if (score >= 75)   return "#34d399"; // emerald
  if (score >= 50)   return gold;
  return "#f87171"; // red
};

const STAGE_LABEL: Record<string, string> = {
  new: "New", contacted: "Contacted", replied: "Replied",
  qualified: "Qualified", interview: "Interview", offer: "Offer",
  hired: "Hired", rejected: "Rejected",
};

function Avatar({ name, size = 40 }: { name: string | null; size?: number }) {
  const initials = (name || "?")
    .split(" ").slice(0, 2).map(w => w[0]?.toUpperCase() ?? "").join("");
  const hue = [...(name || "X")].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `hsl(${hue},55%,28%)`,
      border: `2px solid hsl(${hue},55%,40%)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: size * 0.35, fontWeight: 700, color: "#fff",
      letterSpacing: 0.5,
    }}>
      {initials}
    </div>
  );
}

// ── Export ─────────────────────────────────────────────────────────────────────

export function buildExportHtml(pack: Pack, redactEmail: boolean): string {
  // All user-authored fields are text, never executable export markup.
  pack = { ...pack,
    name: escapePresentationText(pack.name),
    description: pack.description == null ? null : escapePresentationText(pack.description),
    role_title: pack.role_title == null ? null : escapePresentationText(pack.role_title),
    client_company: pack.client_company == null ? null : escapePresentationText(pack.client_company),
    members: pack.members.map(m => Object.fromEntries(Object.entries(m).map(([key, value]) =>
      [key, typeof value === "string" ? escapePresentationText(value) : value])) as Member),
  };
  const today = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const featured = pack.members.filter(m => m.is_featured);
  const standard = pack.members.filter(m => !m.is_featured);
  const ordered = [...featured, ...standard];

  const hue = (name: string | null) =>
    [...(name || "X")].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;

  const initials = (name: string | null) =>
    (name || "?").split(" ").slice(0, 2).map(w => w[0]?.toUpperCase() ?? "").join("");

  const fitBadge = (score: number | null) => {
    if (score == null) return "";
    const color = score >= 75 ? "#34d399" : score >= 50 ? "#f59e0b" : "#f87171";
    return `<span style="font-size:10px;padding:2px 7px;border-radius:4px;background:${color}22;border:1px solid ${color}55;color:${color};font-family:monospace;font-weight:700;">FIT ${score}</span>`;
  };

  const memberCards = ordered.map(m => `
    <div class="candidate-card ${m.is_featured ? "featured" : ""}">
      <div class="card-header">
        <div class="avatar" style="background:hsl(${hue(m.contact_name)},50%,30%);border:2px solid hsl(${hue(m.contact_name)},50%,42%);">
          ${initials(m.contact_name)}
        </div>
        <div class="card-identity">
          <div class="candidate-name">
            ${m.contact_name || "Candidate"}
            ${m.is_featured ? '<span class="star-badge">★ Featured</span>' : ""}
          </div>
          <div class="candidate-title">${[m.contact_title, m.contact_company].filter(Boolean).join(" · ") || "—"}</div>
          <div class="card-meta">
            ${m.stage ? `<span class="meta-chip">${STAGE_LABEL[m.stage] ?? m.stage}</span>` : ""}
            ${fitBadge(m.bem_score)}
          </div>
        </div>
      </div>
      ${m.bio ? `<div class="candidate-bio">${m.bio}</div>` : ""}
      <div class="contact-row">
        ${!redactEmail && m.contact_email ? `<span class="contact-item">✉ ${m.contact_email}</span>` : ""}
        ${redactEmail && m.contact_email ? `<span class="contact-item contact-redacted">✉ [provided upon request]</span>` : ""}
        ${m.contact_linkedin ? `<span class="contact-item">in ${m.contact_linkedin.replace(/^https?:\/\/(www\.)?linkedin\.com\//i, "").replace(/\/$/, "")}</span>` : ""}
      </div>
    </div>
  `).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${pack.name} — Candidate Presentation Pack</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Inter', system-ui, sans-serif;
    background: #ffffff;
    color: #0f172a;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .page { max-width: 860px; margin: 0 auto; padding: 0 32px; }

  /* ── Cover ── */
  .cover {
    background: linear-gradient(135deg, #06182b 0%, #0e2339 50%, #0a3045 100%);
    color: #fff;
    padding: 60px 48px;
    min-height: 300px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: relative;
    overflow: hidden;
    page-break-after: always;
  }
  .cover::before {
    content: "";
    position: absolute;
    top: -80px; right: -80px;
    width: 320px; height: 320px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(0,229,255,0.12) 0%, transparent 70%);
  }
  .cover-brand {
    font-size: 10px;
    letter-spacing: 3px;
    text-transform: uppercase;
    color: rgba(0,229,255,0.75);
    font-weight: 600;
    margin-bottom: 32px;
  }
  .cover-title {
    font-size: 34px;
    font-weight: 800;
    line-height: 1.15;
    color: #fff;
    margin-bottom: 12px;
  }
  .cover-subtitle {
    font-size: 13px;
    color: rgba(255,255,255,0.98);
    margin-bottom: 32px;
    line-height: 1.6;
    max-width: 520px;
  }
  .cover-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 24px;
    font-size: 12px;
    color: rgba(255,255,255,0.98);
    border-top: 1px solid rgba(255,255,255,0.12);
    padding-top: 24px;
    margin-top: 24px;
  }
  .cover-meta-item strong { color: #00e5ff; display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 2px; }
  .cover-count {
    margin-top: 16px;
    font-size: 13px;
    color: rgba(0,229,255,0.85);
    font-weight: 600;
  }

  /* ── Section header ── */
  .section-header {
    padding: 28px 0 14px;
    border-bottom: 2px solid #e2e8f0;
    margin-bottom: 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .section-title {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 2px;
    text-transform: uppercase;
    color: #64748b;
  }
  .section-count {
    font-size: 11px;
    color: #94a3b8;
    font-family: monospace;
  }

  /* ── Candidate card ── */
  .candidate-card {
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 20px;
    margin-bottom: 16px;
    background: #fff;
    break-inside: avoid;
  }
  .candidate-card.featured {
    border-color: rgba(0,229,255,0.45);
    background: linear-gradient(135deg, #f0fdff 0%, #fff 100%);
    box-shadow: 0 2px 12px rgba(0,229,255,0.08);
  }
  .card-header {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    margin-bottom: 12px;
  }
  .avatar {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 17px;
    font-weight: 700;
    color: #fff;
    flex-shrink: 0;
  }
  .card-identity { flex: 1; min-width: 0; }
  .candidate-name {
    font-size: 16px;
    font-weight: 700;
    color: #0f172a;
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 3px;
  }
  .star-badge {
    font-size: 9px;
    padding: 1px 7px;
    border-radius: 4px;
    background: rgba(0,229,255,0.12);
    border: 1px solid rgba(0,229,255,0.4);
    color: #0891b2;
    font-weight: 700;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }
  .candidate-title {
    font-size: 13px;
    color: #475569;
    margin-bottom: 6px;
  }
  .card-meta {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
  }
  .meta-chip {
    font-size: 10px;
    padding: 2px 7px;
    border-radius: 4px;
    background: #f1f5f9;
    border: 1px solid #e2e8f0;
    color: #64748b;
    font-weight: 500;
  }
  .candidate-bio {
    font-size: 13px;
    line-height: 1.65;
    color: #334155;
    padding: 12px 14px;
    background: #f8fafc;
    border-radius: 8px;
    border-left: 3px solid #00e5ff;
    margin-bottom: 10px;
  }
  .contact-row {
    display: flex;
    gap: 16px;
    flex-wrap: wrap;
    font-size: 11px;
    color: #64748b;
    padding-top: 8px;
    border-top: 1px solid #f1f5f9;
  }
  .contact-item { display: flex; align-items: center; gap: 4px; }
  .contact-redacted { font-style: italic; color: #94a3b8; }

  /* ── Footer ── */
  .footer {
    margin-top: 40px;
    padding: 24px 0;
    border-top: 1px solid #e2e8f0;
    font-size: 10px;
    color: #94a3b8;
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
  }

  /* ── Print ── */
  @media print {
    body { background: #fff; }
    .cover { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .candidate-card { break-inside: avoid; }
  }
</style>
</head>
<body>
  <!-- Cover -->
  <div class="cover">
    <div>
      <div class="cover-brand">Kojie Talent Scout · Candidate Presentation Package</div>
      <div class="cover-title">${pack.name}</div>
      <div class="cover-subtitle" style="white-space:pre-wrap;overflow-wrap:anywhere">
        ${pack.description || `Curated candidate shortlist for the ${pack.role_title || "specified role"}${pack.client_company ? ` at ${pack.client_company}` : ""}.`}
      </div>
    </div>
    <div>
      <div class="cover-count">${ordered.length} candidate${ordered.length !== 1 ? "s" : ""} · ${featured.length} featured</div>
      <div class="cover-meta">
        ${pack.client_company ? `<div class="cover-meta-item"><strong>Client</strong>${pack.client_company}</div>` : ""}
        ${pack.role_title ? `<div class="cover-meta-item"><strong>Role</strong>${pack.role_title}</div>` : ""}
        <div class="cover-meta-item"><strong>Prepared</strong>${today}</div>
        <div class="cover-meta-item"><strong>Status</strong>${pack.status.toUpperCase()}</div>
      </div>
    </div>
  </div>

  <!-- Candidates -->
  <div class="page">
    ${featured.length > 0 ? `
    <div class="section-header">
      <div class="section-title">★ Featured Candidates</div>
      <div class="section-count">${featured.length} of ${ordered.length}</div>
    </div>
    ${featured.map(m => memberCards.split("<!-- SPLIT -->")[0]).join("")}` : ""}

    ${standard.length > 0 ? `
    <div class="section-header" style="margin-top: ${featured.length > 0 ? "32px" : "0"};">
      <div class="section-title">${featured.length > 0 ? "Additional Candidates" : "Candidates"}</div>
      <div class="section-count">${standard.length} candidate${standard.length !== 1 ? "s" : ""}</div>
    </div>` : ""}

    ${memberCards}

    <div class="footer">
      <span>Prepared by Kojie Talent Scout · ${today}</span>
      <span>Confidential — for ${pack.client_company || "client"} review only</span>
    </div>
  </div>
</body>
</html>`;
}

// ── Main Component ─────────────────────────────────────────────────────────────

export default function CandidatePack({ id }: { id: number }) {
  const [pack, setPack] = useState<Pack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vaultCandidates, setVaultCandidates] = useState<VaultCandidate[]>([]);
  const [vaultPage, setVaultPage] = useState(1);
  const [vaultSearch, setVaultSearch] = useState("");
  const [vaultHasMore, setVaultHasMore] = useState(false);
  const [vaultTotal, setVaultTotal] = useState(0);
  const [vaultLoaded, setVaultLoaded] = useState(false);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [pipeline, setPipeline] = useState<PipelineRow[]>([]);
  const [pipelineLoaded, setPipelineLoaded] = useState(false);
  const [pipelineLoading, setPipelineLoading] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [selectionSource, setSelectionSource] = useState<"vault" | "pipeline">("vault");
  const [addSearch, setAddSearch] = useState("");
  const [selectedResumeId, setSelectedResumeId] = useState<number | null>(null);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [generatingBioFor, setGeneratingBioFor] = useState<number | null>(null);
  const [editingMeta, setEditingMeta] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaForm, setMetaForm] = useState({ name: "", role_title: "", client_company: "", description: "", status: "draft" });
  const [editingNotes, setEditingNotes] = useState<number | null>(null);
  const [notesValue, setNotesValue] = useState("");
  const [redactEmail, setRedactEmail] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const p: Pack = await r.json();
      setPack(p);
      setMetaForm({
        name: p.name,
        role_title: p.role_title ?? "",
        client_company: p.client_company ?? "",
        description: p.description ?? "",
        status: p.status,
      });
    } catch (e: any) {
      setError(e?.message || "Failed to load pack");
    } finally {
      setLoading(false);
    }
  };

  const loadVaultCandidates = async (page = 1, search = addSearch) => {
    if ((vaultLoaded && page === vaultPage && search === vaultSearch) || vaultLoading) return;
    setVaultLoading(true);
    setSelectionError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "50" });
      if (search.trim()) params.set("search", search.trim());
      const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}/resume-vault?${params}`, { headers: apiHeaders() });
      const body = await r.json();
      if (!r.ok) throw new Error(body?.error || `HTTP ${r.status}`);
      if (!Array.isArray(body?.candidates) || typeof body.hasMore !== "boolean") {
        throw new Error("Unexpected Resume Vault response");
      }
      setVaultCandidates(body.candidates);
      setVaultPage(body.page);
      setVaultSearch(search);
      setVaultHasMore(body.hasMore);
      setVaultTotal(body.total);
      setVaultLoaded(true);
    } catch (e: any) {
      setSelectionError(e?.message || "Failed to load candidate resumes");
    } finally {
      setVaultLoading(false);
    }
  };

  const loadPipeline = async () => {
    if (pipelineLoaded || pipelineLoading) return;
    setPipelineLoading(true);
    setSelectionError(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/pipeline`, { headers: apiHeaders() });
      const body = await r.json();
      if (!r.ok) throw new Error(body?.error || `HTTP ${r.status}`);
      if (!Array.isArray(body)) throw new Error("Unexpected pipeline response");
      setPipeline(body);
      setPipelineLoaded(true);
    } catch (e: any) {
      setSelectionError(e?.message || "Failed to load pipeline candidates");
    } finally {
      setPipelineLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);
  useEffect(() => {
    if (!showAddPanel || selectionSource !== "vault" || !vaultLoaded || vaultLoading) return;
    const timer = window.setTimeout(() => {
      setSelectedResumeId(null);
      loadVaultCandidates(1, addSearch);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [addSearch, selectionSource, showAddPanel, vaultLoaded, vaultLoading]);

  // Save meta
  const saveMeta = async () => {
    if (!pack) return;
    setSavingMeta(true);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify(metaForm),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error);
      setPack(p => p ? { ...p, ...j } : p);
      setEditingMeta(false);
    } catch (e: any) {
      alert(e?.message || "Save failed");
    } finally {
      setSavingMeta(false);
    }
  };

  // Add a selected candidate resume from the owner's Resume Vault.
  const addVaultCandidate = async (candidate: VaultCandidate) => {
    setAddingId(candidate.resume_id);
    setSelectionError(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}/resume-vault/${candidate.resume_id}`, {
        method: "POST",
        headers: apiHeaders(),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      setPack(p => p ? { ...p, members: [...p.members, j] } : p);
      setSelectedResumeId(null);
    } catch (e: any) {
      setSelectionError(e?.message || "Failed to add candidate");
    } finally {
      setAddingId(null);
    }
  };

  // Keep the existing pipeline picker as a second member source.
  const addPipelineCandidate = async (row: PipelineRow) => {
    setAddingId(row.id);
    setSelectionError(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({
          contact_id: row.contactId,
          pipeline_row_id: row.id,
          contact_name: row.contactName,
          contact_title: row.contactTitle,
          contact_company: row.contactCompany,
          contact_email: row.contactEmail,
          stage: row.stage,
          bem_score: row.bemScore,
        }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body?.error || `HTTP ${r.status}`);
      setPack(p => p ? { ...p, members: [...p.members, body] } : p);
    } catch (e: any) {
      setSelectionError(e?.message || "Failed to add pipeline candidate");
    } finally {
      setAddingId(null);
    }
  };

  // Remove candidate
  const removeMember = async (mid: number) => {
    if (!confirm("Remove this candidate from the pack?")) return;
    await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}/members/${mid}`, {
      method: "DELETE", headers: apiHeaders(),
    });
    setPack(p => p ? { ...p, members: p.members.filter(m => m.id !== mid) } : p);
  };

  // Toggle featured
  const toggleFeatured = async (m: Member) => {
    const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}/members/${m.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...apiHeaders() },
      body: JSON.stringify({ is_featured: !m.is_featured }),
    });
    if (r.ok) {
      const j = await r.json();
      setPack(p => p ? { ...p, members: p.members.map(x => x.id === m.id ? j : x) } : p);
    }
  };

  // Save notes
  const saveNotes = async (mid: number) => {
    const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}/members/${mid}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...apiHeaders() },
      body: JSON.stringify({ notes: notesValue }),
    });
    if (r.ok) {
      const j = await r.json();
      setPack(p => p ? { ...p, members: p.members.map(x => x.id === mid ? j : x) } : p);
    }
    setEditingNotes(null);
  };

  // Move order
  const moveOrder = async (mid: number, dir: "up" | "down") => {
    if (!pack) return;
    const members = [...pack.members].sort((a, b) => a.sort_order - b.sort_order);
    const idx = members.findIndex(m => m.id === mid);
    if (dir === "up" && idx === 0) return;
    if (dir === "down" && idx === members.length - 1) return;
    const swap = dir === "up" ? idx - 1 : idx + 1;
    [members[idx].sort_order, members[swap].sort_order] = [members[swap].sort_order, members[idx].sort_order];
    setPack(p => p ? { ...p, members } : p);
    await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}/members/reorder`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...apiHeaders() },
      body: JSON.stringify({ order: [...members].sort((a, b) => a.sort_order - b.sort_order).map(m => m.id) }),
    });
  };

  // Generate AI bio
  const generateBio = async (mid: number) => {
    setGeneratingBioFor(mid);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/candidate-packs/${id}/members/${mid}/bio`, {
        method: "POST", headers: apiHeaders(),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error);
      setPack(p => p ? { ...p, members: p.members.map(x => x.id === mid ? j : x) } : p);
    } catch (e: any) {
      alert("Bio generation failed: " + (e?.message || "Unknown error"));
    } finally {
      setGeneratingBioFor(null);
    }
  };

  // Generate all missing bios
  const generateAllBios = async () => {
    if (!pack) return;
    const missing = pack.members.filter(m => !m.bio);
    for (const m of missing) {
      await generateBio(m.id);
    }
  };

  // Export
  const exportPack = () => {
    if (!pack) return;
    setExporting(true);
    try {
      const html = buildExportHtml(pack, redactEmail);
      const win = window.open("", "_blank");
      if (!win) { alert("Pop-up blocked — please allow pop-ups for this site."); return; }
      win.document.write(html);
      win.document.close();
      setTimeout(() => { win.print(); }, 600);
    } finally {
      setExporting(false);
    }
  };

  if (loading) return <AppLayout><div style={{ color: muted, fontSize: 13 }}>Loading pack…</div></AppLayout>;
  if (!pack) return (
    <AppLayout>
      <div style={{ color: text }}>
        <div style={{ color: "#fca5a5", marginBottom: 12 }}>{error || "Pack not found"}</div>
        <Link href="/app/candidate-packs" style={{ ...btnSecondary, textDecoration: "none" }}>
          <ArrowLeft size={12} /> Back to packs
        </Link>
      </div>
    </AppLayout>
  );

  const sortedMembers = [...pack.members].sort((a, b) => a.sort_order - b.sort_order);
  const featuredCount = pack.members.filter(m => m.is_featured).length;
  const biosCount = pack.members.filter(m => m.bio).length;

  // Filter exact Vault records already linked by resume_id, including records
  // whose contact_id is null. Keep the contact filter for the pipeline picker.
  const alreadyResumeIds = new Set(pack.members.map(m => m.resume_id).filter((value): value is number => value != null));
  const alreadyIds = new Set(pack.members.map(m => m.contact_id).filter((value): value is number => value != null));
  const filtered = filterUnselectedVaultCandidates(vaultCandidates, pack.members).filter(candidate => {
    if (!addSearch.trim()) return true;
    const q = addSearch.toLowerCase();
    return (
      candidate.candidate_name?.toLowerCase().includes(q) ||
      candidate.candidate_title?.toLowerCase().includes(q) ||
      candidate.candidate_company?.toLowerCase().includes(q) ||
      candidate.candidate_email?.toLowerCase().includes(q) ||
      candidate.filename.toLowerCase().includes(q)
    );
  });
  const filteredPipeline = pipeline.filter(row => {
    if (alreadyIds.has(row.contactId)) return false;
    if (!addSearch.trim()) return true;
    const q = addSearch.toLowerCase();
    return row.contactName?.toLowerCase().includes(q)
      || row.contactTitle?.toLowerCase().includes(q)
      || row.contactCompany?.toLowerCase().includes(q)
      || row.stage?.toLowerCase().includes(q);
  });
  const selectedCandidate = vaultCandidates.find(candidate => candidate.resume_id === selectedResumeId) ?? null;

  const STATUS_OPTIONS = ["draft", "ready", "presented"];

  return (
    <AppLayout>
      <div style={{ color: text }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>

          {/* Header */}
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 20, flexWrap: "wrap" }}>
            <Link href="/app/candidate-packs" style={{ ...btnSecondary, textDecoration: "none", padding: "8px 12px" }}>
              <ArrowLeft size={13} /> All packs
            </Link>

            <div style={{ flex: 1, minWidth: 0 }}>
              {editingMeta ? (
                <div style={{ background: card, border: `1px solid ${teal}55`, borderRadius: 12, padding: 16, display: "grid", gap: 10 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 11, color: muted, display: "block", marginBottom: 4 }}>Pack name</label>
                      <input style={inpStyle} value={metaForm.name} onChange={e => setMetaForm(f => ({ ...f, name: e.target.value }))} />
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: muted, display: "block", marginBottom: 4 }}>Status</label>
                      <select style={selStyle} value={metaForm.status} onChange={e => setMetaForm(f => ({ ...f, status: e.target.value }))}>
                        {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
                      </select>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 11, color: muted, display: "block", marginBottom: 4 }}>Client company</label>
                      <input style={inpStyle} value={metaForm.client_company} onChange={e => setMetaForm(f => ({ ...f, client_company: e.target.value }))} />
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: muted, display: "block", marginBottom: 4 }}>Role title</label>
                      <input style={inpStyle} value={metaForm.role_title} onChange={e => setMetaForm(f => ({ ...f, role_title: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: muted, display: "block", marginBottom: 4 }}>Description / context</label>
                    <textarea
                      style={{ ...inpStyle, minHeight: 54, resize: "vertical", fontFamily: "inherit" }}
                      value={metaForm.description}
                      onChange={e => setMetaForm(f => ({ ...f, description: e.target.value }))}
                    />
                  </div>
                  <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                    <button style={btnSecondary} onClick={() => setEditingMeta(false)}>Cancel</button>
                    <button style={{ ...btnPrimary, opacity: savingMeta ? 0.5 : 1 }} onClick={saveMeta} disabled={savingMeta}>
                      {savingMeta ? "Saving…" : "Save changes"}
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
                    <h1 style={{ fontSize: 21, fontWeight: 700, margin: 0 }}>{pack.name}</h1>
                    <StatusPill status={pack.status} />
                    <button onClick={() => setEditingMeta(true)} style={{ ...btnSecondary, padding: "4px 8px", fontSize: 11 }}>
                      <Edit2 size={11} /> Edit
                    </button>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 12, fontSize: 12.5, color: muted }}>
                    {pack.client_company && <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Building2 size={12} /> {pack.client_company}</span>}
                    {pack.role_title && <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Briefcase size={12} /> {pack.role_title}</span>}
                    <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Users size={12} /> {pack.members.length} candidate{pack.members.length !== 1 ? "s" : ""}</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Star size={12} /> {featuredCount} featured</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Sparkles size={12} /> {biosCount}/{pack.members.length} bios</span>
                  </div>
                  {pack.description && (
                    <p style={{ fontSize: 12.5, color: muted, marginTop: 6, maxWidth: 680, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{pack.description}</p>
                  )}
                </div>
              )}
            </div>

            {/* Export actions */}
            <div style={{ display: "flex", gap: 8, flexShrink: 0, flexWrap: "wrap", alignItems: "flex-start" }}>
              {pack.members.some(m => !m.bio) && (
                <button
                  onClick={generateAllBios}
                  style={{ ...btnSecondary, borderColor: `${teal}44`, color: teal, fontSize: 12 }}
                >
                  <Sparkles size={12} /> Generate {pack.members.filter(m => !m.bio).length} missing bio{pack.members.filter(m => !m.bio).length !== 1 ? "s" : ""}
                </button>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  onClick={() => setRedactEmail(v => !v)}
                  style={{ ...btnSecondary, padding: "6px 10px", fontSize: 11 }}
                  title={redactEmail ? "Email shown in export" : "Email redacted in export"}
                >
                  {redactEmail ? <EyeOff size={12} /> : <Eye size={12} />}
                  <span style={{ marginLeft: 4 }}>{redactEmail ? "Redacted" : "Show email"}</span>
                </button>
                <button
                  onClick={exportPack}
                  disabled={(pack.members.length === 0 && !pack.description) || exporting}
                  style={{
                    ...btnPrimary,
                    display: "flex", alignItems: "center", gap: 6,
                    opacity: pack.members.length === 0 ? 0.4 : 1,
                  }}
                >
                  <Printer size={13} /> Export PDF
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div style={{ marginBottom: 14, padding: 10, borderRadius: 8, background: "#ef444412", border: "1px solid #ef444444", color: "#fca5a5", fontSize: 12 }}>
              {error}
            </div>
          )}

          {/* Two-column layout */}
          <div style={{ display: "grid", gridTemplateColumns: showAddPanel ? "1fr 340px" : "1fr", gap: 20, alignItems: "start" }}>

            {/* Candidate cards */}
            <div>
              {/* Add button */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
                <span style={{ fontSize: 12, color: muted, fontVariantNumeric: "tabular-nums" }}>
                  {sortedMembers.length === 0 ? "No candidates yet" : `${sortedMembers.length} candidate${sortedMembers.length !== 1 ? "s" : ""}`}
                </span>
                <div style={{ flex: 1 }} />
                <button
                  onClick={() => {
                    if (!showAddPanel) {
                      if (selectionSource === "vault") loadVaultCandidates();
                      else loadPipeline();
                    }
                    setShowAddPanel(v => !v);
                  }}
                  style={{ ...btnPrimary, display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}
                >
                  <Plus size={13} /> {showAddPanel ? "Close panel" : "Add candidates"}
                </button>
              </div>

              {sortedMembers.length === 0 ? (
                <div style={{
                  background: card, border: `1px dashed ${border}`, borderRadius: 12,
                  padding: 40, textAlign: "center", color: muted, fontSize: 13,
                }}>
                  <Users size={32} style={{ color: `rgba(255,255,255,0.12)`, margin: "0 auto 12px" }} />
                  <div style={{ fontWeight: 600, color: text, marginBottom: 6 }}>No candidates in this pack</div>
                  <div>Click <strong style={{ color: teal }}>Add candidates</strong> to choose a Resume Vault upload or pipeline candidate.</div>
                </div>
              ) : (
                <div style={{ display: "grid", gap: 12 }}>
                  {sortedMembers.map((m, idx) => (
                    <MemberCard
                      key={m.id}
                      m={m}
                      idx={idx}
                      total={sortedMembers.length}
                      packId={id}
                      generatingBio={generatingBioFor === m.id}
                      editingNotes={editingNotes === m.id}
                      notesValue={notesValue}
                      onGenerateBio={() => generateBio(m.id)}
                      onToggleFeatured={() => toggleFeatured(m)}
                      onRemove={() => removeMember(m.id)}
                      onMoveUp={() => moveOrder(m.id, "up")}
                      onMoveDown={() => moveOrder(m.id, "down")}
                      onEditNotes={() => { setEditingNotes(m.id); setNotesValue(m.notes ?? ""); }}
                      onSaveNotes={() => saveNotes(m.id)}
                      onCancelNotes={() => setEditingNotes(null)}
                      onNotesChange={setNotesValue}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Add panel */}
            {showAddPanel && (
              <div style={{
                background: card, border: `1px solid ${border}`, borderRadius: 12,
                padding: 16, position: "sticky", top: 16,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <Plus size={13} color={teal} />
                  <span style={{ fontSize: 13, fontWeight: 600 }}>Add candidates</span>
                </div>
                <div role="tablist" aria-label="Candidate source" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 10 }}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectionSource === "vault"}
                    onClick={() => { setSelectionSource("vault"); loadVaultCandidates(); }}
                    style={{
                      ...btnSecondary, justifyContent: "center", fontSize: 11,
                      borderColor: selectionSource === "vault" ? `${teal}66` : border,
                      color: selectionSource === "vault" ? teal : muted,
                    }}
                  >
                    Resume Vault
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectionSource === "pipeline"}
                    onClick={() => { setSelectionSource("pipeline"); loadPipeline(); }}
                    style={{
                      ...btnSecondary, justifyContent: "center", fontSize: 11,
                      borderColor: selectionSource === "pipeline" ? `${teal}66` : border,
                      color: selectionSource === "pipeline" ? teal : muted,
                    }}
                  >
                    Pipeline
                  </button>
                </div>
                <input
                  style={{ ...inpStyle, marginBottom: 10, width: "100%" }}
                  placeholder={selectionSource === "vault"
                    ? "Search by name, title, company, or filename…"
                    : "Search by name, title, company…"}
                  value={addSearch}
                  onChange={e => setAddSearch(e.target.value)}
                />
                {selectionError && (
                  <div role="alert" style={{ color: "#fca5a5", fontSize: 12, padding: "8px 0" }}>{selectionError}</div>
                )}
                {selectionSource === "vault" ? (
                  <div>
                    {vaultLoading ? (
                      <div style={{ color: muted, fontSize: 12, padding: "10px 0" }}>Loading Resume Vault…</div>
                    ) : vaultLoaded && filtered.length === 0 ? (
                      <div style={{ color: muted, fontSize: 12, padding: "10px 0" }}>
                        {addSearch ? "No matching resumes on this page." : vaultTotal === 0
                          ? "No uploaded candidate resumes are available in your Resume Vault."
                          : "No unselected candidate resumes on this page."}
                      </div>
                    ) : !vaultLoaded ? (
                      <div style={{ color: muted, fontSize: 12, padding: "10px 0" }}>
                        {selectionError ? "Resume list could not be loaded. Try selecting Resume Vault again." : "Loading Resume Vault…"}
                      </div>
                    ) : (
                      <div style={{ display: "grid", gap: 6, maxHeight: 520, overflowY: "auto" }}>
                        {filtered.map(candidate => (
                        <button
                          key={candidate.resume_id}
                          type="button"
                          aria-pressed={selectedResumeId === candidate.resume_id}
                          onClick={() => setSelectedResumeId(candidate.resume_id)}
                          style={{
                            background: selectedResumeId === candidate.resume_id ? `${teal}12` : bg,
                            border: `1px solid ${selectedResumeId === candidate.resume_id ? `${teal}66` : border}`,
                            borderRadius: 8, padding: "10px 12px", display: "flex", alignItems: "center",
                            gap: 10, textAlign: "left", color: text, cursor: "pointer",
                          }}
                        >
                          <Avatar name={candidate.candidate_name} size={32} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {candidate.candidate_name || candidate.filename || "Unnamed candidate"}
                            </div>
                            <div style={{ fontSize: 11, color: muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {[candidate.candidate_title, candidate.candidate_company].filter(Boolean).join(" · ") || candidate.filename}
                            </div>
                          </div>
                          <span style={{ fontSize: 10, color: selectedResumeId === candidate.resume_id ? teal : muted }}>
                            {selectedResumeId === candidate.resume_id ? "Selected" : "Select"}
                          </span>
                        </button>
                        ))}
                      </div>
                    )}
                    {vaultLoaded && (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 10 }}>
                        <span style={{ fontSize: 11, color: muted }}>
                          Page {vaultPage} · {vaultTotal} resume{vaultTotal === 1 ? "" : "s"}
                        </span>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button
                            type="button"
                            disabled={vaultPage <= 1 || vaultLoading}
                            onClick={() => { setSelectedResumeId(null); loadVaultCandidates(vaultPage - 1, addSearch); }}
                            style={{ ...btnSecondary, padding: "6px 10px", opacity: vaultPage <= 1 ? 0.5 : 1 }}
                          >Previous</button>
                          <button
                            type="button"
                            disabled={!vaultHasMore || vaultLoading}
                            onClick={() => { setSelectedResumeId(null); loadVaultCandidates(vaultPage + 1, addSearch); }}
                            style={{ ...btnSecondary, padding: "6px 10px", opacity: !vaultHasMore ? 0.5 : 1 }}
                          >Next</button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : pipelineLoading ? (
                  <div style={{ color: muted, fontSize: 12, padding: "10px 0" }}>Loading pipeline…</div>
                ) : pipelineLoaded && filteredPipeline.length === 0 ? (
                  <div style={{ color: muted, fontSize: 12, padding: "10px 0" }}>
                    {addSearch ? "No matching pipeline candidates." : pipeline.length === 0
                      ? "No candidates are available in your pipeline."
                      : "All pipeline candidates are already in this pack."}
                  </div>
                ) : !pipelineLoaded ? (
                  <div style={{ color: muted, fontSize: 12, padding: "10px 0" }}>
                    {selectionError ? "Pipeline could not be loaded. Try selecting Pipeline again." : "Loading pipeline…"}
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 6, maxHeight: 520, overflowY: "auto" }}>
                    {filteredPipeline.map(row => (
                      <div key={row.id} style={{
                        background: bg, border: `1px solid ${border}`, borderRadius: 8,
                        padding: "10px 12px", display: "flex", alignItems: "center", gap: 10,
                      }}>
                        <Avatar name={row.contactName} size={32} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {row.contactName || "Unnamed"}
                          </div>
                          <div style={{ fontSize: 11, color: muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {[row.contactTitle, row.contactCompany].filter(Boolean).join(" · ") || "—"}
                          </div>
                          <div style={{ fontSize: 10.5, color: muted, marginTop: 2, display: "flex", gap: 6 }}>
                            <span style={{ color: STAGE_COLOR(row.stage) }}>{STAGE_LABEL[row.stage] ?? row.stage}</span>
                            {row.bemScore != null && <span style={{ color: FIT_COLOR(row.bemScore) }}>FIT {row.bemScore}</span>}
                          </div>
                        </div>
                        <button
                          onClick={() => addPipelineCandidate(row)}
                          disabled={addingId === row.id}
                          style={{ ...btnPrimary, padding: "5px 10px", fontSize: 11, flexShrink: 0 }}
                        >
                          {addingId === row.id ? "…" : <><Plus size={11} /> Add</>}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {selectionSource === "vault" && selectedCandidate && !alreadyResumeIds.has(selectedCandidate.resume_id) && (
                  <div style={{
                    marginTop: 12, padding: 11, borderRadius: 8, background: `${teal}08`,
                    border: `1px solid ${teal}33`,
                  }}>
                    <div style={{ fontSize: 10, color: teal, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
                      Selected candidate
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>
                      {selectedCandidate.candidate_name || selectedCandidate.filename || "Unnamed candidate"}
                    </div>
                    <div style={{ color: muted, fontSize: 11, marginTop: 2 }}>
                      {[selectedCandidate.candidate_title, selectedCandidate.candidate_company].filter(Boolean).join(" · ") || selectedCandidate.filename}
                    </div>
                    <button
                      onClick={() => addVaultCandidate(selectedCandidate)}
                      disabled={addingId === selectedCandidate.resume_id}
                      style={{ ...btnPrimary, marginTop: 10, width: "100%", justifyContent: "center", opacity: addingId === selectedCandidate.resume_id ? 0.6 : 1 }}
                    >
                      {addingId === selectedCandidate.resume_id ? "Adding…" : <><Plus size={12} /> Add selected candidate</>}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Export guidance */}
          {pack.members.length > 0 && (
            <div style={{
              marginTop: 28, background: `${teal}08`, border: `1px solid ${teal}22`,
              borderRadius: 10, padding: "12px 16px", fontSize: 12, color: muted,
            }}>
              <strong style={{ color: teal }}>Export tip:</strong> All candidates with ★ Featured will appear first in the export.
              Use the <strong style={{ color: text }}>Generate bios</strong> button to write professional AI-authored candidate bios before exporting.
              Toggle <strong style={{ color: text }}>email visibility</strong> to redact contact info when sharing a preview with the client.
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function StatusPill({ status }: { status: string }) {
  const MAP: Record<string, { color: string; label: string }> = {
    draft:     { color: gold,      label: "DRAFT" },
    ready:     { color: teal,      label: "READY" },
    presented: { color: "#a78bfa", label: "PRESENTED" },
  };
  const s = MAP[status] ?? MAP.draft;
  return (
    <span style={{
      fontSize: 9.5, padding: "2px 8px", borderRadius: 4,
      background: `${s.color}18`, border: `1px solid ${s.color}44`, color: s.color,
      fontFamily: "monospace", letterSpacing: 0.5, fontWeight: 700,
    }}>
      {s.label}
    </span>
  );
}

const STAGE_COLOR = (stage: string | null) => {
  switch (stage) {
    case "hired":     return "#34d399";
    case "offer":     return "#a78bfa";
    case "interview": return teal;
    case "qualified": return "#60a5fa";
    case "replied":   return "#fbbf24";
    case "contacted": return gold;
    case "rejected":  return "#f87171";
    default:          return muted;
  }
};

interface MemberCardProps {
  m: Member;
  idx: number;
  total: number;
  packId: number;
  generatingBio: boolean;
  editingNotes: boolean;
  notesValue: string;
  onGenerateBio: () => void;
  onToggleFeatured: () => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onEditNotes: () => void;
  onSaveNotes: () => void;
  onCancelNotes: () => void;
  onNotesChange: (v: string) => void;
}

function MemberCard({
  m, idx, total, generatingBio, editingNotes, notesValue,
  onGenerateBio, onToggleFeatured, onRemove,
  onMoveUp, onMoveDown, onEditNotes, onSaveNotes, onCancelNotes, onNotesChange,
}: MemberCardProps) {
  const fitColor = FIT_COLOR(m.bem_score);

  return (
    <div style={{
      background: card,
      border: `1px solid ${m.is_featured ? `${teal}55` : border}`,
      borderRadius: 12, padding: 16,
      boxShadow: m.is_featured ? `0 0 20px ${teal}0a` : "none",
    }}>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
        {/* Sort controls */}
        <div style={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: 4, flexShrink: 0 }}>
          <button onClick={onMoveUp} disabled={idx === 0} style={{ ...iconBtn, opacity: idx === 0 ? 0.2 : 0.7 }}><ChevronUp size={12} /></button>
          <button onClick={onMoveDown} disabled={idx === total - 1} style={{ ...iconBtn, opacity: idx === total - 1 ? 0.2 : 0.7 }}><ChevronDown size={12} /></button>
        </div>

        <Avatar name={m.contact_name} size={44} />

        {/* Identity */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 3 }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>{m.contact_name || "Unnamed"}</span>
            {m.is_featured && (
              <span style={{ fontSize: 9.5, color: teal, background: `${teal}18`, border: `1px solid ${teal}44`, padding: "1px 7px", borderRadius: 4, fontFamily: "monospace", fontWeight: 700 }}>
                ★ FEATURED
              </span>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: muted, marginBottom: 6 }}>
            {[m.contact_title, m.contact_company].filter(Boolean).join(" · ") || "—"}
          </div>

          {/* Meta chips */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            {m.stage && (
              <span style={{ fontSize: 10.5, color: STAGE_COLOR(m.stage), background: `${STAGE_COLOR(m.stage)}18`, border: `1px solid ${STAGE_COLOR(m.stage)}44`, padding: "1px 7px", borderRadius: 4, fontFamily: "monospace" }}>
                {STAGE_LABEL[m.stage] ?? m.stage}
              </span>
            )}
            {m.bem_score != null && (
              <span style={{ fontSize: 10.5, color: fitColor, background: `${fitColor}18`, border: `1px solid ${fitColor}44`, padding: "1px 7px", borderRadius: 4, fontFamily: "monospace", display: "flex", alignItems: "center", gap: 3 }}>
                <BarChart2 size={9} /> FIT {m.bem_score}
              </span>
            )}
            {m.contact_email && (
              <span style={{ fontSize: 10.5, color: muted, display: "flex", alignItems: "center", gap: 4 }}>
                <Mail size={10} /> {m.contact_email}
              </span>
            )}
            {m.contact_linkedin && (
              <a href={m.contact_linkedin} target="_blank" rel="noreferrer" style={{ fontSize: 10.5, color: teal, display: "flex", alignItems: "center", gap: 4, textDecoration: "none" }}>
                <Linkedin size={10} /> LinkedIn
              </a>
            )}
          </div>

          {/* Bio */}
          {m.bio ? (
            <div style={{
              background: `${teal}08`, border: `1px solid ${teal}22`, borderRadius: 8,
              padding: "10px 12px", fontSize: 13, color: text, lineHeight: 1.65,
              borderLeft: `3px solid ${teal}`, marginBottom: 8,
            }}>
              {m.bio}
              <div style={{ fontSize: 10, color: muted, marginTop: 6, display: "flex", alignItems: "center", gap: 4 }}>
                <Sparkles size={9} /> AI bio · generated {m.bio_generated_at ? new Date(m.bio_generated_at).toLocaleTimeString() : ""}
                <button
                  onClick={onGenerateBio}
                  disabled={generatingBio}
                  style={{ ...iconBtn, marginLeft: 6, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10, color: teal, padding: "1px 6px", border: `1px solid ${teal}33`, borderRadius: 4 }}
                >
                  <RefreshCw size={9} className={generatingBio ? "animate-spin" : ""} /> Regenerate
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={onGenerateBio}
              disabled={generatingBio}
              style={{ ...btnSecondary, borderColor: `${teal}44`, color: teal, fontSize: 12, marginBottom: 8, opacity: generatingBio ? 0.5 : 1 }}
            >
              {generatingBio
                ? <><RefreshCw size={11} style={{ animation: "spin 1s linear infinite" }} /> Writing bio…</>
                : <><Sparkles size={11} /> Generate AI bio</>}
            </button>
          )}

          {/* Notes */}
          {editingNotes ? (
            <div style={{ display: "flex", gap: 6, alignItems: "flex-start", marginBottom: 6 }}>
              <textarea
                style={{ ...inpStyle, flex: 1, minHeight: 52, fontSize: 12, resize: "vertical", fontFamily: "inherit" }}
                value={notesValue}
                onChange={e => onNotesChange(e.target.value)}
                placeholder="Internal notes (not shown in export)…"
                autoFocus
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <button onClick={onSaveNotes} style={{ ...btnPrimary, padding: "5px 8px" }}><Check size={12} /></button>
                <button onClick={onCancelNotes} style={{ ...btnSecondary, padding: "5px 8px" }}><X size={12} /></button>
              </div>
            </div>
          ) : m.notes ? (
            <div
              onClick={onEditNotes}
              style={{
                fontSize: 11.5, color: muted, background: `rgba(255,255,255,0.04)`,
                border: `1px solid ${border}`, borderRadius: 6, padding: "6px 10px",
                cursor: "pointer", marginBottom: 6,
              }}
              title="Click to edit notes"
            >
              <span style={{ fontSize: 9.5, color: gold, display: "block", marginBottom: 2, letterSpacing: 0.5, textTransform: "uppercase" }}>Internal notes</span>
              {m.notes}
            </div>
          ) : (
            <button onClick={onEditNotes} style={{ ...iconBtn, fontSize: 11, color: muted, padding: "2px 6px", marginBottom: 6 }}>
              + Add internal notes
            </button>
          )}
        </div>

        {/* Right actions */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flexShrink: 0 }}>
          <button
            onClick={onToggleFeatured}
            style={{ ...iconBtn, color: m.is_featured ? gold : muted }}
            title={m.is_featured ? "Remove featured" : "Mark as featured"}
          >
            {m.is_featured ? <Star size={14} fill={gold} /> : <StarOff size={14} />}
          </button>
          <button
            onClick={onRemove}
            style={{ ...iconBtn, color: "#fca5a5" }}
            title="Remove from pack"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}

const iconBtn: React.CSSProperties = {
  background: "none", border: "none", cursor: "pointer",
  color: muted, padding: "3px 4px", borderRadius: 4,
  display: "flex", alignItems: "center", justifyContent: "center",
  transition: "color 120ms, background 120ms",
};
