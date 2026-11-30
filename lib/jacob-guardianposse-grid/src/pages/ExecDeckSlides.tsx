// Guardian Posse LLC — Executive Sales Briefing 2026
// All slides: GP-only. No third-party brand references.

const BG = "#06192D";
const GOLD = "#E2B33C";
const BLUE = "#4F7FFF";
const PURPLE = "#7C6BF0";
const CARD = "#0A2240";
const BORDER = "rgba(226,179,60,0.18)";
const TEXT = "#FFFFFF";
const MUTED = "rgba(255,255,255,0.6)";
const FAINT = "rgba(255,255,255,0.08)";

function Bg({ blue = false }: { blue?: boolean }) {
  return (
    <>
      <div style={{ position:"absolute", top:"-20vh", right:"-10vw", width:"50vw", height:"50vw", borderRadius:"50%", backgroundColor: blue ? BLUE : GOLD, opacity:0.04, filter:"blur(8vw)", pointerEvents:"none" }} />
      <div style={{ position:"absolute", bottom:"-25vh", left:"-12vw", width:"55vw", height:"55vw", borderRadius:"50%", backgroundColor: PURPLE, opacity:0.05, filter:"blur(10vw)", pointerEvents:"none" }} />
      <div style={{ position:"absolute", inset:0, backgroundImage:"linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)", backgroundSize:"4vw 4vw", opacity:0.5, pointerEvents:"none" }} />
    </>
  );
}

function Logo() {
  return (
    <div style={{ position:"absolute", top:"4vh", left:"4vw", zIndex:20, display:"flex", alignItems:"center", gap:"0.8vw" }}>
      <div style={{ width:"2.2vw", height:"2.2vw", background:`linear-gradient(135deg, ${GOLD}, #B8902A)`, borderRadius:"0.4vw", display:"flex", alignItems:"center", justifyContent:"center" }}>
        <div style={{ width:"1vw", height:"1vw", border:"0.15vw solid #06192D", borderRadius:"0.1vw" }} />
      </div>
      <span style={{ fontSize:"1.1vw", fontWeight:700, letterSpacing:"-0.01em", color:TEXT }}>Guardian Posse LLC</span>
    </div>
  );
}

function Folio({ n, total }: { n: number; total: number }) {
  return (
    <>
      <div style={{ position:"absolute", bottom:"4vh", left:"4vw", fontSize:"0.9vw", color:"rgba(255,255,255,0.35)", letterSpacing:"0.08em", fontWeight:400 }}>
        CONFIDENTIAL — GUARDIAN POSSE LLC — 2026
      </div>
      <div style={{ position:"absolute", bottom:"4vh", right:"4vw", fontSize:"0.9vw", color:"rgba(255,255,255,0.35)" }}>
        {String(n).padStart(2,"0")} / {String(total).padStart(2,"0")}
      </div>
    </>
  );
}

function Pill({ label, color = GOLD }: { label: string; color?: string }) {
  return (
    <div style={{ display:"inline-flex", alignItems:"center", padding:"0.5vh 1vw", backgroundColor:`${color}18`, border:`1px solid ${color}44`, borderRadius:"2vw", color, fontSize:"0.9vw", fontWeight:600, letterSpacing:"0.08em" }}>
      {label}
    </div>
  );
}

function Check({ text }: { text: string }) {
  return (
    <div style={{ display:"flex", alignItems:"flex-start", gap:"0.8vw" }}>
      <div style={{ width:"1.4vw", height:"1.4vw", borderRadius:"50%", backgroundColor:`${GOLD}22`, border:`1px solid ${GOLD}55`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, marginTop:"0.3vh" }}>
        <div style={{ width:"0.5vw", height:"0.5vw", borderRadius:"50%", backgroundColor:GOLD }} />
      </div>
      <span style={{ fontSize:"3vw", color:"rgba(255,255,255,0.85)", lineHeight:1.4 }}>{text}</span>
    </div>
  );
}

// ── SLIDE 1 — TITLE ────────────────────────────────────────────────────────
export function Slide01() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center", position:"relative", color:TEXT }}>
      <Bg />
      <Logo />
      <div style={{ position:"absolute", top:"4vh", right:"4vw", fontSize:"1vw", color:"rgba(255,255,255,0.4)" }}>July 2026</div>

      <div style={{ position:"relative", zIndex:10, display:"flex", flexDirection:"column", alignItems:"center", textAlign:"center", maxWidth:"72vw", gap:"3vh" }}>
        <Pill label="EXECUTIVE BRIEFING — CONFIDENTIAL" />
        <h1 style={{ fontSize:"6.5vw", fontWeight:800, margin:0, lineHeight:1.05, letterSpacing:"-0.03em", textWrap:"balance" as any }}>
          Hardware-Rooted<br />
          <span style={{ color:GOLD }}>AI Governance</span>
        </h1>
        <p style={{ fontSize:"1.8vw", fontWeight:300, color:MUTED, margin:0, lineHeight:1.5, maxWidth:"55vw" }}>
          Nucleus · PCM^RTOS · VeriGate V3 · Compliance Portal<br />
          From silicon decision to court-admissible record — at kernel speed.
        </p>
        <div style={{ display:"flex", gap:"1.5vw", flexWrap:"wrap" as any, justifyContent:"center", marginTop:"1vh" }}>
          <Pill label="504 Patents Filed" />
          <Pill label="CMMC L2 Ready" color={BLUE} />
          <Pill label="FIPS 140-3" color={BLUE} />
          <Pill label="NIST AI RMF" color={PURPLE} />
        </div>
      </div>

      <div style={{ position:"absolute", bottom:"10vh", right:"4vw", width:"22vw", background:`linear-gradient(135deg, ${CARD}, #0D2845)`, border:`1px solid ${BORDER}`, borderRadius:"1vw", padding:"2vw", boxShadow:"0 2vh 4vh rgba(0,0,0,0.5)" }}>
        <div style={{ fontSize:"0.85vw", color:GOLD, letterSpacing:"0.1em", marginBottom:"1.5vh" }}>COVERAGE</div>
        <div style={{ display:"flex", flexDirection:"column", gap:"1vh" }}>
          <div style={{ height:"0.7vw", width:"100%", backgroundColor:`${GOLD}25`, borderRadius:"0.2vw" }} />
          <div style={{ height:"0.7vw", width:"80%", backgroundColor:`${BLUE}25`, borderRadius:"0.2vw" }} />
          <div style={{ height:"0.7vw", width:"90%", backgroundColor:`${PURPLE}25`, borderRadius:"0.2vw" }} />
          <div style={{ height:"0.7vw", width:"70%", backgroundColor:`${GOLD}20`, borderRadius:"0.2vw" }} />
        </div>
      </div>

      <Folio n={1} total={18} />
    </div>
  );
}

