import { useRoute, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Calendar, HardHat } from "lucide-react";
import { DEMO_PROJECTS } from "@/lib/demo-data";
import { Badge } from "@/components/ui/badge";

export default function ProjectDetail() {
  const [match, params] = useRoute("/projects/:id");
  const [, setLocation] = useLocation();
  const id = params?.id;

  const { data: project } = useQuery({
    queryKey: [`/api/projects/${id}`],
    queryFn: async () => {
      try {
        const res = await fetch(`/api/projects/${id}`);
        if (!res.ok) throw new Error();
        return await res.json();
      } catch (e) {
        return DEMO_PROJECTS.find(p => p.id === Number(id)) || DEMO_PROJECTS[0];
      }
    }
  });

  if (!project) return null;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="glass-panel p-8 rounded-2xl border border-border relative overflow-hidden">
        <div className="absolute -right-20 -top-20 w-64 h-64 bg-primary/10 rounded-full blur-[80px]" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <Badge className="bg-primary/20 text-primary border-primary/30 font-mono tracking-widest">{project.status.toUpperCase()}</Badge>
              <span className="text-xs text-muted-foreground font-mono">ID: {project.id}</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-bold text-foreground mb-3">{project.name}</h1>
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4 text-primary" /> {project.address}</span>
              <span className="flex items-center gap-1.5"><HardHat className="w-4 h-4 text-secondary" /> {project.clientName}</span>
              <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4 text-cyan-500" /> Updated {new Date(project.lastUpdateDate).toLocaleDateString()}</span>
            </div>
          </div>
          
          <div className="flex gap-4">
            <div className="p-4 bg-background/80 rounded-xl border border-border min-w-[120px] text-center">
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Photos</p>
              <p className="text-2xl font-mono text-foreground font-bold">{project.photoCount}</p>
            </div>
            <div className="p-4 bg-background/80 rounded-xl border border-border min-w-[120px] text-center">
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Completion</p>
              <p className="text-2xl font-mono text-primary font-bold">{project.overallCompletion}%</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { title: "Photo Library", desc: "View and manage 360° panoramas and standard photos.", path: `/projects/${id}/photos`, color: "from-cyan-500/20 to-transparent", border: "hover:border-cyan-500/50" },
          { title: "Ask a Question", desc: "Agent focus group consensus on quantities.", path: `/projects/${id}/ask`, color: "from-primary/20 to-transparent", border: "hover:border-primary/50" },
          { title: "Measurements & BOQ", desc: "Track progress against Bill of Quantities.", path: `/projects/${id}/measurements`, color: "from-secondary/20 to-transparent", border: "hover:border-secondary/50" }
        ].map(card => (
          <div 
            key={card.title}
            onClick={() => setLocation(card.path)}
            className={`cursor-pointer p-6 rounded-2xl bg-gradient-to-br ${card.color} bg-card border border-border transition-all duration-300 hover:-translate-y-1 ${card.border}`}
          >
            <h3 className="text-xl font-bold text-foreground mb-2">{card.title}</h3>
            <p className="text-sm text-muted-foreground">{card.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
