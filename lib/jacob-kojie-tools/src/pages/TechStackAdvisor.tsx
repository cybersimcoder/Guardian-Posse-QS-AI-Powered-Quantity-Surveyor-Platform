import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Code2, Info, ChevronDown, ChevronUp } from "lucide-react";

interface Q { id: string; q: string; opts: string[] }
const QUESTIONS: Q[] = [
  { id: "type",      q: "What are you building?",                       opts: ["Web app (SaaS/dashboard)", "Public marketing site", "Mobile app", "REST / GraphQL API", "CLI tool", "Data pipeline / ETL", "Embedded / IoT", "Desktop app"] },
  { id: "scale",     q: "Expected scale at launch",                     opts: ["Personal / hobby (<100 users)", "Small team (<1K users)", "Startup (1K–50K users)", "Growth (50K–1M users)", "Enterprise (1M+ users)"] },
  { id: "team",      q: "Your team's primary background",               opts: ["JavaScript / TypeScript", "Python", "Java / Kotlin", "Go", "Rust", "PHP", "Ruby", "C# / .NET", "Mixed / no preference"] },
  { id: "realtime",  q: "Real-time requirements?",                      opts: ["None", "Live data refresh (polling OK)", "Push notifications", "Collaborative editing", "Low-latency game / trading (<5ms)"] },
  { id: "auth",      q: "Authentication complexity",                    opts: ["None required", "Simple (email/password)", "OAuth social login", "Enterprise SSO / SAML", "Hardware token / PIV / CAC"] },
  { id: "data",      q: "Data model type",                              opts: ["Relational (structured, SQL)", "Document (flexible JSON)", "Graph relationships", "Time-series / metrics", "Key-value / cache", "Mixed / unsure"] },
  { id: "budget",    q: "Infrastructure budget orientation",             opts: ["Free / zero-cost hosting", "Low cost (<$50/mo)", "Moderate ($50–$500/mo)", "Cost is not a constraint"] },
  { id: "compliance", q: "Compliance requirements?",                    opts: ["None", "GDPR / CCPA privacy", "HIPAA (healthcare)", "SOC 2 / NIST 800-53", "FedRAMP / DoD CMMC", "PCI-DSS (payments)"] },
];

type Answers = Record<string, string>;

interface StackRec { name: string; score: number; why: string[]; tradeoffs: string[]; deploy: string[]; links: { label: string; url: string }[] }