// ── SLIDE 2 — THE PROBLEM ─────────────────────────────────────────────────
export function Slide02() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, display:"flex", width:"88vw", marginLeft:"6vw", gap:"6vw", alignItems:"center" }}>
        <div style={{ flex:"0 0 44vw", display:"flex", flexDirection:"column", gap:"3vh" }}>
          <Pill label="THE PROBLEM" />
          <h2 style={{ fontSize:"4.2vw", fontWeight:800, margin:0, lineHeight:1.1, letterSpacing:"-0.03em" }}>
            AI is deployed.<br />
            <span style={{ color:GOLD }}>Accountability</span><br />
            is not.
          </h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0, lineHeight:1.5 }}>
            Every unverified AI decision in critical infrastructure is an unresolved liability — legal, operational, and national security.
          </p>
        </div>

        <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"2vh" }}>
          <div style={{ background:CARD, border:`1px solid ${BORDER}`, borderRadius:"0.8vw", padding:"2.5vh 2vw", display:"flex", flexDirection:"column", gap:"0.8vh" }}>
            <div style={{ fontSize:"3.5vw", fontWeight:800, color:"#FF5F5F" }}>$4.88M</div>
            <div style={{ fontSize:"2.8vw", color:MUTED }}>Average data breach cost — IBM 2024</div>
          </div>
          <div style={{ background:CARD, border:`1px solid ${BORDER}`, borderRadius:"0.8vw", padding:"2.5vh 2vw", display:"flex", flexDirection:"column", gap:"0.8vh" }}>
            <div style={{ fontSize:"3.5vw", fontWeight:800, color:GOLD }}>$500B+</div>
            <div style={{ fontSize:"2.8vw", color:MUTED }}>DOE nuclear decommissioning backlog — zero verified receipts</div>
          </div>
          <div style={{ background:CARD, border:`1px solid ${BORDER}`, borderRadius:"0.8vw", padding:"2.5vh 2vw", display:"flex", flexDirection:"column", gap:"0.8vh" }}>
            <div style={{ fontSize:"3.5vw", fontWeight:800, color:BLUE }}>$500K</div>
            <div style={{ fontSize:"2.8vw", color:MUTED }}>Average CMMC readiness cost per DIB contractor</div>
          </div>
        </div>
      </div>

      <Folio n={2} total={18} />
    </div>
  );
}

// ── SLIDE 3 — FOUR PILLARS ────────────────────────────────────────────────
export function Slide03() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg blue />
      <Logo />

      <div style={{ position:"relative", zIndex:10, width:"88vw", display:"flex", flexDirection:"column", gap:"4vh" }}>
        <div style={{ textAlign:"center" }}>
          <Pill label="THE PLATFORM" color={BLUE} />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:"2vh 0 0.5vh", letterSpacing:"-0.03em" }}>Guardian Posse — Four Pillars</h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0 }}>One integrated governance stack. Every layer owned by Guardian Posse LLC.</p>
        </div>

        <div style={{ display:"flex", gap:"2vw" }}>
          {[
            { num:"01", title:"Nucleus", sub:"504-Patent Portfolio", desc:"Every invention Guardian Posse has filed — AI governance, codec, RTOS, cross-domain sovereignty.", color:GOLD },
            { num:"02", title:"PCM^RTOS", sub:"Governance Kernel", desc:"Cryptographic receipt stamped on every AI decision before it leaves the chip — at kernel interrupt speed.", color:BLUE },
            { num:"03", title:"VeriGate V3", sub:"5-Family Verification", desc:"Independent re-derivation of AI output identity. Fails closed. Never trusts a self-reported receipt.", color:PURPLE },
            { num:"04", title:"Compliance", sub:"gpcybersecurity.com", desc:"CMMC L2 · NIST AI RMF · EU AI Act · 10 CFR 73.54. Machine-readable audit packages, portal-delivered.", color:GOLD },
          ].map((p) => (
            <div key={p.num} style={{ flex:1, background:CARD, border:`1px solid ${p.color}33`, borderRadius:"0.8vw", padding:"2.5vh 1.8vw", display:"flex", flexDirection:"column", gap:"1.5vh" }}>
              <div style={{ fontSize:"1vw", fontWeight:700, color:p.color, letterSpacing:"0.12em" }}>{p.num}</div>
              <div style={{ fontSize:"2.6vw", fontWeight:700, lineHeight:1.2 }}>{p.title}</div>
              <div style={{ fontSize:"2.2vw", color:p.color, fontWeight:600 }}>{p.sub}</div>
              <div style={{ fontSize:"2.5vw", color:MUTED, lineHeight:1.4 }}>{p.desc}</div>
            </div>
          ))}
        </div>
      </div>

      <Folio n={3} total={18} />
    </div>
  );
}

// ── SLIDE 4 — NUCLEUS ─────────────────────────────────────────────────────
export function Slide04() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, display:"flex", width:"88vw", marginLeft:"6vw", gap:"5vw", alignItems:"center" }}>
        <div style={{ flex:"0 0 38vw", display:"flex", flexDirection:"column", gap:"2.5vh" }}>
          <Pill label="NUCLEUS" />
          <h2 style={{ fontSize:"4.5vw", fontWeight:800, margin:0, lineHeight:1.1, letterSpacing:"-0.03em" }}>
            504 Filed<br />
            <span style={{ color:GOLD }}>Inventions.</span><br />
            One Portfolio.
          </h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0, lineHeight:1.5 }}>
            28 initial applications filed July 7, 2026 with the USPTO. Portfolio expands with every new governance composition.
          </p>
        </div>

        <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.5vh" }}>
          {[
            { label:"AI Governance & Model Lifecycle", count:"68 inventions" },
            { label:"Video Codec Governance", count:"52 inventions" },
            { label:"RTOS Compliance & Kernel Speed", count:"44 inventions" },
            { label:"Drone / UAS Domain Sovereignty", count:"32 inventions" },
            { label:"Maritime Operations Governance", count:"28 inventions" },
            { label:"ISR Intelligence & Cross-Domain", count:"36 inventions" },
            { label:"Post-Quantum & Zero-Knowledge", count:"48 inventions" },
            { label:"Federated & Human Oversight", count:"40 inventions" },
            { label:"Legal AI & Compliance Bridge", count:"24 inventions" },
            { label:"Supply Chain & Lifecycle Evidence", count:"132 inventions" },
          ].map((row) => (
            <div key={row.label} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"1.2vh 1.5vw", background:FAINT, borderRadius:"0.5vw", borderLeft:`3px solid ${GOLD}` }}>
              <span style={{ fontSize:"2.6vw", color:"rgba(255,255,255,0.85)" }}>{row.label}</span>
              <span style={{ fontSize:"2.4vw", color:GOLD, fontWeight:600, whiteSpace:"nowrap" as any }}>{row.count}</span>
            </div>
          ))}
        </div>
      </div>

      <Folio n={4} total={18} />
    </div>
  );
}

