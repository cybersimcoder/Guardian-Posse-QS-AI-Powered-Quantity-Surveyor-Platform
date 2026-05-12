import { BookOpen, ExternalLink, Clock, Tag, Calculator } from "lucide-react";

interface Post {
  slug: string;
  title: string;
  category: string;
  readTime: string;
  relatedTool?: { label: string; path: string };
}

export const POSTS: Post[] = [
  { slug: "kojie-works-platform-integration-autospec-guardian-qs", title: "One Project, Three Tools: How Kojie.works Connects AutoSpec, Kojie Tools, and Guardian QS", category: "Software", readTime: "6 min read" },
  { slug: "marssim-software-2026",                       title: "The Only Purpose-Built MARSSIM Final Status Survey Software in 2026",                              category: "Software",           readTime: "8 min read" },
  { slug: "dcgl-calculator-guide",                       title: "DCGL Calculator for C-14 and H-3: NRC Unrestricted Release Criteria Explained",                   category: "Nuclear — Technical", readTime: "10 min read", relatedTool: { label: "DCGL Calculator", path: "dcgl-calculator" } },
  { slug: "nuclear-decommissioning-quantity-surveyor",   title: "Why Nuclear Decommissioning Projects Fail: The Missing Quantity Surveyor",                        category: "Industry Analysis",   readTime: "7 min read" },
  { slug: "marssim-wilcoxon-rank-sum-test",              title: "MARSSIM Wilcoxon Rank Sum Test: Step-by-Step Guide + Free Calculator",                           category: "Nuclear — Technical", readTime: "12 min read", relatedTool: { label: "WRS Calculator", path: "wrs-calculator" } },
  { slug: "nrc-license-termination-checklist",           title: "NRC License Termination: The 14-Step Checklist (10 CFR 20.1402)",                                category: "Regulatory",          readTime: "9 min read",  relatedTool: { label: "WRS Calculator", path: "wrs-calculator" } },
  { slug: "marssim-survey-unit-classification",          title: "MARSSIM Survey Unit Classification: How to Get Class 1, 2, and 3 Right",                         category: "Nuclear — Technical", readTime: "9 min read",  relatedTool: { label: "Sample Size Calculator", path: "sample-size-calculator" } },
  { slug: "nuclear-decommissioning-contract-structure",  title: "Nuclear Decommissioning Contracts: Payment Milestones, Scope, and Avoiding Costly Disputes",      category: "Contract & Legal",    readTime: "8 min read" },
  { slug: "alara-nuclear-decommissioning",               title: "ALARA in Nuclear Decommissioning: What the NRC Actually Requires You to Document",                category: "Regulatory",          readTime: "7 min read",  relatedTool: { label: "ALARA Calculator", path: "alara-calculator" } },
  { slug: "nuclear-decommissioning-project-delays",      title: "Why Nuclear Decommissioning Projects Are Always Late: 7 Root Causes (And How to Prevent Them)",  category: "Project Management",  readTime: "8 min read" },
  { slug: "minimum-detectable-concentration-nuclear",    title: "Minimum Detectable Concentration (MDC) in Nuclear Decommissioning: Calculation Guide",            category: "Nuclear — Technical", readTime: "10 min read", relatedTool: { label: "MDA Calculator", path: "mda-calculator" } },
  { slug: "photographic-evidence-nuclear-decommissioning", title: "Photographic Evidence in Nuclear Decommissioning: What NRC Expects and How AI Vision Quantifies Progress", category: "Documentation",   readTime: "9 min read" },
  { slug: "instrument-calibration-chain-of-custody-marssim", title: "Radiation Instrument Calibration and Chain of Custody for MARSSIM Final Status Surveys",    category: "Instrumentation",     readTime: "8 min read",  relatedTool: { label: "MDA Calculator", path: "mda-calculator" } },
  { slug: "gamma-shielding-hvl-nuclear-dd",              title: "Gamma Shielding for Nuclear D&D: The HVL Method Explained",                                       category: "Nuclear — Technical", readTime: "7 min read",  relatedTool: { label: "Shielding Calculator", path: "shielding-calculator" } },
  { slug: "marssim-scan-survey-grid-planning",           title: "MARSSIM Scan Survey Grid Planning: Spacing, Coverage, and Time Estimation",                       category: "Nuclear — Technical", readTime: "8 min read",  relatedTool: { label: "Scan Planner", path: "scan-planner" } },
  { slug: "10-cfr-61-waste-classification-nuclear-dd",   title: "10 CFR 61 Waste Classification: How to Classify Your Nuclear D&D Waste",                         category: "Regulatory",          readTime: "9 min read",  relatedTool: { label: "Waste Class Calculator", path: "waste-classification" } },
  { slug: "decay-in-storage-nuclear-dd-cost-strategy",   title: "Decay-in-Storage: The Nuclear D&D Cost Strategy Most Projects Ignore",                            category: "Project Management",  readTime: "7 min read",  relatedTool: { label: "Decay Storage Calculator", path: "decay-storage" } },
];

