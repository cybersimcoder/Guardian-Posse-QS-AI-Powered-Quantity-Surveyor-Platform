import { Link } from 'wouter';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-background text-foreground fpe-noise">
      <div className="fpe-grid-texture" />
      <div className="relative z-10 flex max-w-md flex-col items-center p-8 text-center">
        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-destructive/30 bg-destructive/10">
          <AlertCircle className="h-8 w-8 text-destructive" />
        </div>

        <h1 className="font-mono text-[13px] font-bold tracking-[0.2em] text-destructive uppercase mb-2">
          Telemetry Loss
        </h1>
        <h2 className="text-3xl font-bold tracking-tight mb-4">
          Sector Not Found
        </h2>

        <p className="mb-8 text-sm text-muted-foreground">
          The requested controls sector or project node does not exist in the current portfolio map. Verify the path or return to command.
        </p>

        <Link href="/">
          <Button variant="outline" className="font-mono hover-elevate">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Return to Dashboard
          </Button>
        </Link>
      </div>
    </div>
  );
}