// ── SLIDE 5 — PCM^RTOS HOW IT WORKS ──────────────────────────────────────
export function Slide05() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg blue />
      <Logo />

      <div style={{ position:"relative", zIndex:10, width:"88vw", display:"flex", flexDirection:"column", gap:"3.5vh" }}>
        <div>
          <Pill label="PCM^RTOS" color={BLUE} />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:"1.5vh 0 0.5vh", letterSpacing:"-0.03em" }}>Governance at Kernel Speed</h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0 }}>A receipt is stamped on every AI decision before it leaves the chip — at kernel interrupt speed.</p>
        </div>

        <div style={{ display:"flex", gap:"2vw", alignItems:"stretch" }}>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.5vh" }}>
            {[
              { step:"01", title:"Inference fires", desc:"The AI model produces an output inside the RTOS task scheduler." },
              { step:"02", title:"PCM^RTOS intercepts", desc:"The governance kernel captures the output before any network transmission." },
              { step:"03", title:"CRTA chain stamp", desc:"HMAC-SHA-256 over {codebookId, version, bits, sequence, prevTag} — one unique tag per decision." },
              { step:"04", title:"Receipt bound to chain", desc:"Every tag links to the prior one — tamper-evident, ordered, gap-free (Gap A proven)." },
              { step:"05", title:"Output + receipt transmitted", desc:"The inference result and its cryptographic proof travel together — inseparable." },
            ].map((s) => (
              <div key={s.step} style={{ display:"flex", gap:"1.5vw", alignItems:"flex-start", padding:"1.5vh 1.5vw", background:CARD, borderRadius:"0.6vw" }}>
                <div style={{ fontSize:"0.9vw", fontWeight:700, color:BLUE, letterSpacing:"0.1em", flexShrink:0, marginTop:"0.3vh" }}>{s.step}</div>
                <div>
                  <div style={{ fontSize:"2.8vw", fontWeight:600, marginBottom:"0.4vh" }}>{s.title}</div>
                  <div style={{ fontSize:"2.5vw", color:MUTED, lineHeight:1.4 }}>{s.desc}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ flex:"0 0 28vw", background:CARD, border:`1px solid ${BLUE}33`, borderRadius:"0.8vw", padding:"2.5vh 2vw", display:"flex", flexDirection:"column", gap:"2vh" }}>
            <div style={{ fontSize:"2.4vw", fontWeight:700, color:BLUE, letterSpacing:"0.05em" }}>RTOS SUPPORT</div>
            {["FreeRTOS", "VxWorks", "QNX", "SafeRTOS", "Embedded Linux"].map((r) => (
              <div key={r} style={{ padding:"1.2vh 1vw", background:"rgba(79,127,255,0.08)", border:"1px solid rgba(79,127,255,0.2)", borderRadius:"0.4vw", fontSize:"2.8vw", fontWeight:500 }}>{r}</div>
            ))}
            <div style={{ marginTop:"1vh", padding:"1.5vh 1vw", background:`${GOLD}12`, border:`1px solid ${GOLD}33`, borderRadius:"0.4vw" }}>
              <div style={{ fontSize:"2.4vw", color:GOLD, fontWeight:700 }}>110</div>
              <div style={{ fontSize:"2.3vw", color:MUTED }}>Formal property proofs — live in PCM Integration Testbed</div>
            </div>
          </div>
        </div>
      </div>

      <Folio n={5} total={18} />
    </div>
  );
}

// ── SLIDE 6 — THE GOVERNANCE CODEC ───────────────────────────────────────
export function Slide06() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, display:"flex", width:"88vw", marginLeft:"6vw", gap:"5vw", alignItems:"center" }}>
        <div style={{ flex:"0 0 42vw", display:"flex", flexDirection:"column", gap:"2.5vh" }}>
          <Pill label="GOVERNANCE CODEC" />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:0, lineHeight:1.1, letterSpacing:"-0.03em" }}>
            Compression with<br />
            <span style={{ color:GOLD }}>Chain of Custody</span>
          </h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0, lineHeight:1.5 }}>
            Guardian Posse's governance codec is not a file format. It is a governance primitive — every compressed frame carries an unforgeable receipt.
          </p>
          <div style={{ display:"flex", flexDirection:"column", gap:"1.5vh", marginTop:"1vh" }}>
            <Check text="Lossless allowlist — no silent quality degradation" />
            <Check text="Codebook-version binding — codec identity locked to receipt" />
            <Check text="Hash-agile to CNSA 2.0 SHA-384/512 (PCM-XL / HACR)" />
            <Check text="Zero OS modification required on target RTOS" />
          </div>
        </div>

        <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"2vh" }}>
          <div style={{ background:CARD, border:`1px solid ${GOLD}33`, borderRadius:"0.8vw", padding:"3vh 2vw", textAlign:"center" }}>
            <div style={{ fontSize:"7vw", fontWeight:800, color:GOLD, lineHeight:1 }}>90%+</div>
            <div style={{ fontSize:"2.8vw", color:MUTED, marginTop:"0.5vh" }}>Bandwidth reduction on AI telemetry streams</div>
          </div>
          <div style={{ display:"flex", gap:"1.5vw" }}>
            <div style={{ flex:1, background:CARD, border:`1px solid ${BLUE}33`, borderRadius:"0.6vw", padding:"2vh 1.5vw", textAlign:"center" }}>
              <div style={{ fontSize:"4vw", fontWeight:800, color:BLUE }}>0ms</div>
              <div style={{ fontSize:"2.3vw", color:MUTED }}>Added latency to inference path</div>
            </div>
            <div style={{ flex:1, background:CARD, border:`1px solid ${PURPLE}33`, borderRadius:"0.6vw", padding:"2vh 1.5vw", textAlign:"center" }}>
              <div style={{ fontSize:"4vw", fontWeight:800, color:PURPLE }}>100%</div>
              <div style={{ fontSize:"2.3vw", color:MUTED }}>Re-derivable — no trust required</div>
            </div>
          </div>
          <div style={{ background:CARD, borderRadius:"0.6vw", padding:"2vh 1.5vw", border:`1px solid ${FAINT}` }}>
            <div style={{ fontSize:"2.3vw", color:GOLD, fontWeight:600, marginBottom:"0.8vh" }}>WHAT "LOSSLESS ALLOWLIST" MEANS</div>
            <div style={{ fontSize:"2.5vw", color:MUTED, lineHeight:1.5 }}>Only pre-approved compression operations are permitted. Any deviation causes an immediate governance failure — not silent degradation. The allowlist is itself receipted in Nucleus.</div>
          </div>
        </div>
      </div>

      <Folio n={6} total={18} />
    </div>
  );
}

