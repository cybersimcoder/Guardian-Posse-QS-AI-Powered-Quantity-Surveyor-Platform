import { useLocation } from "wouter";
import { BookOpen, Clock, ChevronRight } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { BLOG_POSTS } from "@/data/blogPosts";
import { PLATFORM_URL } from "@/lib/platform";

export default function BlogList() {
  const [, setLoc] = useLocation();
  return (
    <>
      <SiteMeta
        title="Engineering Knowledge Base — Nuclear, Electrical, Mechanical, Civil, O&G | Kojie"
        description="Expert technical articles covering nuclear decommissioning (MARSSIM, DCGL, NRC license termination), electrical engineering, mechanical engineering, civil and structural engineering, data center infrastructure, and oil and gas process engineering. Free, peer-reviewed guidance from licensed engineers."
        keywords="nuclear decommissioning blog, MARSSIM guide, DCGL calculation, NRC license termination, nuclear decommissioning quantity surveyor, arc flash NFPA 70E, wire sizing NEC 310, concrete mix design ACI 211, beam deflection calculator, pipeline pressure drop, EVM project controls, engineering calculators free"
        canonical="https://kojie.works/kojie-tools/blog"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Blog", "item": "https://kojie.works/kojie-tools/blog" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "Blog",
            "name": "Kojie Engineering Knowledge Base",
            "description": "Expert technical articles on nuclear decommissioning (MARSSIM, DCGL, NRC), electrical engineering (arc flash, NEC), mechanical engineering, civil and structural engineering, data center infrastructure, and O&G process engineering.",
            "url": "https://kojie.works/kojie-tools/blog",
            "publisher": {
              "@type": "Organization",
              "name": "cpwe.biz (Guardian Posse), LLC",
              "logo": { "@type": "ImageObject", "url": "https://kojie.works/kojie-tools/kojie-logo.jpg" }
            },
            "author": {
              "@type": "Person",
              "name": "Robert A. Collins",
              "jobTitle": "Principal Consultant — Engineering & Radiological Services"
            }
          }
        ]}
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <BookOpen className="w-3.5 h-3.5" />
            Expert Knowledge Base
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Engineering Knowledge Base</h1>
          <p className="text-muted-foreground">Every guide here is grounded in a specific regulation — 10&nbsp;CFR, MARSSIM, NUREG, NFPA, NEC, ISO, or ACI. That standard drives the math. The math drives the calculator. Start reading, or jump straight to the tool.</p>
        </div>

        <div className="space-y-5">
          {BLOG_POSTS.map((post, i) => (
            <button
              key={post.slug}
              onClick={() => setLoc(`/blog/${post.slug}`)}
              className="w-full text-left group bg-card border border-border rounded-2xl hover:border-primary/30 transition-all duration-200 hover:-translate-y-0.5 overflow-hidden"
            >
              {/* Thumbnail */}
              <div className="w-full aspect-video overflow-hidden">
                <img
                  src={post.image}
                  alt={post.imageAlt}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                />
              </div>

              <div className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-primary uppercase tracking-wider bg-primary/10 px-2 py-0.5 rounded-full">{post.category}</span>
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />{post.readTime}</span>
                    </div>
                    <h2 className="text-lg font-bold text-foreground leading-snug group-hover:text-primary transition-colors">{post.title}</h2>
                    <p className="text-sm text-muted-foreground leading-relaxed">{post.excerpt}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {post.tags.slice(0, 4).map(tag => (
                        <span key={tag} className="text-[10px] font-mono text-muted-foreground bg-muted/40 px-2 py-0.5 rounded">{tag}</span>
                      ))}
                    </div>
                  </div>
                  <div className="shrink-0 text-2xl font-display font-bold text-muted/30 tabular-nums self-center hidden sm:block">
                    0{i + 1}
                  </div>
                </div>
                <div className="flex items-center gap-1 mt-4 text-xs text-primary font-bold">
                  Read article <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="p-6 bg-card border border-border rounded-2xl text-center space-y-3">
          <h3 className="font-bold text-foreground">Get Notified of New Articles</h3>
          <p className="text-sm text-muted-foreground">We publish expert technical guides on nuclear decommissioning, MARSSIM methodology, electrical engineering, civil and structural analysis, and engineering best practices.</p>
          <a
            href={PLATFORM_URL}
            className="inline-block px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity"
          >
            Join Kojie — Free Access →
          </a>
        </div>
      </div>
    </>
  );
}
