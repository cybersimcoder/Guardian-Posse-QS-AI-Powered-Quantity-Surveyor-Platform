import React, { useState } from 'react';
import {
  ACTIVE_FRAMEWORKS,
  FRAMEWORK_EVIDENCE_PROFILES,
  CATO_OPERATIONS,
  INSURANCE_UNDERWRITING_OPERATIONS,
  type EvidenceOperation,
  type ActiveFramework
} from '@/lib/governanceEvidenceModel';
import { BookOpen, ShieldCheck, ChevronRight, Hash, Users, Clock, AlertTriangle, Layers, Zap } from 'lucide-react';

const SECTIONS = [
  ...ACTIVE_FRAMEWORKS.map(fw => ({ id: fw, title: fw, type: 'framework' as const })),
  { id: 'cATO', title: 'cATO Monitoring', type: 'custom' as const },
  { id: 'Insurance', title: 'Cyber-Insurance Underwriting', type: 'custom' as const }
];

export default function FrameworkOperations() {
  const [activeId, setActiveId] = useState<string>(SECTIONS[0].id);

  const activeSection = SECTIONS.find(s => s.id === activeId);

  let content = null;
  if (activeSection?.type === 'framework') {
    const profile = FRAMEWORK_EVIDENCE_PROFILES[activeSection.id as ActiveFramework];
    content = (
      <div className="space-y-8 animate-fade-in">
        <div className="border-b border-border/50 pb-6">
          <h1 className="text-3xl font-bold tracking-tight text-foreground mb-3">{profile.framework} Operations</h1>
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
            <h3 className="text-sm font-semibold text-primary mb-1">Applicability</h3>
            <p className="text-sm text-primary/80 leading-relaxed">{profile.applicabilityPrompt}</p>
          </div>
        </div>
        <div className="space-y-6">
          {profile.operations.map(op => <OperationCard key={op.id} operation={op} />)}
        </div>
      </div>
    );
  } else if (activeSection?.id === 'cATO') {
    content = (
      <div className="space-y-8 animate-fade-in">
        <div className="border-b border-border/50 pb-6">
          <h1 className="text-3xl font-bold tracking-tight text-foreground mb-3">cATO Continuous Monitoring</h1>
          <p className="text-sm text-muted-foreground">Operational playbooks for continuous authorization and risk decisions.</p>
        </div>
        <div className="space-y-6">
          {CATO_OPERATIONS.map(op => <OperationCard key={op.id} operation={op} />)}
        </div>
      </div>
    );
  } else if (activeSection?.id === 'Insurance') {
    content = (
      <div className="space-y-8 animate-fade-in">
        <div className="border-b border-border/50 pb-6">
          <h1 className="text-3xl font-bold tracking-tight text-foreground mb-3">Cyber-Insurance Underwriting</h1>
          <p className="text-sm text-muted-foreground">Evidence packages supporting application, renewal, and material change underwriting.</p>
        </div>
        <div className="space-y-6">
          {INSURANCE_UNDERWRITING_OPERATIONS.map(op => <OperationCard key={op.id} operation={op} />)}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-20 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 mb-8">
          <BookOpen className="w-5 h-5 text-primary" />
          <span className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground">
            Governance Playbooks
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          <div className="lg:col-span-1 space-y-1">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-4 px-3">Frameworks & Profiles</h2>
            {SECTIONS.map(s => (
              <button
                key={s.id}
                onClick={() => setActiveId(s.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm transition-all ${
                  activeId === s.id 
                    ? 'bg-primary text-primary-foreground font-semibold shadow-md' 
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                }`}
              >
                <span className="text-left">{s.title}</span>
                {activeId === s.id && <ChevronRight className="w-4 h-4 opacity-70 shrink-0" />}
              </button>
            ))}
          </div>

          <div className="lg:col-span-3">
            {content}
          </div>
        </div>
      </div>
    </div>
  );
}

function OperationCard({ operation }: { operation: EvidenceOperation }) {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm hover:shadow-md transition-shadow">
      <div className="p-5 border-b border-border bg-muted/10">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[10px] font-mono font-bold bg-primary/10 text-primary px-2 py-0.5 rounded border border-primary/20">
                {operation.id}
              </span>
            </div>
            <h3 className="text-lg font-bold text-foreground">{operation.title}</h3>
            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{operation.objective}</p>
          </div>
        </div>
      </div>
      
      <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-5">
          <ListSection title="Evidence Sources" items={operation.evidenceSources} icon={<Layers className="w-3.5 h-3.5" />} />
          <ListSection title="Outputs" items={operation.outputs} icon={<Hash className="w-3.5 h-3.5" />} />
          <ListSection title="Acceptance Criteria" items={operation.acceptanceCriteria} icon={<ShieldCheck className="w-3.5 h-3.5" />} />
        </div>
        
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <MetaBadge label="Owner" value={operation.accountableOwner} icon={<Users className="w-3 h-3" />} />
            <MetaBadge label="Cadence" value={operation.cadenceOrTrigger} icon={<Clock className="w-3 h-3" />} />
          </div>
          
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Procedures
            </h4>
            <div className="space-y-3">
              <ProcedureStep label="Examine" items={operation.examine} />
              <ProcedureStep label="Interview" items={operation.interview} />
              <ProcedureStep label="Test" items={operation.test} />
            </div>
          </div>
        </div>
      </div>

      <div className="px-5 py-4 border-t border-border bg-muted/10 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Independent Reviewer</span>
          <span className="text-xs text-foreground">{operation.independentReviewer}</span>
        </div>
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1 flex items-center gap-1">
            <Zap className="w-3 h-3 text-amber-500" /> Automation Boundary
          </span>
          <span className="text-xs text-foreground leading-relaxed">{operation.automationBoundary}</span>
        </div>
        <div className="md:col-span-2 border-t border-border/50 pt-3 mt-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Freshness</span>
          <span className="text-xs text-foreground">{operation.freshness}</span>
        </div>
      </div>
    </div>
  );
}

function ListSection({ title, items, icon }: { title: string; items: string[]; icon?: React.ReactNode }) {
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
        {icon} {title}
      </h4>
      <ul className="space-y-1.5">
        {items.map((item, idx) => (
          <li key={idx} className="text-sm text-foreground flex items-start gap-2">
            <span className="text-primary/60 mt-0.5">•</span>
            <span className="leading-snug">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MetaBadge({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded border border-border bg-muted/20 p-2">
      <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1 mb-1">
        {icon} {label}
      </div>
      <div className="text-xs font-medium text-foreground truncate" title={value}>{value}</div>
    </div>
  );
}

function ProcedureStep({ label, items }: { label: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded border border-border/60 bg-background overflow-hidden">
      <div className="bg-muted/30 px-3 py-1.5 border-b border-border/60 text-xs font-bold text-foreground">
        {label}
      </div>
      <div className="p-3 space-y-1.5">
        {items.map((item, idx) => (
          <div key={idx} className="text-xs text-muted-foreground flex items-start gap-2">
            <span className="text-muted-foreground/50 shrink-0">{idx + 1}.</span>
            <span className="leading-relaxed">{item}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