// ── SLIDE 7 — CODEC ENERGY / COST IMPACT ─────────────────────────────────
export function Slide07() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, width:"88vw", display:"flex", flexDirection:"column", gap:"3vh" }}>
        <div style={{ textAlign:"center" }}>
          <Pill label="DATA CENTER IMPACT" />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:"1.5vh 0 0.5vh", letterSpacing:"-0.03em" }}>The Codec Cuts the Largest Bill in AI</h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0 }}>90% less data moved = 90% less storage, cooling, and transmission cost — at source.</p>
        </div>

        <div style={{ display:"flex", gap:"2vw" }}>
          <div style={{ flex:1, background:CARD, border:`1px solid ${GOLD}33`, borderRadius:"0.8vw", padding:"3vh 2vw", display:"flex", flexDirection:"column", gap:"1vh" }}>
            <div style={{ fontSize:"0.85vw", color:"rgba(255,255,255,0.4)", letterSpacing:"0.1em" }}>US DATA CENTER ENERGY 2023</div>
            <div style={{ fontSize:"5vw", fontWeight:800, color:GOLD }}>176 TWh</div>
            <div style={{ fontSize:"2.8vw", color:MUTED }}>~$17.6B/year at $0.10/kWh avg</div>
          </div>
          <div style={{ flex:1, background:CARD, border:`1px solid #FF5F5F33`, borderRadius:"0.8vw", padding:"3vh 2vw", display:"flex", flexDirection:"column", gap:"1vh" }}>
            <div style={{ fontSize:"0.85vw", color:"rgba(255,255,255,0.4)", letterSpacing:"0.1em" }}>AI INFERENCE COOLING MULTIPLIER</div>
            <div style={{ fontSize:"5vw", fontWeight:800, color:"#FF8F8F" }}>10–50×</div>
            <div style={{ fontSize:"2.8vw", color:MUTED }}>More cooling per kWh vs. standard server workloads</div>
          </div>
          <div style={{ flex:1, background:CARD, border:`1px solid ${BLUE}33`, borderRadius:"0.8vw", padding:"3vh 2vw", display:"flex", flexDirection:"column", gap:"1vh" }}>
            <div style={{ fontSize:"0.85vw", color:"rgba(255,255,255,0.4)", letterSpacing:"0.1em" }}>US DC WATER USE — 2028 PROJECTED</div>
            <div style={{ fontSize:"5vw", fontWeight:800, color:BLUE }}>73B gal</div>
            <div style={{ fontSize:"2.8vw", color:MUTED }}>Up from 17.4B gallons in 2023 — driven by AI load</div>
          </div>
        </div>

        <div style={{ display:"flex", gap:"2vw" }}>
          <div style={{ flex:2, background:`linear-gradient(135deg, ${GOLD}18, ${GOLD}08)`, border:`1px solid ${GOLD}44`, borderRadius:"0.8vw", padding:"2.5vh 2vw" }}>
            <div style={{ fontSize:"2.5vw", color:GOLD, fontWeight:700, marginBottom:"1vh" }}>What 90% Compression Means in Dollars</div>
            <div style={{ fontSize:"2.8vw", color:"rgba(255,255,255,0.85)", lineHeight:1.5 }}>
              A single 1 GW hyperscale facility spends ~$100M/year on energy. AI inference loads inflate that further. Guardian Posse's governance codec cuts transmitted data by 90% at source — before storage, cooling, and network costs accumulate. The codec is the highest-leverage energy intervention in the AI stack.
            </div>
          </div>
          <div style={{ flex:1, background:CARD, border:`1px solid ${PURPLE}33`, borderRadius:"0.8vw", padding:"2.5vh 2vw", display:"flex", flexDirection:"column", gap:"1vh" }}>
            <div style={{ fontSize:"0.85vw", color:"rgba(255,255,255,0.4)", letterSpacing:"0.1em" }}>INDUSTRY AVG PUE 2024</div>
            <div style={{ fontSize:"4.5vw", fontWeight:800, color:PURPLE }}>1.56</div>
            <div style={{ fontSize:"2.5vw", color:MUTED }}>Every watt of compute overhead pays again in cooling. Fewer bits transmitted = fewer watts overhead.</div>
          </div>
        </div>
      </div>

      <Folio n={7} total={18} />
    </div>
  );
}

// ── SLIDE 8 — VERIGATE V3 ────────────────────────────────────────────────
export function Slide08() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, display:"flex", width:"88vw", marginLeft:"6vw", gap:"5vw", alignItems:"center" }}>
        <div style={{ flex:"0 0 38vw", display:"flex", flexDirection:"column", gap:"2.5vh" }}>
          <Pill label="VERIGATE V3" color={PURPLE} />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:0, lineHeight:1.1, letterSpacing:"-0.03em" }}>
            Fails Closed.<br />
            <span style={{ color:PURPLE }}>Re-derives.</span><br />
            Never trusts.
          </h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0, lineHeight:1.5 }}>
            VeriGate independently re-derives AI output identity from every inference. No device, operator, or vendor needs to be trusted.
          </p>
          <div style={{ padding:"2vh 1.5vw", background:`${PURPLE}15`, border:`1px solid ${PURPLE}44`, borderRadius:"0.6vw" }}>
            <div style={{ fontSize:"2.4vw", color:PURPLE, fontWeight:700, marginBottom:"0.5vh" }}>FAIL-CLOSED GUARANTEE</div>
            <div style={{ fontSize:"2.6vw", color:MUTED, lineHeight:1.4 }}>Any broken link in the chain produces a hard FAIL — not a warning, not a flag. The system stops. This is non-negotiable in critical infrastructure.</div>
          </div>
        </div>

        <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.5vh" }}>
          <div style={{ fontSize:"2.4vw", fontWeight:700, color:PURPLE, letterSpacing:"0.08em", marginBottom:"0.5vh" }}>FIVE EVIDENCE FAMILIES</div>
          {[
            { id:"A", label:"Codec Lossless Allowlist", desc:"Confirms every compression operation was on the pre-approved allowlist. Silent codec substitution fails immediately." },
            { id:"B", label:"GOP Merkle Commitment", desc:"A Merkle tree over the group-of-pictures ensures no frame was inserted, dropped, or reordered without detection." },
            { id:"C", label:"Temporal pHash Chain", desc:"Perceptual hash chain across frames — detects visual substitution even when raw bytes appear valid." },
            { id:"D", label:"Frame Sequence Gap Detection", desc:"Proves session boundaries are gap-free (Gap A). No frame is silently skipped. Every gap is a provable forensic event." },
            { id:"E", label:"CRTA Iterative Frame-Tag Chain", desc:"HMAC chain over every frame's codebook binding — the primary tamper-evidence spine. Re-derivable by any auditor." },
          ].map((f) => (
            <div key={f.id} style={{ display:"flex", gap:"1.5vw", alignItems:"flex-start", padding:"1.5vh 1.5vw", background:CARD, borderRadius:"0.6vw", borderLeft:`3px solid ${PURPLE}` }}>
              <div style={{ fontSize:"0.9vw", fontWeight:800, color:PURPLE, flexShrink:0, marginTop:"0.3vh" }}>FAM-{f.id}</div>
              <div>
                <div style={{ fontSize:"2.6vw", fontWeight:600, marginBottom:"0.3vh" }}>{f.label}</div>
                <div style={{ fontSize:"2.4vw", color:MUTED, lineHeight:1.4 }}>{f.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Folio n={8} total={18} />
    </div>
  );
}

// ── SLIDE 9 — FULL GOVERNANCE STACK ──────────────────────────────────────
export function Slide09() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg blue />
      <Logo />

      <div style={{ position:"relative", zIndex:10, width:"88vw", display:"flex", flexDirection:"column", gap:"3.5vh" }}>
        <div style={{ textAlign:"center" }}>
          <Pill label="GOVERNANCE STACK" color={BLUE} />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:"1.5vh 0 0.5vh", letterSpacing:"-0.03em" }}>Silicon to Court Record — One Continuous Chain</h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0 }}>The Codec and VeriGate are not products bolted together. They are a single cryptographic proof path.</p>
        </div>

        <div style={{ display:"flex", alignItems:"center", gap:"1vw" }}>
          {[
            { label:"SENSOR / INFERENCE", sub:"AI model fires on RTOS", color:GOLD },
            { label:"PCM^RTOS KERNEL", sub:"Receipt stamped pre-transmission", color:GOLD },
            { label:"GOVERNANCE CODEC", sub:"Lossless compress + codebook bind", color:BLUE },
            { label:"VERIGATE V3", sub:"5-family independent re-derivation", color:PURPLE },
            { label:"COMPLIANCE PORTAL", sub:"CMMC · NIST · EU AI Act bundle", color:GOLD },
          ].map((stage, i) => (
            <div key={stage.label} style={{ display:"flex", alignItems:"center", flex:1 }}>
              <div style={{ flex:1, background:CARD, border:`1px solid ${stage.color}44`, borderRadius:"0.6vw", padding:"2.5vh 1.5vw", textAlign:"center" }}>
                <div style={{ fontSize:"2.6vw", fontWeight:700, color:stage.color, lineHeight:1.2, marginBottom:"0.8vh" }}>{stage.label}</div>
                <div style={{ fontSize:"2.3vw", color:MUTED, lineHeight:1.3 }}>{stage.sub}</div>
              </div>
              {i < 4 && <div style={{ fontSize:"2vw", color:"rgba(255,255,255,0.3)", margin:"0 0.5vw", flexShrink:0 }}>→</div>}
            </div>
          ))}
        </div>

        <div style={{ display:"flex", gap:"2vw" }}>
          <div style={{ flex:1, background:`${GOLD}12`, border:`1px solid ${GOLD}44`, borderRadius:"0.8vw", padding:"2.5vh 2vw" }}>
            <div style={{ fontSize:"2.5vw", fontWeight:700, color:GOLD, marginBottom:"0.8vh" }}>For Engineers</div>
            <div style={{ fontSize:"2.6vw", color:MUTED, lineHeight:1.5 }}>The CRTA chain is an HMAC-SHA-256 sequence over {"{codebookId, version, bits, seq, prevTag}"}. Every link is deterministic. Any auditor with the public parameters can re-derive from raw telemetry without access to any Guardian Posse system.</div>
          </div>
          <div style={{ flex:1, background:`${BLUE}10`, border:`1px solid ${BLUE}44`, borderRadius:"0.8vw", padding:"2.5vh 2vw" }}>
            <div style={{ fontSize:"2.5vw", fontWeight:700, color:BLUE, marginBottom:"0.8vh" }}>For CEOs</div>
            <div style={{ fontSize:"2.6vw", color:MUTED, lineHeight:1.5 }}>Every AI decision your system makes is stamped with a receipt the moment it fires — before any human sees it, before any network hop. That receipt is the compliance evidence. No retrofitting. No separate audit layer to maintain or pay for.</div>
          </div>
        </div>
      </div>

      <Folio n={9} total={18} />
    </div>
  );
}