function recommend(a: Answers): StackRec[] {
  const stacks: StackRec[] = [];

  const isJS = !a.team || a.team.includes("JavaScript");
  const isPy = a.team?.includes("Python");
  const isGo = a.team?.includes("Go");
  const isRust = a.team?.includes("Rust");

  const isMobile = a.type?.includes("Mobile");
  const isAPI = a.type?.includes("API");
  const isCLI = a.type?.includes("CLI");
  const isPipeline = a.type?.includes("Data pipeline");
  const isWeb = a.type?.includes("Web app") || a.type?.includes("marketing");

  const isLargeScale = a.scale?.includes("1M") || a.scale?.includes("Growth");
  const isSmall = a.scale?.includes("Personal") || a.scale?.includes("Small");
  const needsRealtime = a.realtime && !a.realtime.includes("None");
  const needsCompliance = a.compliance && !a.compliance.includes("None");
  const isFree = a.budget?.includes("Free");
  const isSQL = a.data?.includes("Relational");
  const isDocument = a.data?.includes("Document");

  if (isMobile) {
    stacks.push({ name: "React Native / Expo", score: 95,
      why: ["Cross-platform iOS + Android from one codebase", "Expo SDK covers camera, location, push notifications", "OTA updates without app store review", "Large ecosystem — same React knowledge as web"],
      tradeoffs: ["Performance ceiling below native Swift/Kotlin", "Large app bundle size", "Some native APIs require custom modules"],
      deploy: ["Expo Application Services (EAS)", "App Store / Google Play"],
      links: [{ label: "expo.dev", url: "https://expo.dev" }, { label: "React Native docs", url: "https://reactnative.dev" }] });
    stacks.push({ name: "Flutter (Dart)", score: isJS ? 70 : 88,
      why: ["True native performance via Ahead-of-Time compilation", "Pixel-perfect UI on iOS, Android, web, and desktop", "Growing ecosystem, strong Google backing"],
      tradeoffs: ["Dart is a new language for most teams", "Smaller package ecosystem than React Native", "Larger learning curve"],
      deploy: ["App Store", "Google Play", "Firebase App Distribution"],
      links: [{ label: "flutter.dev", url: "https://flutter.dev" }] });
    return stacks;
  }

  if (isCLI || isPipeline) {
    if (isPy) stacks.push({ name: "Python (Typer / Click + Rich)", score: 95,
      why: ["Typer gives FastAPI-style CLI with type hints", "Rich for beautiful terminal output", "PyPI ecosystem unmatched for data/ML/ETL", "Great for scripting pipelines"],
      tradeoffs: ["Startup time vs. compiled languages", "Distribution requires Python runtime"],
      deploy: ["PyPI", "Docker", "pipx", "standalone binary via PyInstaller"],
      links: [{ label: "typer.tiangolo.com", url: "https://typer.tiangolo.com" }] });
    if (isGo || isRust || !isPy) stacks.push({ name: "Go (Cobra + Viper)", score: 90,
      why: ["Single binary distribution — no runtime needed", "Extremely fast startup", "Goroutines for concurrent pipeline stages", "Cross-compile to any OS/arch easily"],
      tradeoffs: ["Verbose error handling", "Smaller ecosystem than Python for data science"],
      deploy: ["Single binary", "Docker", "Homebrew tap"],
      links: [{ label: "cobra.dev", url: "https://cobra.dev" }] });
    if (isRust) stacks.push({ name: "Rust (Clap + Tokio)", score: 85,
      why: ["Zero-cost abstractions, maximum performance", "Memory safety without GC", "Best-in-class for high-throughput ETL"],
      tradeoffs: ["Steep learning curve", "Longer compile times", "Smaller ecosystem"],
      deploy: ["Single binary", "cargo install", "Docker"],
      links: [{ label: "rust-lang.org", url: "https://www.rust-lang.org" }] });
    return stacks;
  }

  if (isWeb || isAPI) {
    if (isJS || !isPy) {
      let nextScore = 90;
      if (isSmall) nextScore = 88;
      if (needsCompliance) nextScore = 92;
      stacks.push({ name: "Next.js 14 (App Router) + TypeScript", score: nextScore,
        why: [
          "Full-stack in one framework — React frontend + API routes",
          "Server Components reduce client JS bundle by 40-60%",
          "Built-in image optimization, caching, and ISR",
          "Vercel deployment in seconds, self-hostable on any Node.js platform",
          needsCompliance ? "Strong audit trail through server-side rendering" : "SEO-friendly by default",
        ],
        tradeoffs: ["App Router complexity vs. Pages Router familiarity", "Vendor lock-in risk with Vercel-specific features", "Cold starts on serverless"],
        deploy: ["Vercel", "Railway", "Render", "Docker on any VPS", "Replit"],
        links: [{ label: "nextjs.org", url: "https://nextjs.org" }] });

      stacks.push({ name: "React + Vite + Express (decoupled)", score: 85,
        why: ["Clear separation of frontend and API", "Vite is fastest dev server available", "Flexibility to swap either layer independently", "Easier to scale frontend and backend separately"],
        tradeoffs: ["Two deployments to manage", "No built-in SSR (can add with custom server)", "More configuration required"],
        deploy: isFree ? ["Replit", "Netlify (frontend) + Railway (API)"] : ["Vercel (frontend) + Railway (API)", "Docker on VPS"],
        links: [{ label: "vitejs.dev", url: "https://vitejs.dev" }] });
    }

    if (isPy) {
      stacks.push({ name: "FastAPI + React/Vite", score: 93,
        why: ["FastAPI is the fastest Python framework (async, OpenAPI auto-generated)", "Type-safe API with Pydantic — catches bugs at the schema level", "Automatic Swagger UI for API documentation", "Python ecosystem for ML/data integration"],
        tradeoffs: ["Two languages to maintain", "Python async requires careful understanding", "FastAPI is newer, smaller community than Django"],
        deploy: ["Docker", "Railway", "Render", "Fly.io"],
        links: [{ label: "fastapi.tiangolo.com", url: "https://fastapi.tiangolo.com" }] });

      if (needsCompliance) stacks.push({ name: "Django + Django REST Framework", score: 85,
        why: ["Batteries-included: admin, ORM, migrations, auth, sessions", "Mature ecosystem — best choice for HIPAA/SOC2 compliance patterns", "Built-in CSRF protection, SQL injection prevention", "Django Channels for WebSocket support"],
        tradeoffs: ["Slower than FastAPI for pure API workloads", "More opinionated — can feel constraining", "Heavier for simple applications"],
        deploy: ["Heroku", "Railway", "Docker on AWS ECS", "Render"],
        links: [{ label: "djangoproject.com", url: "https://djangoproject.com" }] });
    }

    if (isGo || isLargeScale) {
      stacks.push({ name: "Go (Gin / Fiber) + React", score: isGo ? 92 : 78,
        why: ["Go compiles to a single binary — minimal container overhead", "3–10× faster than Node.js for CPU-bound API workloads", "Goroutines handle 100K+ concurrent connections trivially", "Excellent for microservices and gRPC"],
        tradeoffs: ["More verbose than Node/Python for CRUD APIs", "Smaller ORM ecosystem", "Less suitable for rapid prototyping"],
        deploy: ["Docker (tiny images)", "Fly.io", "Cloud Run", "Kubernetes"],
        links: [{ label: "gin-gonic.com", url: "https://gin-gonic.com" }] });
    }
  }

  if (stacks.length === 0) {
    stacks.push({ name: "Next.js + TypeScript", score: 80,
      why: ["Strong default choice for most web projects", "Large community, extensive documentation", "Full-stack capability reduces infrastructure complexity"],
      tradeoffs: ["May be overkill for simple sites", "Learning curve for App Router"],
      deploy: ["Vercel", "Railway", "Replit"],
      links: [{ label: "nextjs.org", url: "https://nextjs.org" }] });
  }

  const dbRec = isSQL ? "PostgreSQL (via Drizzle ORM or Prisma)" : isDocument ? "MongoDB (Mongoose) or Firestore" : isSmall ? "SQLite (via Turso for serverless)" : "PostgreSQL";
  stacks.forEach(s => { if (!s.why.some(w => w.includes("database"))) s.why.push(`Database: ${dbRec}`); });

  return stacks.sort((a, b) => b.score - a.score);
}

