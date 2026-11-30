import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ShieldAlert } from "lucide-react";
import { SdvosbBadge } from "@/components/SdvosbBadge";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="text-center max-w-md">
        <ShieldAlert className="w-16 h-16 text-primary mx-auto mb-6 opacity-80" />
        <h1 className="text-5xl font-display font-bold mb-4">404</h1>
        <h2 className="text-2xl font-display text-muted-foreground mb-8">System Not Found</h2>
        
        <div className="font-mono text-sm text-muted-foreground bg-card border border-border p-4 rounded-lg mb-8 text-left">
          <p className="mb-2">&gt; Location: Unknown route</p>
          <p className="mb-2">&gt; Status: Connection failed</p>
          <p className="text-destructive">&gt; Error: Surface does not exist in current context</p>
        </div>

        <Link href="/">
          <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90">
            Return to Base
          </Button>
        </Link>
      </div>
      <div className="mt-12">
        <SdvosbBadge />
      </div>
    </div>
  );
}