// ── SLIDE 10 — SDK INTEGRATION ────────────────────────────────────────────
export function Slide10() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, display:"flex", width:"88vw", marginLeft:"6vw", gap:"5vw", alignItems:"center" }}>
        <div style={{ flex:"0 0 38vw", display:"flex", flexDirection:"column", gap:"2.5vh" }}>
          <Pill label="SDK INTEGRATION" color={BLUE} />
          <h2 style={{ fontSize:"4.2vw", fontWeight:800, margin:0, lineHeight:1.1, letterSpacing:"-0.03em" }}>
            Ship in Days,<br />
            <span style={{ color:GOLD }}>Not Months.</span>
          </h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0, lineHeight:1.5 }}>
            The Guardian Posse SDK drops directly into your existing RTOS build chain. No OS modification. No new hardware.
          </p>
          <div style={{ display:"flex", gap:"1.5vw", marginTop:"1vh" }}>
            <Pill label="FreeRTOS" color={BLUE} />
            <Pill label="VxWorks" color={BLUE} />
            <Pill label="QNX" color={BLUE} />
          </div>
          <div style={{ display:"flex", gap:"1.5vw" }}>
            <Pill label="SafeRTOS" color={BLUE} />
            <Pill label="Linux Embedded" color={BLUE} />
          </div>
        </div>

        <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.5vh" }}>
          {[
            { n:"Step 1", title:"Add the GP SDK package", code:"pnpm add @guardianposse/pcm-rtos-sdk", desc:"Drop the SDK into your RTOS project. No kernel patches required." },
            { n:"Step 2", title:"Initialize with your config", code:"initPcmRtos({ codebook, telemetryMode })", desc:"Bind your codebook version and telemetry configuration at boot." },
            { n:"Step 3", title:"All AI outputs auto-receipted", code:"// No code changes to inference path", desc:"PCM^RTOS intercepts at the kernel task boundary — transparent to application code." },
            { n:"Step 4", title:"VeriGate validates the chain", code:"verigate.verify(receipt) // PASS | FAIL", desc:"Hard PASS or hard FAIL. No silent degradation. Chain mismatch stops transmission." },
          ].map((s) => (
            <div key={s.n} style={{ background:CARD, borderRadius:"0.6vw", padding:"1.8vh 1.5vw", display:"flex", flexDirection:"column", gap:"0.8vh" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline" }}>
                <span style={{ fontSize:"0.85vw", color:GOLD, fontWeight:700, letterSpacing:"0.1em" }}>{s.n}</span>
                <span style={{ fontSize:"2.5vw", fontWeight:600 }}>{s.title}</span>
              </div>
              <div style={{ padding:"0.8vh 1vw", background:"rgba(0,0,0,0.3)", borderRadius:"0.3vw", fontFamily:"'Space Mono', monospace", fontSize:"2.3vw", color:"#7EFFA0" }}>{s.code}</div>
              <div style={{ fontSize:"2.4vw", color:MUTED, lineHeight:1.4 }}>{s.desc}</div>
            </div>
          ))}
        </div>
      </div>

      <Folio n={10} total={18} />
    </div>
  );
}

// ── SLIDE 11 — CMMC PHASE II & HEGSETH ───────────────────────────────────
export function Slide11() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, width:"88vw", display:"flex", flexDirection:"column", gap:"3vh" }}>
        <div>
          <Pill label="FEDERAL SECURITY" />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:"1.5vh 0 0.5vh", letterSpacing:"-0.03em" }}>CMMC Phase II Is in Force — Now</h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0 }}>DIB contractors handling CUI must demonstrate CMMC L2 compliance or lose contract eligibility.</p>
        </div>

        <div style={{ display:"flex", gap:"2vw" }}>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.5vh" }}>
            <div style={{ background:CARD, border:`1px solid #FF5F5F33`, borderRadius:"0.8vw", padding:"2.5vh 2vw" }}>
              <div style={{ fontSize:"2.5vw", fontWeight:700, color:"#FF8F8F", marginBottom:"0.8vh" }}>The Hegseth Directive — 2025</div>
              <div style={{ fontSize:"2.8vw", color:MUTED, lineHeight:1.5 }}>Secretary Hegseth accelerated OT/ICS cybersecurity compliance timelines across the DIB. OT/AI integration on defense platforms now requires verified chain-of-custody — not self-reported compliance.</div>
            </div>
            <div style={{ background:CARD, border:`1px solid ${GOLD}33`, borderRadius:"0.8vw", padding:"2.5vh 2vw" }}>
              <div style={{ fontSize:"2.5vw", fontWeight:700, color:GOLD, marginBottom:"0.8vh" }}>110 CMMC L2 Practices — All Mapped</div>
              <div style={{ fontSize:"2.8vw", color:MUTED, lineHeight:1.5 }}>Every CMMC Level 2 practice maps to a PCM^RTOS receipt. The audit package is machine-readable, re-derivable, and court-admissible — generated automatically by the governance kernel at runtime.</div>
            </div>
          </div>

          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.5vh" }}>
            <div style={{ fontSize:"2.4vw", fontWeight:700, color:GOLD, letterSpacing:"0.08em" }}>WHAT GUARDIAN POSSE DELIVERS</div>
            <Check text="Access Control (AC) — kernel-level identity binding per inference" />
            <Check text="Audit & Accountability (AU) — HMAC-keyed, tamper-evident log chain" />
            <Check text="Configuration Management (CM) — codebook version receipts" />
            <Check text="Incident Response (IR) — CRTA chain provides forensic replay" />
            <Check text="Risk Assessment (RA) — 110 formal-property proofs on file" />
            <Check text="System & Comms Protection (SC) — hash-agile CNSA 2.0 ready" />
            <div style={{ padding:"2vh 1.5vw", background:`${BLUE}12`, border:`1px solid ${BLUE}44`, borderRadius:"0.6vw" }}>
              <div style={{ fontSize:"2.6vw", fontWeight:600, color:BLUE }}>gpcybersecurity.com — the DIB compliance portal for all of the above.</div>
            </div>
          </div>
        </div>
      </div>

      <Folio n={11} total={18} />
    </div>
  );
}