export default function TechStackAdvisor() {
  const [answers, setAnswers] = useState<Answers>({});
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const answered = Object.keys(answers).length;
  const recs = useMemo(() => answered >= 2 ? recommend(answers) : [], [answers]);

  const toggle = (i: number) => setExpanded(s => ({ ...s, [i]: !s[i] }));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Tech Stack Advisor — What Tech Stack Should I Use? | Kojie Tools"
        description="Answer 8 questions about your project and get a ranked tech stack recommendation with trade-off analysis, deployment targets, and reasoning. Part of the commercially licensed calculator bundle. React, Next.js, FastAPI, Go, Flutter, and more."
        keywords="tech stack recommender, what tech stack should I use, best tech stack for my project, tech stack advisor, choose tech stack, react vs nextjs vs fastapi, tech stack comparison, stack selector"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
              <Code2 className="w-6 h-6 text-indigo-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Tech Stack Advisor</h1>
              <p className="text-sm text-muted-foreground">Innovation Forge · Answer 8 questions → ranked stack recommendation with trade-off analysis</p>
            </div>
          </div>
          <div className="bg-card border border-indigo-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
            <span>Recommendations appear after answering 2+ questions — results refine as you answer more. This tool maps your project requirements to battle-tested stack patterns from production systems, not marketing claims.</span>
          </div>
        </div>

        <div className="space-y-4">
          {QUESTIONS.map((q, qi) => (
            <div key={q.id} className="bg-card border border-border rounded-xl p-4">
              <p className="text-sm font-semibold text-foreground mb-3">
                <span className="text-indigo-400 font-mono mr-2">{String(qi + 1).padStart(2,"0")}.</span>
                {q.q}
              </p>
              <div className="flex flex-wrap gap-2">
                {q.opts.map(o => (
                  <button key={o} onClick={() => setAnswers(a => ({ ...a, [q.id]: o }))}
                    className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${answers[q.id] === o ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-300 font-semibold" : "bg-background border-border text-muted-foreground hover:border-indigo-500/30 hover:text-foreground"}`}>
                    {o}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {recs.length > 0 && (
          <div className="space-y-4">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Recommendations — {answered} of {QUESTIONS.length} questions answered</p>
            {recs.slice(0, 4).map((rec, i) => (
              <div key={rec.name} className={`bg-card border rounded-xl overflow-hidden ${i === 0 ? "border-indigo-500/40" : "border-border"}`}>
                <div className="flex items-center gap-3 p-4 cursor-pointer" onClick={() => toggle(i)}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 ${i === 0 ? "bg-indigo-500 text-foreground" : "bg-muted text-muted-foreground"}`}>
                    #{i+1}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-foreground">{rec.name}</p>
                      {i === 0 && <span className="text-[13px] px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono">Best match</span>}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 h-1.5 bg-border rounded-full overflow-hidden max-w-[120px]">
                        <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${rec.score}%` }} />
                      </div>
                      <span className="text-xs font-mono text-muted-foreground">{rec.score}% match</span>
                    </div>
                  </div>
                  {expanded[i] ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </div>
                {expanded[i] && (
                  <div className="border-t border-border px-4 py-4 bg-background/30 space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-indigo-400 mb-1.5">Why this stack fits your project</p>
                      <ul className="space-y-1">
                        {rec.why.map(w => <li key={w} className="text-xs text-muted-foreground flex items-start gap-1.5"><span className="text-indigo-400 shrink-0">·</span>{w}</li>)}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-yellow-400 mb-1.5">Trade-offs to be aware of</p>
                      <ul className="space-y-1">
                        {rec.tradeoffs.map(t => <li key={t} className="text-xs text-muted-foreground flex items-start gap-1.5"><span className="text-yellow-400 shrink-0">·</span>{t}</li>)}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1.5">Deployment options</p>
                      <div className="flex flex-wrap gap-1.5">
                        {rec.deploy.map(d => <span key={d} className="text-xs px-2 py-0.5 rounded-full bg-muted border border-border text-muted-foreground font-mono">{d}</span>)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {answered < 2 && (
          <div className="bg-card border border-dashed border-border rounded-xl p-8 text-center">
            <Code2 className="w-10 h-10 text-indigo-400/40 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">Answer at least 2 questions above to see recommendations</p>
          </div>
        )}
      </div>
    </div>
  );
}
