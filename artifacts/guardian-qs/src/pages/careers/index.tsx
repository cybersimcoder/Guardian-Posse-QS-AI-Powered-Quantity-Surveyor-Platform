import { useEffect, useState } from "react";
import { Link } from "wouter";
import { getApiBase } from "../../lib/api";
import {
  Atom, MapPin, Briefcase, Sparkles, ShieldCheck, ExternalLink,
  Building2, ArrowRight, Mail, Filter,
} from "lucide-react";

const PALETTE = {
  bg: "#080b0d",
  card: "#0f1316",
  cardSoft: "#11161a",
  border: "#1f262c",
  borderSoft: "#161c21",
  teal: "#00c8a0",
  gold: "#d4a843",
  textMuted: "#8b9199",
  text: "#e6ebf0",
};

type Location = {
  id: string;
  city: string;
  state: string;
  site: string;
  blurb: string;
  vertical?: string;
};

type CareerJob = {
  kind: "aggregated" | "kojie";
  id: string;
  title: string;
  company: string | null;
  location: string | null;
  locationId: string;
  vertical?: string;
  department: string | null;
  workType: string | null;
  applyUrl: string;
  source: string;
  postedAt: string | null;
};

type FetchState = {
  locations: Location[];
  jobs: CareerJob[];
  counts: Record<string, number>;
  loading: boolean;
  error: string | null;
};

const API = `${getApiBase()}/api`;

