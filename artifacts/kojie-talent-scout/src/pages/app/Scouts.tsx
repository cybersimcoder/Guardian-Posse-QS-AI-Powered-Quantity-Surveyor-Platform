import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { PlusCircle, Search } from "lucide-react";

export default function Scouts() {
  return (
    <AppLayout>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold">Active Scouts</h1>
          <p className="text-muted-foreground mt-1">Manage your autonomous sourcing agents.</p>
        </div>
        <Button className="bg-primary text-primary-foreground">
          <PlusCircle className="w-4 h-4 mr-2" />
          New Scout
        </Button>
      </div>

      <div className="flex flex-col items-center justify-center py-24 text-center border border-border border-dashed rounded-xl bg-card/30">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-6">
          <Search className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-xl font-display font-bold mb-2">No scouts running yet</h3>
        <p className="text-muted-foreground max-w-md mx-auto mb-6">
          Create your first scout to begin searching for candidates. The agent will surface profiles daily based on your parameters.
        </p>
        <Button variant="outline" className="border-border">
          Create Scout
        </Button>
      </div>
    </AppLayout>
  );
}
