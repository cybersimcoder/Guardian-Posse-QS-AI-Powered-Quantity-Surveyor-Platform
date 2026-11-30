/**
 * Cybersecurity sources — authorized, project/pilot-scoped inventory of collected
 * artifacts and POA&Ms. Collection here is not assessment and not certification.
 * Evidence is uploaded through the canonical CMMC L2 uploader (/cmmc-l2); pilot
 * scope is reviewed in /nuclear-compliance. No unscoped capture-log APIs are used.
 */
import { Link } from 'wouter';
import { Shield, Upload, ClipboardCheck } from 'lucide-react';
import { CybersecuritySourcesPanel } from '@/components/CybersecuritySourcesPanel';

export default function Collect() {
  return (
    <div className="min-h-screen bg-background text-foreground pt-16">
      <div className="evidence-masthead border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5 text-primary" />
            <div>
              <h1 data-testid="text-collect-title" className="text-lg font-semibold leading-none">Cybersecurity sources</h1>
              <p className="text-xs text-muted-foreground mt-1">Collected artifacts and POA&amp;Ms for a project you are authorized to see. Collection is not assessment.</p>
            </div>
          </div>
          <div className="sm:ml-auto flex flex-wrap gap-2">
            <Link href="/cmmc-l2" data-testid="link-collect-evidence"
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-all">
              <Upload className="w-3.5 h-3.5" /> Collect evidence
            </Link>
            <Link href="/nuclear-compliance" data-testid="link-review-pilots"
              className="flex items-center gap-1.5 px-3 py-2 text-xs border border-border/50 rounded hover:bg-muted/40 transition-all">
              <ClipboardCheck className="w-3.5 h-3.5" /> Review pilot scope
            </Link>
          </div>
        </div>
      </div>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        <CybersecuritySourcesPanel />
      </div>
    </div>
  );
}
