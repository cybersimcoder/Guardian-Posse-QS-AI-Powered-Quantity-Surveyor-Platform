import { useState } from "react";
import { useRoute } from "wouter";
import { Upload, Image as ImageIcon, CheckCircle, Search, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export default function ProjectPhotos() {
  const [match, params] = useRoute("/projects/:id/photos");
  const [isUploading, setIsUploading] = useState(false);

  // Mock photo data to simulate a populated library
  const photos = Array.from({ length: 12 }).map((_, i) => ({
    id: i,
    url: `https://images.unsplash.com/photo-${1503387762269 + i}-e5eb1b9cd989?w=800&q=80`,
    building: "Building 1",
    wing: i % 2 === 0 ? "Wing A" : "Wing B",
    status: i < 8 ? "analyzed" : "pending",
    isPano: i % 5 === 0
  }));

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Photo Library</h1>
          <p className="text-muted-foreground mt-1">Manage and upload progress photography for analysis.</p>
        </div>
        <Button onClick={() => setIsUploading(!isUploading)} className="bg-primary text-primary-foreground font-bold tracking-wide">
          <Upload className="w-4 h-4 mr-2" />
          UPLOAD BATCH
        </Button>
      </div>

      {isUploading && (
        <div className="glass-panel border-dashed border-2 border-primary/50 rounded-2xl p-12 text-center transition-all duration-300 bg-primary/5">
          <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-4">
            <Upload className="w-8 h-8 text-primary" />
          </div>
          <h3 className="text-xl font-bold text-foreground mb-2">Drag & Drop Photos</h3>
          <p className="text-sm text-muted-foreground mb-6">Supports bulk folder upload matching Multivista structure (ZIP, JPEG, PNG)</p>
          <Button variant="outline" className="border-primary text-primary hover:bg-primary/10">Browse Files</Button>
        </div>
      )}

      <div className="flex gap-4 items-center bg-card p-2 rounded-xl border border-border">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search photos by area..." className="pl-9 bg-transparent border-none focus-visible:ring-0" />
        </div>
        <div className="h-6 w-px bg-border"></div>
        <Button variant="ghost" size="sm" className="text-muted-foreground"><Filter className="w-4 h-4 mr-2"/> Filter</Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {/* construction site concrete rebar structure */}
        {photos.map(photo => (
          <div key={photo.id} className="group relative rounded-xl overflow-hidden bg-card border border-border aspect-square cursor-pointer hover:border-primary/50 transition-colors">
            <img src={photo.url} alt="Construction progress" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-80 group-hover:opacity-100" />
            <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-4 flex flex-col justify-end">
              <p className="font-bold text-sm text-white">{photo.building}</p>
              <p className="text-xs text-muted-foreground">{photo.wing}</p>
            </div>
            <div className="absolute top-2 right-2 flex gap-2">
              {photo.isPano && <Badge className="bg-purple-500/20 text-purple-400 border-purple-500/30">360°</Badge>}
              {photo.status === 'analyzed' ? (
                <Badge className="bg-primary/20 text-primary border-primary/30"><CheckCircle className="w-3 h-3 mr-1"/> Analyzed</Badge>
              ) : (
                <Badge variant="secondary" className="bg-background/80 backdrop-blur">Pending</Badge>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