// ── SLIDE 12 — NUCLEAR D&D ────────────────────────────────────────────────
export function Slide12() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, display:"flex", width:"88vw", marginLeft:"6vw", gap:"5vw", alignItems:"center" }}>
        <div style={{ flex:"0 0 40vw", display:"flex", flexDirection:"column", gap:"2.5vh" }}>
          <Pill label="NUCLEAR DECOMMISSIONING" />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:0, lineHeight:1.1, letterSpacing:"-0.03em" }}>
            <span style={{ color:GOLD }}>$500B+ Backlog.</span><br />
            Zero Verified<br />
            Receipts.
          </h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0, lineHeight:1.5 }}>
            The DOE nuclear decommissioning liability spans 75+ years. Every Final Status Survey package is a legal instrument — and today, none are cryptographically verified.
          </p>
          <div style={{ padding:"2vh 1.5vw", background:`${GOLD}12`, border:`1px solid ${GOLD}44`, borderRadius:"0.6vw" }}>
            <div style={{ fontSize:"2.5vw", color:GOLD, fontWeight:700, marginBottom:"0.5vh" }}>THE COST OF AN UNVERIFIED FSS</div>
            <div style={{ fontSize:"2.6vw", color:MUTED, lineHeight:1.4 }}>A single contested Final Status Survey can delay site release by years and add $50M–$200M in remediation cost. Guardian Posse receipts prevent that dispute from the moment the instrument fires.</div>
          </div>
        </div>

        <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.8vh" }}>
          <div style={{ fontSize:"2.4vw", fontWeight:700, color:GOLD, letterSpacing:"0.08em" }}>WHAT THE GUARDIAN POSSE NUCLEAR STACK PROVIDES</div>
          {[
            { title:"Self-Verifying FSS Package", desc:"Every MARSSIM survey reading, ALARA dose event, and contamination scan is receipted the moment it leaves the instrument — before any human touches the data." },
            { title:"Session Boundary Proof (Gap A)", desc:"Cryptographic proof that no measurement session was interrupted, spliced, or replayed. Gap A is a formal property — not a claim, a proof." },
            { title:"Multi-Sensor Co-Location Proof (Gap B)", desc:"Mathematical proof that readings from multiple sensors at the same location are genuinely co-located — not assembled after the fact." },
            { title:"Auditor Re-Derivation", desc:"Any NRC auditor, DOE inspector, or independent reviewer can re-derive the complete chain from raw telemetry without trusting any Guardian Posse system." },
            { title:"10 CFR 73.54 Compliance Mapping", desc:"Every governance receipt maps to a named 10 CFR 73.54 citation — the cyber protection rule for nuclear facilities, now extended to AI-assisted inspection systems." },
          ].map((item) => (
            <div key={item.title} style={{ padding:"1.5vh 1.5vw", background:CARD, borderRadius:"0.6vw", borderLeft:`3px solid ${GOLD}` }}>
              <div style={{ fontSize:"2.6vw", fontWeight:600, marginBottom:"0.4vh" }}>{item.title}</div>
              <div style={{ fontSize:"2.4vw", color:MUTED, lineHeight:1.4 }}>{item.desc}</div>
            </div>
          ))}
        </div>
      </div>

      <Folio n={12} total={18} />
    </div>
  );
}

// ── SLIDE 13 — AI GOVERNANCE MANDATES ────────────────────────────────────
export function Slide13() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg blue />
      <Logo />

      <div style={{ position:"relative", zIndex:10, width:"88vw", display:"flex", flexDirection:"column", gap:"3vh" }}>
        <div>
          <Pill label="AI GOVERNANCE MANDATES" color={BLUE} />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:"1.5vh 0 0.5vh", letterSpacing:"-0.03em" }}>Every Regulator Wants the Same Thing</h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0 }}>A verifiable, re-derivable, tamper-evident chain of custody for every AI decision that affects a regulated outcome. Guardian Posse maps to each citation by name.</p>
        </div>

        <div style={{ display:"flex", gap:"2vw" }}>
          {[
            { reg:"CMMC L2", citation:"110 Practices", detail:"Every practice mapped to a PCM^RTOS runtime receipt. Machine-readable audit package.", color:GOLD },
            { reg:"NIST AI RMF", citation:"MEASURE 2.5", detail:"Runtime performance monitoring with receipted outputs — the RMF's highest technical bar.", color:BLUE },
            { reg:"EU AI Act", citation:"Article 9", detail:"Continuous human oversight with tamper-evident audit trails — satisfied by the CRTA chain.", color:PURPLE },
            { reg:"10 CFR 73.54", citation:"Nuclear Cyber", detail:"Cyber protection of nuclear facilities extended to AI-assisted inspection and FSS systems.", color:GOLD },
            { reg:"EO on AI Safety", citation:"High-Stakes AI", detail:"Chain-of-custody for AI in critical infrastructure — Guardian Posse is the implementation.", color:BLUE },
          ].map((r) => (
            <div key={r.reg} style={{ flex:1, background:CARD, border:`1px solid ${r.color}33`, borderRadius:"0.8vw", padding:"2.5vh 1.5vw", display:"flex", flexDirection:"column", gap:"1vh" }}>
              <div style={{ fontSize:"2.8vw", fontWeight:800, color:r.color }}>{r.reg}</div>
              <div style={{ fontSize:"2.4vw", fontWeight:600, color:"rgba(255,255,255,0.85)" }}>{r.citation}</div>
              <div style={{ fontSize:"2.3vw", color:MUTED, lineHeight:1.4 }}>{r.detail}</div>
            </div>
          ))}
        </div>

        <div style={{ padding:"2.5vh 2vw", background:`${GOLD}12`, border:`1px solid ${GOLD}44`, borderRadius:"0.8vw" }}>
          <div style={{ fontSize:"2.8vw", fontWeight:700, color:GOLD }}>The governance layer IS the compliance evidence — not a report written after the fact.</div>
        </div>
      </div>

      <Folio n={13} total={18} />
    </div>
  );
}

