import { useFrameworks, useImportFrameworks } from './api';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { RefreshCw, Database } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export function FrameworksView() {
  const { data, isLoading, error, refetch } = useFrameworks();
  const importFw = useImportFrameworks();
  const { toast } = useToast();

  const handleImport = () => {
    importFw.mutate(undefined, {
      onSuccess: () => toast({ title: 'Catalog imported' }),
      onError: (err: any) => toast({ title: 'Import failed', description: err.message, variant: 'destructive' })
    });
  };

  if (isLoading) return <div className="p-8 animate-pulse text-muted-foreground font-mono text-sm">Loading frameworks...</div>;
  if (error) return <div role="alert" className="p-8 space-y-3 text-destructive"><p>{error.message}</p><Button variant="outline" onClick={() => refetch()}>Retry frameworks</Button></div>;

  const frameworks = data?.frameworks || [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Compliance Catalog</h2>
          <p className="text-sm text-muted-foreground mt-1">Registry of authoritative regulatory references and their availability boundaries.</p>
        </div>
        <Button onClick={handleImport} disabled={importFw.isPending} variant="outline" size="sm" className="gap-2">
          {importFw.isPending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
          Seed Registry Material
        </Button>
      </div>

      <div className="rounded-md border border-border/50 bg-background">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Framework</TableHead>
              <TableHead>Version / Publisher</TableHead>
              <TableHead>Availability</TableHead>
              <TableHead>Source Context</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {frameworks.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="h-32 text-center text-muted-foreground">
                  No frameworks loaded. Seed the registry to begin.
                </TableCell>
              </TableRow>
            )}
            {frameworks.map((fw: any) => (
              <TableRow key={fw.id}>
                <TableCell className="font-medium font-mono text-xs">{fw.frameworkKey}</TableCell>
                <TableCell>
                  <div className="text-sm font-medium">{fw.version}</div>
                  <div className="text-xs text-muted-foreground">{fw.publisher}</div>
                </TableCell>
                <TableCell>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                    fw.availability === 'AVAILABLE' ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30' :
                    fw.availability === 'PARTIAL' ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' :
                    'bg-destructive/20 text-destructive border border-destructive/30'
                  }`}>
                    {fw.availability}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="text-sm">{fw.authoritativeLocalSource ? 'Authoritative Local Source' : 'No Local Source'}</div>
                  <div className="text-xs text-muted-foreground truncate max-w-xs" title={fw.sourceUri}>{fw.sourceUri}</div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