export default function Careers() {
  const [state, setState] = useState<FetchState>({
    locations: [], jobs: [], counts: {}, loading: true, error: null,
  });
  const [filterLocation, setFilterLocation] = useState<string>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [locsRes, jobsRes] = await Promise.all([
          fetch(`${API}/recruiting/careers/locations`),
          fetch(`${API}/recruiting/careers/public`),
        ]);
        if (!locsRes.ok || !jobsRes.ok) throw new Error("fetch_failed");
        const locsJson = await locsRes.json();
        const jobsJson = await jobsRes.json();
        if (cancelled) return;
        setState({
          locations: locsJson.locations || [],
          jobs: jobsJson.jobs || [],
          counts: jobsJson.counts || {},
          loading: false,
          error: null,
        });
      } catch (e: any) {
        if (cancelled) return;
        setState((s) => ({ ...s, loading: false, error: e.message || "load_failed" }));
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const filtered = state.jobs.filter((j) => {
    if (filterLocation !== "all" && j.locationId !== filterLocation) return false;
    if (search) {
      const q = search.toLowerCase();
      const hay = `${j.title} ${j.company || ""} ${j.location || ""} ${j.department || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const nuclearLocs = state.locations.filter((l) => (l.vertical ?? "nuclear") !== "logistics");
  const logisticsLocs = state.locations.filter((l) => l.vertical === "logistics");
  const viewLocation = (id: string) => {
    setFilterLocation(id);
    document.getElementById("openings")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div style={{ background: PALETTE.bg, color: PALETTE.text, minHeight: "100vh" }}>
      <TopBar />

      {/* HERO ──────────────────────────────────────── */}
      <section style={{
        padding: "96px 24px 64px",
        background: `radial-gradient(1200px 600px at 50% -100px, rgba(0,200,160,0.12), transparent 60%), ${PALETTE.bg}`,
        textAlign: "center",
        borderBottom: `1px solid ${PALETTE.borderSoft}`,
      }}>
        <div style={{ maxWidth: 920, margin: "0 auto" }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            padding: "6px 14px", borderRadius: 999,
            background: "rgba(0,200,160,0.08)",
            border: `1px solid ${PALETTE.teal}33`,
            color: PALETTE.teal, fontSize: 12, letterSpacing: 1.5, fontWeight: 600, textTransform: "uppercase",
          }}>
            <Atom size={14} /> Verified AI Systems · Nuclear
          </div>
          <h1 style={{
            fontSize: 56, lineHeight: 1.05, margin: "24px 0 16px",
            fontWeight: 800, letterSpacing: -1.5,
            background: `linear-gradient(135deg, ${PALETTE.text} 0%, ${PALETTE.gold} 100%)`,
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
          }}>
            Build the Verified Nuclear Future
          </h1>
          <p style={{ fontSize: 19, color: PALETTE.textMuted, maxWidth: 720, margin: "0 auto 36px", lineHeight: 1.55 }}>
            Guardian Posse™ is hiring engineers, scientists, health physicists, and operators
            for the U.S. sites driving decommissioning, advanced reactor R&D, and
            national-security cleanup. We pair human expertise with multi-agent verified AI
            so every calculation, citation, and compliance call is checked four ways.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <a href="#openings" style={ctaPrimary}>
              See open roles <ArrowRight size={16} />
            </a>
            <a href="#what-we-do" style={ctaGhost}>
              How we work
            </a>
          </div>
          <div style={{ display: "flex", gap: 24, justifyContent: "center", marginTop: 40, flexWrap: "wrap", color: PALETTE.textMuted, fontSize: 13 }}>
            <Stat value="4×" label="independent AI agents per decision" />
            <Stat value="263" label="verified engineering calculators" />
            <Stat value="5" label="curated U.S. nuclear regions" />
          </div>
        </div>
      </section>

      {/* WHAT WE DO ─────────────────────────────────── */}
      <section id="what-we-do" style={{ padding: "80px 24px", borderBottom: `1px solid ${PALETTE.borderSoft}` }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <SectionHeader eyebrow="What we do" title="Verified AI for the work that cannot fail" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20, marginTop: 40 }}>
            <Capability
              icon={<ShieldCheck size={20} />}
              title="Multi-Agent Verification"
              body="Four independent AI agents must agree before any number, citation, or compliance call lands in your output. Hallucinations get caught, not hidden."
            />
            <Capability
              icon={<Sparkles size={20} />}
              title="Decommissioning & MARSSIM"
              body="PSDARs, LTPs, FSSRs, RWPs, dose modeling. Built around NRC, EPA, and DOE guidance — not invented from scratch."
            />
            <Capability
              icon={<Briefcase size={20} />}
              title="Quantity Surveying & Controls"
              body="Earned-value, BOQ, contract claims, risk register, schedule-snapshot intelligence. Engineering economics that hold up to audit."
            />
            <Capability
              icon={<Atom size={20} />}
              title="Advanced Reactor R&D Support"
              body="Tooling for SMR vendors, INL programs, isotope production lines, and tritium operations. Field-grade, not academic."
            />
          </div>
        </div>
      </section>

      {/* WHERE WE HIRE ──────────────────────────────── */}
      <section id="locations" style={{ padding: "80px 24px", borderBottom: `1px solid ${PALETTE.borderSoft}` }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <SectionHeader
            eyebrow="Where we hire — Nuclear"
            title="Real U.S. nuclear missions."
            subtitle="We deliberately recruit only where the work is meaningful, the missions are real, and the talent density is highest. Outside these regions we'll point you to a partner."
          />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20, marginTop: 40 }}>
            {nuclearLocs.map((loc) => (
              <LocationCard
                key={loc.id}
                loc={loc}
                openCount={state.counts[loc.id] ?? 0}
                onView={() => viewLocation(loc.id)}
              />
            ))}
          </div>

          {logisticsLocs.length > 0 && (
            <div style={{ marginTop: 72 }}>
              <SectionHeader
                eyebrow="Where we hire — Logistics"
                title="Driver & transportation roles."
                subtitle="In partnership with VirtuoCFO — the Trucking Accounting Experts — we source commercial drivers for their clients. Day-shift, home-time, clean-record roles, kept clearly separate from our nuclear missions."
              />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20, marginTop: 40 }}>
                {logisticsLocs.map((loc) => (
                  <LocationCard
                    key={loc.id}
                    loc={loc}
                    openCount={state.counts[loc.id] ?? 0}
                    onView={() => viewLocation(loc.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* OPENINGS ─────────────────────────────────── */}
      <section id="openings" style={{ padding: "80px 24px", borderBottom: `1px solid ${PALETTE.borderSoft}` }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <SectionHeader
            eyebrow="Open roles"
            title="Apply or refer"
            subtitle="Listings are pulled from the live boards of partner companies and our own postings. Filtered to the regions above — no spam, no aggregator junk."
          />

          <div style={{
            display: "flex", gap: 12, marginTop: 32, marginBottom: 24, flexWrap: "wrap",
            padding: 16, background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 12,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: PALETTE.textMuted, fontSize: 13 }}>
              <Filter size={14} /> Filter:
            </div>
            <select
              value={filterLocation}
              onChange={(e) => setFilterLocation(e.target.value)}
              style={selectStyle}
            >
              <option value="all">All regions ({state.jobs.length})</option>
              {state.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.city}, {l.state} ({state.counts[l.id] ?? 0})
                </option>
              ))}
            </select>
            <input
              placeholder="Search title, company, department…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ ...inputStyle, flex: 1, minWidth: 240 }}
            />
          </div>

          {state.loading && (
            <div style={emptyStyle}>Loading curated openings…</div>
          )}

          {!state.loading && state.error && (
            <div style={{ ...emptyStyle, color: "#ff8a8a" }}>
              Could not reach the listings service ({state.error}). Try refreshing — we don't show fake jobs.
            </div>
          )}

          {!state.loading && !state.error && filtered.length === 0 && (
            <div style={emptyStyle}>
              <p style={{ margin: 0, fontSize: 16, color: PALETTE.text }}>
                No live openings matching your filter right now.
              </p>
              <p style={{ margin: "8px 0 0", color: PALETTE.textMuted, fontSize: 13 }}>
                We refresh listings as partner boards publish them. Send us a résumé below — we'll route it the moment a fit opens.
              </p>
            </div>
          )}

          {!state.loading && !state.error && filtered.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {filtered.map((j) => <JobRow key={j.id} job={j} locations={state.locations} />)}
            </div>
          )}
        </div>
      </section>

      {/* BFS AI SERVICES FEATURED EMPLOYER ────────── */}
      <section style={{ padding: "48px 24px", borderBottom: `1px solid ${PALETTE.borderSoft}`, background: "rgba(0,200,160,0.03)" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{
            background: `linear-gradient(135deg, rgba(0,200,160,0.08) 0%, ${PALETTE.card} 60%)`,
            border: "1px solid rgba(0,200,160,0.22)", borderRadius: 16, padding: "28px 32px",
          }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 20, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 260 }}>
                <div style={{
                  display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 10,
                  padding: "3px 10px", borderRadius: 999,
                  border: "1px solid rgba(0,200,160,0.3)", background: "rgba(0,200,160,0.08)",
                  fontSize: 10, fontFamily: "ui-monospace, monospace", letterSpacing: "0.18em",
                  color: PALETTE.teal, textTransform: "uppercase" as const,
                }}>
                  ★ Featured Employer · BFS AI Services
                </div>
                <h3 style={{ fontSize: 20, fontWeight: 700, margin: "0 0 6px", lineHeight: 1.2 }}>
                  <span style={{ color: PALETTE.teal }}>BFS AI Services</span>
                  <span style={{ color: PALETTE.textMuted, fontSize: 13, fontWeight: 400, marginLeft: 8 }}>
                    — Brown Federal Services
                  </span>
                </h3>
                <p style={{ color: PALETTE.textMuted, fontSize: 13.5, lineHeight: 1.6, margin: "0 0 14px", maxWidth: 540 }}>
                  Brown Federal Services deploys AI-governed solutions directly into DOE program offices and nuclear D&amp;D sites.
                  They engage practitioners with federal AI deployment, project controls, and compliance experience.
                  CMMC · FedRAMP · FISMA · DOE · NRC missions.
                </p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {["DOE · NRC", "CMMC L1 + L2", "Federal AI Deployment", "Nuclear D&D", "On-prem & air-gap"].map(tag => (
                    <span key={tag} style={{
                      padding: "2px 9px", borderRadius: 6,
                      border: "1px solid rgba(0,200,160,0.2)", background: "rgba(0,200,160,0.06)",
                      fontSize: 11, fontFamily: "ui-monospace, monospace", color: PALETTE.teal,
                    }}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end", minWidth: 180 }}>
                <a
                  href="https://brownfederalservices.com"
                  target="_blank" rel="noreferrer"
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 6,
                    padding: "9px 18px", borderRadius: 8,
                    background: "rgba(0,200,160,0.12)", border: "1px solid rgba(0,200,160,0.32)",
                    color: PALETTE.teal, fontSize: 12.5, fontWeight: 600, textDecoration: "none",
                  }}
                >
                  brownfederalservices.com →
                </a>
                <a
                  href="/kojie-talent-scout/brown-ai"
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 6,
                    padding: "9px 18px", borderRadius: 8,
                    background: "transparent", border: `1px solid ${PALETTE.border}`,
                    color: PALETTE.textMuted, fontSize: 12.5, textDecoration: "none",
                  }}
                >
                  Partner page + roles →
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* APPLY / REFER ─────────────────────────────── */}
      <section style={{ padding: "80px 24px" }}>
        <div style={{
          maxWidth: 800, margin: "0 auto", padding: 40,
          background: `linear-gradient(135deg, ${PALETTE.card}, ${PALETTE.cardSoft})`,
          border: `1px solid ${PALETTE.border}`, borderRadius: 16, textAlign: "center",
        }}>
          <Mail size={28} style={{ color: PALETTE.gold, margin: "0 auto 16px" }} />
          <h2 style={{ fontSize: 28, margin: "0 0 12px", letterSpacing: -0.5 }}>
            Don't see the right role?
          </h2>
          <p style={{ color: PALETTE.textMuted, fontSize: 15, lineHeight: 1.6, margin: "0 0 24px" }}>
            We hire continuously across health physics, radiological engineering, decommissioning ops,
            cost & schedule controls, NDA, software, and senior advisory. Send your résumé and we'll
            route it directly to the regional hiring leads.
          </p>
          <a href="mailto:talent@kojie.works?subject=Nuclear%20talent%20%E2%80%94%20introduction" style={ctaPrimary}>
            Email talent@kojie.works <ArrowRight size={16} />
          </a>
        </div>
      </section>

      <Footer />
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function TopBar() {
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "20px 32px", borderBottom: `1px solid ${PALETTE.borderSoft}`,
      position: "sticky", top: 0, background: `${PALETTE.bg}cc`, backdropFilter: "blur(10px)", zIndex: 50,
    }}>
      <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: PALETTE.text }}>
        <div style={{
          width: 32, height: 32, borderRadius: 8, display: "grid", placeItems: "center",
          background: `linear-gradient(135deg, ${PALETTE.teal}, ${PALETTE.gold})`,
        }}>
          <Atom size={18} color={PALETTE.bg} />
        </div>
        <div>
          <div style={{ fontWeight: 700, letterSpacing: 0.5 }}>GUARDIAN POSSE™</div>
          <div style={{ fontSize: 9, color: PALETTE.textMuted, letterSpacing: 1.5 }}>VERIFIED AI SYSTEMS</div>
        </div>
      </Link>
      <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
        <a href="#what-we-do" style={navLink}>What we do</a>
        <a href="#locations" style={navLink}>Locations</a>
        <a href="#openings" style={navLink}>Openings</a>
        <Link href="/dashboard" style={{ ...navLink, color: PALETTE.teal }}>Platform →</Link>
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer style={{
      padding: "40px 24px", borderTop: `1px solid ${PALETTE.borderSoft}`,
      color: PALETTE.textMuted, fontSize: 13, textAlign: "center",
    }}>
      <div style={{ marginBottom: 8 }}>
        Guardian Posse™ · Verified AI Systems for Nuclear Engineering
      </div>
      <div style={{ fontSize: 11 }}>
        Equal-opportunity employer. Some positions require U.S. citizenship and Q/L clearance eligibility.
      </div>
    </footer>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div style={{ fontSize: 22, fontWeight: 700, color: PALETTE.gold }}>{value}</div>
      <div>{label}</div>
    </div>
  );
}

function SectionHeader({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ color: PALETTE.teal, fontSize: 12, letterSpacing: 2, fontWeight: 600, textTransform: "uppercase" }}>
        {eyebrow}
      </div>
      <h2 style={{ fontSize: 36, margin: "12px 0 0", letterSpacing: -1, fontWeight: 700 }}>{title}</h2>
      {subtitle && (
        <p style={{ color: PALETTE.textMuted, maxWidth: 680, margin: "16px auto 0", lineHeight: 1.55, fontSize: 15 }}>
          {subtitle}
        </p>
      )}
    </div>
  );
}

function Capability({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div style={{
      padding: 24, background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 12,
    }}>
      <div style={{
        width: 40, height: 40, borderRadius: 8, display: "grid", placeItems: "center",
        background: `${PALETTE.teal}1a`, color: PALETTE.teal, marginBottom: 16,
      }}>{icon}</div>
      <h3 style={{ fontSize: 17, margin: "0 0 8px", fontWeight: 600 }}>{title}</h3>
      <p style={{ color: PALETTE.textMuted, fontSize: 14, lineHeight: 1.55, margin: 0 }}>{body}</p>
    </div>
  );
}

function LocationCard({ loc, openCount, onView }: { loc: Location; openCount: number; onView: () => void }) {
  return (
    <div style={{
      padding: 24, background: PALETTE.card, border: `1px solid ${PALETTE.border}`, borderRadius: 12,
      display: "flex", flexDirection: "column", gap: 12,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: PALETTE.gold, fontSize: 12, letterSpacing: 1.5, fontWeight: 600 }}>
            <MapPin size={12} /> {loc.city.toUpperCase()}, {loc.state}
          </div>
          <h3 style={{ fontSize: 18, margin: "6px 0 0", fontWeight: 600 }}>{loc.site}</h3>
        </div>
        <div style={{
          padding: "4px 10px", borderRadius: 999, fontSize: 11, fontWeight: 600,
          background: openCount > 0 ? `${PALETTE.teal}22` : `${PALETTE.textMuted}22`,
          color: openCount > 0 ? PALETTE.teal : PALETTE.textMuted,
          border: `1px solid ${openCount > 0 ? PALETTE.teal : PALETTE.textMuted}33`,
        }}>
          {openCount} open
        </div>
      </div>
      <p style={{ color: PALETTE.textMuted, fontSize: 13, lineHeight: 1.55, margin: 0, flex: 1 }}>
        {loc.blurb}
      </p>
      <button onClick={onView} style={{
        marginTop: "auto", padding: "8px 14px", background: "transparent",
        border: `1px solid ${PALETTE.border}`, borderRadius: 8,
        color: PALETTE.text, fontSize: 13, cursor: "pointer", textAlign: "left",
        display: "flex", alignItems: "center", gap: 6,
      }}>
        View {openCount > 0 ? `${openCount} role${openCount === 1 ? "" : "s"}` : "details"} <ArrowRight size={12} />
      </button>
    </div>
  );
}

function formatPostedAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const days = Math.floor((Date.now() - then) / (1000 * 60 * 60 * 24));
  if (days <= 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  if (days < 7) return `Posted ${days}d ago`;
  if (days < 30) return `Posted ${Math.floor(days / 7)}w ago`;
  if (days < 365) return `Posted ${Math.floor(days / 30)}mo ago`;
  return `Posted ${Math.floor(days / 365)}y ago`;
}

function JobRow({ job, locations }: { job: CareerJob; locations: Location[] }) {
  const loc = locations.find((l) => l.id === job.locationId);
  return (
    <a
      href={job.applyUrl}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "grid", gridTemplateColumns: "1fr auto", gap: 16,
        padding: 20, background: PALETTE.card, border: `1px solid ${PALETTE.border}`,
        borderRadius: 12, textDecoration: "none", color: PALETTE.text,
        transition: "border-color 0.15s, background 0.15s",
      }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = PALETTE.teal; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = PALETTE.border; }}
    >
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h3 style={{ fontSize: 16, margin: 0, fontWeight: 600 }}>{job.title}</h3>
          {job.kind === "kojie" && (() => {
            const firstParty = !job.company || /kojie|guardian/i.test(job.company);
            return (
              <span style={{
                padding: "2px 8px", borderRadius: 4, fontSize: 10, fontWeight: 700, letterSpacing: 1,
                background: `${PALETTE.gold}22`, color: PALETTE.gold, border: `1px solid ${PALETTE.gold}44`,
              }}>{firstParty ? "GUARDIAN POSSE™" : "PARTNER"}</span>
            );
          })()}
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 6, color: PALETTE.textMuted, fontSize: 13, flexWrap: "wrap" }}>
          {job.company && <span style={{ display: "flex", alignItems: "center", gap: 4 }}><Building2 size={12} /> {job.company}</span>}
          {job.location && <span style={{ display: "flex", alignItems: "center", gap: 4 }}><MapPin size={12} /> {job.location}</span>}
          {job.department && <span>· {job.department}</span>}
          {job.workType && <span>· {job.workType}</span>}
          {loc && <span style={{ color: PALETTE.teal }}>· {loc.city}, {loc.state} region</span>}
          {job.postedAt && <span style={{ color: PALETTE.textMuted, opacity: 0.7 }}>· {formatPostedAgo(job.postedAt)}</span>}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, color: PALETTE.teal, fontSize: 13, fontWeight: 600 }}>
        Apply <ExternalLink size={14} />
      </div>
    </a>
  );
}

// ── Inline styles ──────────────────────────────────────────────────────────

const navLink: React.CSSProperties = {
  color: PALETTE.textMuted, textDecoration: "none", fontSize: 14, fontWeight: 500,
};

const ctaPrimary: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 8,
  padding: "12px 22px", borderRadius: 10,
  background: PALETTE.teal, color: PALETTE.bg, fontWeight: 600, fontSize: 14,
  textDecoration: "none", border: "none", cursor: "pointer",
};

const ctaGhost: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 8,
  padding: "12px 22px", borderRadius: 10,
  background: "transparent", color: PALETTE.text, fontWeight: 500, fontSize: 14,
  textDecoration: "none", border: `1px solid ${PALETTE.border}`,
};

const selectStyle: React.CSSProperties = {
  padding: "8px 12px", background: PALETTE.cardSoft, color: PALETTE.text,
  border: `1px solid ${PALETTE.border}`, borderRadius: 8, fontSize: 13, minWidth: 220,
};

const inputStyle: React.CSSProperties = {
  padding: "8px 12px", background: PALETTE.cardSoft, color: PALETTE.text,
  border: `1px solid ${PALETTE.border}`, borderRadius: 8, fontSize: 13,
};

const emptyStyle: React.CSSProperties = {
  padding: 48, textAlign: "center", background: PALETTE.card,
  border: `1px solid ${PALETTE.border}`, borderRadius: 12, color: PALETTE.textMuted, fontSize: 14,
};
