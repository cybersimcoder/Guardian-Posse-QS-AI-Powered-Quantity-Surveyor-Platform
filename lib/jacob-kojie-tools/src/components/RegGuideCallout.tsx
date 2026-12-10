import { BookOpen } from "lucide-react";
import { Link } from "wouter";

interface RegGuideCalloutProps {
  blogSlug: string;
  title: string;
  citation: string;
}

export default function RegGuideCallout({ blogSlug, title, citation }: RegGuideCalloutProps) {
  return (
    <Link to={`/blog/${blogSlug}`}>
      <div className="flex items-start gap-3 p-4 rounded-xl border border-primary/20 bg-primary/5 hover:bg-primary/10 transition-colors cursor-pointer group">
        <BookOpen className="w-4 h-4 text-primary mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-medium text-primary/80 italic tracking-normal mb-0.5">
            {citation} — Regulatory Reference
          </p>
          <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-snug">
            {title}
          </p>
          <p className="text-sm text-slate-400 mt-0.5 leading-relaxed">
            Read the standard that governs this calculation →
          </p>
        </div>
      </div>
    </Link>
  );
}
