import { useState } from "react";
import { useListCrmDeals } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { StageBadge } from "@/components/ui/StageBadge";
import { formatCurrency } from "@/lib/utils";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DealList() {
  const [search, setSearch] = useState("");
  // Note: search param might not be supported by hook, filtering client-side if needed, but assuming API handles it or ignoring for demo
  const { data: deals, isLoading } = useListCrmDeals();

  const filteredDeals = deals?.filter(d => 
    d.title.toLowerCase().includes(search.toLowerCase()) || 
    (d.contactName && d.contactName.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Active Operations</h1>
          <p className="text-sm text-muted-foreground font-mono">PIPELINE INTEGRITY VERIFIED</p>
        </div>
        <Button className="font-mono rounded-none w-full sm:w-auto h-11 sm:h-9">
          COMMENCE OPERATION
        </Button>
      </div>

      <div className="relative flex-shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input 
          placeholder="SEARCH OPERATIONS..." 
          className="pl-10 font-mono bg-card/50 border-border/50 rounded-none focus-visible:ring-primary h-11 sm:h-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="flex-1 overflow-auto border border-border/50 bg-card/30">
        <Table>
          <TableHeader className="bg-sidebar sticky top-0 z-10">
            <TableRow className="border-border/50 hover:bg-transparent">
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Designation</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Principal</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Value</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Status</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Requirement</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase text-right">Ω Score</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-primary animate-pulse">
                  ACCESSING SECURE LEDGER...
                </TableCell>
              </TableRow>
            ) : filteredDeals?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-muted-foreground border-dashed">
                  NO OPERATIONS DETECTED
                </TableCell>
              </TableRow>
            ) : (
              filteredDeals?.map((deal) => (
                <TableRow key={deal.id} className="border-border/50 hover:bg-sidebar-accent/30 group">
                  <TableCell>
                    <Link href={`/deals/${deal.id}`} className="block font-medium group-hover:text-primary transition-colors">
                      {deal.title}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/contacts/${deal.contactId}`} className="text-sm hover:underline">
                      {deal.contactName || "Unknown"}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <div className="font-mono text-sm">{formatCurrency(deal.value)}</div>
                    <div className="text-xs text-muted-foreground font-mono">PROB: {deal.probability}%</div>
                  </TableCell>
                  <TableCell>
                    <StageBadge stage={deal.stage} />
                  </TableCell>
                  <TableCell>
                    <CmmcBadge posture={deal.cmmcRequired} />
                  </TableCell>
                  <TableCell className="text-right">
                    <OmegaScore score={deal.omegaScore} className="justify-end" showBar={false} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