// ── SLIDE 14 — DEFENSE & FEDERAL VERTICALS ───────────────────────────────
export function Slide14() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, width:"88vw", display:"flex", flexDirection:"column", gap:"3vh" }}>
        <div>
          <Pill label="DEFENSE & FEDERAL" />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:"1.5vh 0 0.5vh", letterSpacing:"-0.03em" }}>Every Domain Has a Named PCM Family</h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0 }}>Nucleus covers the full federal mission stack — each domain with patent-protected governance receipts and VeriGate chain coverage.</p>
        </div>

        <div style={{ display:"flex", gap:"2vw" }}>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.5vh" }}>
            {[
              { domain:"ISR Intelligence", fam:"FAM-ISR", detail:"Frame-level CRTA chain on every surveillance asset. Multi-sensor co-location proof. Operator testimony receipt." },
              { domain:"Drone / UAS", fam:"FAM-DRG", detail:"BVLOS chain receipts, swarm AI governance, vessel-launched drone authorization, exclusion zone enforcement." },
              { domain:"Maritime Operations", fam:"FAM-MAR", detail:"AIS track integrity, maritime mesh relay, multinational relay bridge, chain-of-custody to coast guard record." },
            ].map((v) => (
              <div key={v.domain} style={{ padding:"2vh 1.5vw", background:CARD, borderRadius:"0.6vw", display:"flex", flexDirection:"column", gap:"0.6vh", borderLeft:`3px solid ${GOLD}` }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline" }}>
                  <span style={{ fontSize:"2.8vw", fontWeight:700 }}>{v.domain}</span>
                  <span style={{ fontSize:"0.85vw", color:GOLD, letterSpacing:"0.1em" }}>{v.fam}</span>
                </div>
                <div style={{ fontSize:"2.5vw", color:MUTED, lineHeight:1.4 }}>{v.detail}</div>
              </div>
            ))}
          </div>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.5vh" }}>
            {[
              { domain:"Cross-Domain Sovereignty", fam:"FAM-XD", detail:"Single receipt architecture spanning Drone, Maritime, ISR, and VR/Synthetic domains. Top-level patent root." },
              { domain:"Special Access Programs", fam:"Nucleus Core", detail:"Dark mission receipts, operator testimony chains, data release authorization receipts — all cryptographically verified." },
              { domain:"Space & Orbital", fam:"Nucleus Core", detail:"Satellite relay node governance, orbital reconvergence receipts, starship loading chain-of-custody." },
            ].map((v) => (
              <div key={v.domain} style={{ padding:"2vh 1.5vw", background:CARD, borderRadius:"0.6vw", display:"flex", flexDirection:"column", gap:"0.6vh", borderLeft:`3px solid ${BLUE}` }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline" }}>
                  <span style={{ fontSize:"2.8vw", fontWeight:700 }}>{v.domain}</span>
                  <span style={{ fontSize:"0.85vw", color:BLUE, letterSpacing:"0.1em" }}>{v.fam}</span>
                </div>
                <div style={{ fontSize:"2.5vw", color:MUTED, lineHeight:1.4 }}>{v.detail}</div>
              </div>
            ))}
            <div style={{ padding:"2vh 1.5vw", background:`${BLUE}12`, border:`1px solid ${BLUE}33`, borderRadius:"0.6vw" }}>
              <div style={{ fontSize:"2.5vw", color:BLUE, fontWeight:600 }}>$2.5B+ federal AI contract market growing 25%/year — Guardian Posse is the only RTOS-native governance vendor.</div>
            </div>
          </div>
        </div>
      </div>

      <Folio n={14} total={18} />
    </div>
  );
}

// ── SLIDE 15 — COMMERCIAL & INDUSTRIAL ───────────────────────────────────
export function Slide15() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, width:"88vw", display:"flex", flexDirection:"column", gap:"3vh" }}>
        <div>
          <Pill label="COMMERCIAL & INDUSTRIAL" color={PURPLE} />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:"1.5vh 0 0.5vh", letterSpacing:"-0.03em" }}>Every Sector That Cannot Afford an Unverified AI Decision</h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0 }}>The same governance stack that protects DoD platforms protects civilian critical infrastructure — at kernel speed, with the same receipt.</p>
        </div>

        <div style={{ display:"flex", gap:"2vw" }}>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.3vh" }}>
            {[
              { v:"Energy Grid", d:"DERMS/AMI governance, OT/ICS ISA 62443, power grid chain-of-custody from sensor to SCADA operator." },
              { v:"Water Infrastructure", d:"Nuclear water wells, water treatment chain, conservation receipts — EPA and NRC citation mapping." },
              { v:"Robotics", d:"Humanoid robot governance, surgical robot receipt chain, prosthetics AI accountability." },
            ].map((item) => (
              <div key={item.v} style={{ padding:"2vh 1.5vw", background:CARD, borderRadius:"0.6vw", borderLeft:`3px solid ${PURPLE}` }}>
                <div style={{ fontSize:"2.8vw", fontWeight:700, marginBottom:"0.4vh" }}>{item.v}</div>
                <div style={{ fontSize:"2.5vw", color:MUTED, lineHeight:1.4 }}>{item.d}</div>
              </div>
            ))}
          </div>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.3vh" }}>
            {[
              { v:"Video & Media", d:"VeriGate frame anchoring, live pipeline integrity, temporal pHash chain for broadcast evidence." },
              { v:"Transportation", d:"Railroad chain governance, autonomous vehicle receipt, BVLOS drone delivery authorization." },
              { v:"Medical & Pharma", d:"Medical device AI governance, surgical robot chain-of-custody, FDA 21 CFR Part 11 audit trail." },
            ].map((item) => (
              <div key={item.v} style={{ padding:"2vh 1.5vw", background:CARD, borderRadius:"0.6vw", borderLeft:`3px solid ${GOLD}` }}>
                <div style={{ fontSize:"2.8vw", fontWeight:700, marginBottom:"0.4vh" }}>{item.v}</div>
                <div style={{ fontSize:"2.5vw", color:MUTED, lineHeight:1.4 }}>{item.d}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ padding:"2vh 2vw", background:`${PURPLE}12`, border:`1px solid ${PURPLE}33`, borderRadius:"0.8vw" }}>
          <div style={{ fontSize:"2.8vw", color:PURPLE, fontWeight:600 }}>One platform. One governance kernel. Every regulated sector. The receipt is always the same — only the regulatory citation changes.</div>
        </div>
      </div>

      <Folio n={15} total={18} />
    </div>
  );
}

// ── SLIDE 16 — LEGAL VERTICAL ─────────────────────────────────────────────
export function Slide16() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, display:"flex", width:"88vw", marginLeft:"6vw", gap:"5vw", alignItems:"center" }}>
        <div style={{ flex:"0 0 40vw", display:"flex", flexDirection:"column", gap:"2.5vh" }}>
          <Pill label="LEGAL VERTICAL" color={GOLD} />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:0, lineHeight:1.1, letterSpacing:"-0.03em" }}>
            The Only AI Governance<br />
            System Built to Survive<br />
            <span style={{ color:GOLD }}>Cross-Examination.</span>
          </h2>
          <p style={{ fontSize:"3vw", color:MUTED, margin:0, lineHeight:1.5 }}>
            Legal AI output without a tamper-evident chain is a liability instrument. Guardian Posse makes every LLM output court-ready from the moment it fires.
          </p>
          <div style={{ padding:"2vh 1.5vw", background:`${GOLD}12`, border:`1px solid ${GOLD}44`, borderRadius:"0.6vw" }}>
            <div style={{ fontSize:"2.5vw", color:GOLD, fontWeight:700, marginBottom:"0.5vh" }}>ABA Ethics + Chain-of-Custody</div>
            <div style={{ fontSize:"2.6vw", color:MUTED, lineHeight:1.4 }}>Every GP legal AI run produces an ABA ethics compliance bundle + NIST AI RMF + EU AI Act receipt — automatically, at run time.</div>
          </div>
        </div>

        <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"1.5vh" }}>
          {[
            { title:"Verified Legal AI", desc:"Every LLM output carries a CRTA chain receipt before reaching counsel. SHA-256 anchored. Re-derivable by any opposing party." },
            { title:"Operator Testimony Receipt", desc:"Cryptographic proof of who ran what query, with what model version, at what timestamp. Withstands deposition." },
            { title:"Court-Admissible Audit Package", desc:"Tamper-evident run log, input hash, model config receipt, and output chain — packaged for discovery production." },
            { title:"Law Enforcement VeriGate", desc:"Chain of custody from body-worn camera capture through VeriGate V3 verification to courtroom exhibit — unbroken." },
            { title:"Verdict Confidence Binding", desc:"GP's legal AI engine reports raw confidence, calibrated confidence, and chain-bound verdict flags — never a bare assertion. The receipt proves the output is general law, not legal advice." },
          ].map((item) => (
            <div key={item.title} style={{ padding:"1.5vh 1.5vw", background:CARD, borderRadius:"0.6vw", borderLeft:`3px solid ${GOLD}`, display:"flex", flexDirection:"column", gap:"0.4vh" }}>
              <div style={{ fontSize:"2.6vw", fontWeight:600 }}>{item.title}</div>
              <div style={{ fontSize:"2.4vw", color:MUTED, lineHeight:1.4 }}>{item.desc}</div>
            </div>
          ))}
        </div>
      </div>

      <Folio n={16} total={18} />
    </div>
  );
}

