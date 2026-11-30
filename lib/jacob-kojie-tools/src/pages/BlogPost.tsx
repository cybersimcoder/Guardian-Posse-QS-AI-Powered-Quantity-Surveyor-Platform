import { useRoute, useLocation } from "wouter";
import { ArrowLeft, Clock, Tag, Calculator, BarChart2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { BLOG_POSTS } from "@/data/blogPosts";
import { PLATFORM_URL } from "@/lib/platform";
import BlogAskWidget from "@/components/BlogAskWidget";

export default function BlogPost() {
  const [, params] = useRoute("/blog/:slug");
  const [, setLoc] = useLocation();
  const post = BLOG_POSTS.find(p => p.slug === params?.slug);

  if (!post) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center space-y-4">
        <p className="text-2xl font-display text-foreground">Article not found</p>
        <button onClick={() => setLoc("/blog")} className="text-primary hover:underline text-sm">← Back to Blog</button>
      </div>
    );
  }

  return (
    <>
      <SiteMeta
        title={`${post.title} | Kojie Nuclear Decommissioning`}
        description={post.excerpt}
        keywords={post.tags.join(", ")}
        canonical={`https://kojie.works/kojie-tools/blog/${post.slug}`}
        ogImage={`https://kojie.works${post.image}`}
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "TechArticle",
            "headline": post.title,
            "description": post.excerpt,
            "image": `https://kojie.works${post.image}`,
            "url": `https://kojie.works/kojie-tools/blog/${post.slug}`,
            "inLanguage": "en-US",
            "author": {
              "@type": "Person",
              "name": "Robert A. Collins",
              "jobTitle": "Principal Consultant — Radiological Engineering",
              "worksFor": { "@type": "Organization", "name": "Guardian Posse, LLC" }
            },
            "publisher": {
              "@type": "Organization",
              "name": "Guardian Posse, LLC",
              "logo": { "@type": "ImageObject", "url": "https://kojie.works/kojie-tools/kojie-logo.jpg" }
            },
            "keywords": post.tags.join(", "),
            "articleSection": post.category,
            "about": {
              "@type": "Thing",
              "name": "Nuclear Decommissioning",
              "description": "Radiological decommissioning and decontamination of nuclear facilities per MARSSIM and NRC regulations."
            }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Blog", "item": "https://kojie.works/kojie-tools/blog" },
              { "@type": "ListItem", "position": 3, "name": post.title, "item": `https://kojie.works/kojie-tools/blog/${post.slug}` }
            ]
          }
        ]}
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        {/* Back */}
        <button onClick={() => setLoc("/blog")} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to Blog
        </button>

        {/* Header */}
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-primary uppercase tracking-wider bg-primary/10 px-2.5 py-1 rounded-full">{post.category}</span>
            <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />{post.readTime}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground leading-tight">{post.title}</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">{post.excerpt}</p>
          <div className="flex flex-wrap gap-2">
            {post.tags.map(tag => (
              <span key={tag} className="text-[13px] font-mono text-muted-foreground bg-muted/40 px-2 py-0.5 rounded flex items-center gap-1">
                <Tag className="w-2.5 h-2.5" />{tag}
              </span>
            ))}
          </div>
        </div>

        {/* Hero Image */}
        <div className="rounded-2xl overflow-hidden border border-border aspect-video w-full">
          <img
            src={post.image}
            alt={post.imageAlt}
            className="w-full h-full object-cover"
            loading="eager"
          />
        </div>

        {/* Divider */}
        <div className="h-px bg-gradient-to-r from-primary/30 via-border to-transparent" />

        {/* Content */}
        <article className="prose-custom" dangerouslySetInnerHTML={{ __html: post.content }} />

        {/* Tool CTA */}
        {post.toolCta && (
          <div className="p-6 bg-card border border-primary/20 rounded-2xl space-y-3">
            <p className="text-sm font-bold text-foreground">{post.toolCta.label}</p>
            <button
              onClick={() => setLoc(post.toolCta!.path)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity"
            >
              {post.toolCta.path.includes("dcgl") ? <Calculator className="w-4 h-4" /> : <BarChart2 className="w-4 h-4" />}
              {post.toolCta.text}
            </button>
          </div>
        )}

        {/* Footer CTA */}
        <div className="p-6 bg-gradient-to-br from-primary/5 via-card to-card border border-border rounded-2xl text-center space-y-3">
          <p className="font-display font-bold text-foreground">Manage Your Entire D&D Project with Kojie</p>
          <p className="text-sm text-muted-foreground">MARSSIM survey management · BOQ / progress claims · 4-agent AI consensus · NRC & KDHE compliance reporting</p>
          <a
            href={PLATFORM_URL}
            className="inline-block px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity"
          >
            Access Kojie Platform →
          </a>
        </div>

        {/* More posts */}
        <div className="space-y-4">
          <h3 className="font-bold text-foreground text-sm">More Articles</h3>
          <div className="space-y-2">
            {BLOG_POSTS.filter(p => p.slug !== post.slug).slice(0, 3).map(p => (
              <button
                key={p.slug}
                onClick={() => { setLoc(`/blog/${p.slug}`); window.scrollTo(0, 0); }}
                className="w-full text-left p-4 rounded-xl border border-border hover:border-primary/30 transition-colors group"
              >
                <span className="text-[13px] text-primary font-mono">{p.category}</span>
                <p className="text-sm font-bold text-foreground mt-0.5 group-hover:text-primary transition-colors leading-snug">{p.title}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      <BlogAskWidget
        postTitle={post.title}
        postExcerpt={post.excerpt}
        postTags={post.tags}
        postContent={post.content}
      />
    </>
  );
}
