import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Plus, HardHat, Camera, CheckCircle2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { DEMO_PROJECTS } from "@/lib/demo-data";
import { NewProjectModal } from "@/components/NewProjectModal";

export default function Dashboard() {
  const queryClient = useQueryClient();
  const [showNewProject, setShowNewProject] = useState(false);

  const { data: projectsData, isLoading } = useQuery({
    queryKey: ['/api/projects'],
    queryFn: async () => {
      try {
        const res = await fetch('/api/projects');
        if (!res.ok) throw new Error('Failed');
        return await res.json();
      } catch (e) {
        return DEMO_PROJECTS;
      }
    }
  });

  const projects = projectsData?.length ? projectsData : DEMO_PROJECTS;

  const handleProjectCreated = () => {
    queryClient.invalidateQueries({ queryKey: ['/api/projects'] });
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Active Projects</h1>
          <p className="text-muted-foreground mt-1">Kojie AI command center — nuclear decommissioning intelligence platform.</p>
        </div>
        <Button
          className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold tracking-wide shadow-lg shadow-primary/20"
          onClick={() => setShowNewProject(true)}
        >
          <Plus className="w-4 h-4 mr-2" />
          NEW PROJECT
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-64 bg-card rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {projects.map((project: any) => (
            <Link key={project.id} href={`/projects/${project.id}`} className="block group">
              <Card className="glass-panel border-border/50 hover:border-primary/50 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10 overflow-hidden relative h-full flex flex-col">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-cyan-500 opacity-50 group-hover:opacity-100 transition-opacity" />
                <CardContent className="p-6 flex-1 flex flex-col">
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-3 bg-muted rounded-xl">
                      <HardHat className="w-6 h-6 text-primary" />
                    </div>
                    <Badge variant={project.status === 'active' ? 'default' : 'secondary'} className="bg-primary/10 text-primary border-primary/20">
                      {project.status.toUpperCase()}
                    </Badge>
                  </div>
                  
                  <h3 className="text-xl font-bold text-foreground mb-1 group-hover:text-primary transition-colors">{project.name}</h3>
                  <p className="text-sm text-muted-foreground mb-6 flex-1">{project.clientName}</p>
                  
                  <div className="grid grid-cols-2 gap-4 mb-6 p-4 bg-background/50 rounded-xl border border-border/50">
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1"><Camera className="w-3 h-3"/> Photos</p>
                      <p className="text-lg font-mono text-foreground">{(project.photoCount ?? 0).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> Progress</p>
                      <p className="text-lg font-mono text-foreground">{project.overallCompletion ?? 0}%</p>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>Overall Completion</span>
                      <span className="font-mono text-primary">{project.overallCompletion ?? 0}%</span>
                    </div>
                    <Progress value={project.overallCompletion ?? 0} className="h-1.5" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}

          {/* Add project card */}
          <button
            onClick={() => setShowNewProject(true)}
            className="group border-2 border-dashed border-border hover:border-primary/40 rounded-2xl p-6 flex flex-col items-center justify-center gap-3 transition-all duration-300 hover:bg-primary/5 min-h-[200px]"
          >
            <div className="w-12 h-12 rounded-xl border-2 border-dashed border-border group-hover:border-primary/40 flex items-center justify-center transition-all duration-300">
              <Plus className="w-6 h-6 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
            <div className="text-center">
              <p className="text-sm font-bold text-muted-foreground group-hover:text-foreground transition-colors">Add New Project</p>
              <p className="text-xs text-muted-foreground/60 mt-1">AI-assisted configuration</p>
            </div>
          </button>
        </div>
      )}

      <NewProjectModal
        open={showNewProject}
        onClose={() => setShowNewProject(false)}
        onCreated={handleProjectCreated}
      />
    </div>
  );
}