const CATEGORY_COLORS: Record<string, string> = {
  "Software":            "bg-primary/10 text-primary border-primary/20",
  "Technical Guide":     "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  "Nuclear — Technical": "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  "Industry Analysis":   "bg-secondary/10 text-secondary border-secondary/20",
  "Regulatory":          "bg-orange-500/10 text-orange-400 border-orange-500/20",
  "Regulatory Guidance": "bg-orange-500/10 text-orange-400 border-orange-500/20",
  "Contract & Legal":    "bg-purple-500/10 text-purple-400 border-purple-500/20",
  "Project Management":  "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  "Documentation":       "bg-blue-500/10 text-blue-400 border-blue-500/20",
  "Instrumentation":     "bg-violet-500/10 text-violet-400 border-violet-500/20",
};

export default function Blogs() {
  const BASE_SITE = `${window.location.origin}/kojie-tools`;
  return (
    <div className="p-6 md:p-10 space-y-8 max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-display font-black text-foreground tracking-wide">
            Expert <span className="text-primary">Blog</span>
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Technical guides and regulatory analysis across nuclear decommissioning, electrical, mechanical, civil, and O&amp;G engineering — published on Kojie.works.
          </p>
        </div>
        <a
          href={`${BASE_SITE}/blog`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
        >
          <ExternalLink className="w-4 h-4" />
          View Public Blog
        </a>
      </div>

      <div className="grid gap-3">
        {POSTS.map((post) => (
          <a
            key={post.slug}
            href={`${BASE_SITE}/blog/${post.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-start gap-4 p-5 bg-card border border-border rounded-xl hover:border-primary/30 hover:bg-white/2 transition-all duration-200"
          >
            <div className="w-8 h-8 rounded-lg bg-muted/40 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-primary/10 transition-colors">
              <BookOpen className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border ${CATEGORY_COLORS[post.category] ?? "bg-muted/40 text-muted-foreground border-border"}`}>
                  <Tag className="w-2.5 h-2.5" />
                  {post.category}
                </span>
                <span className="flex items-center gap-1 text-[10px] text-muted-foreground font-mono">
                  <Clock className="w-2.5 h-2.5" />
                  {post.readTime}
                </span>
                {post.relatedTool && (
                  <a
                    href={`${BASE_SITE}/${post.relatedTool.path}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border bg-orange-500/10 text-orange-400 border-orange-500/20 hover:bg-orange-500/20 transition-colors"
                  >
                    <Calculator className="w-2.5 h-2.5" />
                    {post.relatedTool.label} →
                  </a>
                )}
              </div>
              <h3 className="text-sm font-semibold text-foreground leading-snug group-hover:text-primary transition-colors">
                {post.title}
              </h3>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/40 group-hover:text-primary/60 shrink-0 mt-1 transition-colors" />
          </a>
        ))}
      </div>

      <div className="text-center pt-4">
        <p className="text-xs text-muted-foreground">
          {POSTS.length} articles · Published on{" "}
          <a href={`${BASE_SITE}/blog`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            kojie.works
          </a>
        </p>
      </div>
    </div>
  );
}