// ── SLIDE 17 — COMPETITIVE POSITION ──────────────────────────────────────
export function Slide17() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg blue />
      <Logo />

      <div style={{ position:"relative", zIndex:10, width:"88vw", display:"flex", flexDirection:"column", gap:"3vh" }}>
        <div>
          <Pill label="COMPETITIVE POSITION" color={BLUE} />
          <h2 style={{ fontSize:"4vw", fontWeight:800, margin:"1.5vh 0 0.5vh", letterSpacing:"-0.03em" }}>Every Other Vendor Adds a Layer. Guardian Posse Is the Layer.</h2>
        </div>

        <div style={{ display:"flex", gap:"2vw", alignItems:"flex-start" }}>
          <div style={{ flex:1, background:"rgba(255,95,95,0.08)", border:"1px solid rgba(255,95,95,0.25)", borderRadius:"0.8vw", padding:"2.5vh 2vw", display:"flex", flexDirection:"column", gap:"1.5vh" }}>
            <div style={{ fontSize:"2.5vw", fontWeight:700, color:"#FF8F8F" }}>Industry Standard Approach</div>
            {[
              "Compliance layer added after deployment",
              "Self-reported receipts — vendor must be trusted",
              "Cloud-based post-processing of AI outputs",
              "Separate audit tool to maintain and license",
              "No RTOS-native implementation available",
              "No formal-property proofs of governance claims",
              "Average $500K in CMMC readiness costs remain",
            ].map((line) => (
              <div key={line} style={{ display:"flex", gap:"0.8vw", alignItems:"flex-start" }}>
                <span style={{ color:"#FF5F5F", fontSize:"3vw", lineHeight:1.2 }}>x</span>
                <span style={{ fontSize:"2.8vw", color:MUTED, lineHeight:1.4 }}>{line}</span>
              </div>
            ))}
          </div>

          <div style={{ flex:1, background:`${GOLD}10`, border:`1px solid ${GOLD}44`, borderRadius:"0.8vw", padding:"2.5vh 2vw", display:"flex", flexDirection:"column", gap:"1.5vh" }}>
            <div style={{ fontSize:"2.5vw", fontWeight:700, color:GOLD }}>Guardian Posse Approach</div>
            {[
              "Governance kernel fires at chip — before any human sees the output",
              "Re-derivable by any auditor — zero vendor trust required",
              "RTOS-native, kernel-speed — no cloud dependency",
              "The governance layer IS the compliance evidence",
              "FreeRTOS · VxWorks · QNX · SafeRTOS · Linux embedded",
              "110 formal-property proofs — live in integration testbed",
              "900+ patent-pending inventions protect every layer",
            ].map((line) => (
              <div key={line} style={{ display:"flex", gap:"0.8vw", alignItems:"flex-start" }}>
                <span style={{ color:GOLD, fontSize:"3vw", lineHeight:1.2 }}>+</span>
                <span style={{ fontSize:"2.8vw", color:"rgba(255,255,255,0.85)", lineHeight:1.4 }}>{line}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ padding:"2vh 2vw", background:`${BLUE}12`, border:`1px solid ${BLUE}33`, borderRadius:"0.8vw" }}>
          <div style={{ fontSize:"2.8vw", fontWeight:600, color:BLUE }}>First-mover advantage across every regulated vertical. The moat is 504 filed patents deep.</div>
        </div>
      </div>

      <Folio n={17} total={18} />
    </div>
  );
}

// ── SLIDE 18 — Q&A ────────────────────────────────────────────────────────
export function Slide18() {
  return (
    <div style={{ width:"100vw", height:"100vh", overflow:"hidden", backgroundColor:BG, fontFamily:"'Inter', sans-serif", position:"relative", color:TEXT, display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center" }}>
      <Bg />
      <Logo />

      <div style={{ position:"relative", zIndex:10, display:"flex", flexDirection:"column", alignItems:"center", textAlign:"center", maxWidth:"65vw", gap:"3vh" }}>
        <Pill label="Q & A" />
        <h2 style={{ fontSize:"5.5vw", fontWeight:800, margin:0, lineHeight:1.05, letterSpacing:"-0.03em" }}>
          Questions?
        </h2>
        <p style={{ fontSize:"3vw", color:MUTED, margin:0, lineHeight:1.5 }}>
          Guardian Posse LLC — Hardware-rooted AI governance from silicon to court record.
        </p>

        <div style={{ display:"flex", gap:"2vw", marginTop:"1vh" }}>
          <div style={{ padding:"2.5vh 3vw", background:CARD, border:`1px solid ${GOLD}44`, borderRadius:"0.8vw", display:"flex", flexDirection:"column", gap:"0.8vh" }}>
            <div style={{ fontSize:"2.3vw", color:GOLD, fontWeight:700 }}>Direct</div>
            <div style={{ fontSize:"2.8vw" }}>kojie@guardianposse.com</div>
          </div>
          <div style={{ padding:"2.5vh 3vw", background:CARD, border:`1px solid ${BLUE}44`, borderRadius:"0.8vw", display:"flex", flexDirection:"column", gap:"0.8vh" }}>
            <div style={{ fontSize:"2.3vw", color:BLUE, fontWeight:700 }}>Platform</div>
            <div style={{ fontSize:"2.8vw" }}>kojie.works</div>
          </div>
          <div style={{ padding:"2.5vh 3vw", background:CARD, border:`1px solid ${PURPLE}44`, borderRadius:"0.8vw", display:"flex", flexDirection:"column", gap:"0.8vh" }}>
            <div style={{ fontSize:"2.3vw", color:PURPLE, fontWeight:700 }}>Compliance</div>
            <div style={{ fontSize:"2.8vw" }}>gpcybersecurity.com</div>
          </div>
        </div>

        <div style={{ display:"flex", gap:"1.5vw", marginTop:"2vh", flexWrap:"wrap" as any, justifyContent:"center" }}>
          <Pill label="504 Patents Filed" />
          <Pill label="CMMC L2 Mapped" color={BLUE} />
          <Pill label="FIPS 140-3" color={BLUE} />
          <Pill label="NIST AI RMF" color={PURPLE} />
          <Pill label="EU AI Act Ready" color={PURPLE} />
          <Pill label="VOSB" color={GOLD} />
        </div>
      </div>

      <div style={{ position:"absolute", bottom:"4vh", left:"50%", transform:"translateX(-50%)", fontSize:"0.9vw", color:"rgba(255,255,255,0.25)", letterSpacing:"0.06em" }}>
        GUARDIAN POSSE LLC — CONFIDENTIAL — 2026
      </div>
    </div>
  );
}
