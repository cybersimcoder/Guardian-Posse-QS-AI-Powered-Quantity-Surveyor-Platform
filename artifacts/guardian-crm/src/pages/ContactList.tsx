import { useState } from "react";
import { useListCrmContacts } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { StageBadge } from "@/components/ui/StageBadge";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ContactList() {
  const [search, setSearch] = useState("");
  const { data: contacts, isLoading } = useListCrmContacts({ search });

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contact Registry</h1>
          <p className="text-sm text-muted-foreground font-mono">CRYPTOGRAPHICALLY VERIFIED ENTITIES</p>
        </div>
        <Button className="font-mono rounded-none">
          INITIALIZE CONTACT
        </Button>
      </div>

      <div className="relative flex-shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input 
          placeholder="SEARCH REGISTRY..." 
          className="pl-10 font-mono bg-card/50 border-border/50 rounded-none focus-visible:ring-primary"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="flex-1 overflow-auto border border-border/50 bg-card/30">
        <Table>
          <TableHeader className="bg-sidebar sticky top-0 z-10">
            <TableRow className="border-border/50 hover:bg-transparent">
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Identity</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Organization</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Status</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Compliance</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase text-right">Ω Score</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center font-mono text-primary animate-pulse">
                  SCANNING REGISTRY...
                </TableCell>
              </TableRow>
            ) : contacts?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center font-mono text-muted-foreground border-dashed">
                  NO ENTITIES FOUND
                </TableCell>
              </TableRow>
            ) : (
              contacts?.map((contact) => (
                <TableRow key={contact.id} className="border-border/50 hover:bg-sidebar-accent/30 group">
                  <TableCell>
                    <Link href={`/contacts/${contact.id}`} className="block">
                      <div className="font-medium group-hover:text-primary transition-colors">
                        {contact.firstName} {contact.lastName}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">{contact.email}</div>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{contact.company || "-"}</div>
                    <div className="text-xs text-muted-foreground">{contact.title}</div>
                  </TableCell>
                  <TableCell>
                    <StageBadge stage={contact.stage} />
                  </TableCell>
                  <TableCell>
                    <CmmcBadge posture={contact.cmmcPosture} />
                  </TableCell>
                  <TableCell className="text-right">
                    <OmegaScore score={contact.omegaScore} className="justify-end" showBar={false} />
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
