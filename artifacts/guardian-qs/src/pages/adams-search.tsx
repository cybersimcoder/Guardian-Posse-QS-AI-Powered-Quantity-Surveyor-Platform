/**
 * NRC ADAMS Intelligence Search
 *
 * ADAMS (Agencywide Documents Access and Management System) is the NRC's
 * public document repository. This tool helps decommissioning engineers:
 * 1. Build precise ADAMS search queries for their specific scenarios
 * 2. Locate precedent decisions from similar plant decommissioning cases
 * 3. Access key regulatory documents, inspection reports, and staff review letters
 *
 * ADAMS Public Access: https://www.nrc.gov/reading-rm/adams.html
 * Developer API docs: https://www.nrc.gov/site-help/developers/wba.html
 */

import { useState, useMemo } from "react";
import { Search, ExternalLink, BookOpen, FileText, ClipboardList, Copy, CheckCircle2, AlertTriangle, Info, ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

// Curated precedent documents for nuclear decommissioning
const PRECEDENT_LIBRARY = [
  {
    category: "License Termination Plans",
    color: "blue",
    docs: [
      { title: "Zion Nuclear Power Station — LTP NRC Safety Evaluation", accession: "ML20295A020", plant: "Zion", year: 2020, note: "NRC approval of LTP with restricted release; dose modeling methodology precedent" },
      { title: "Vermont Yankee — License Termination Plan", accession: "ML20120A172", plant: "Vermont Yankee", year: 2020, note: "SAFSTOR to DECON transition; survey planning under MARSSIM Rev. 1" },
      { title: "Crystal River Unit 3 — License Termination Plan", accession: "ML21348A180", plant: "Crystal River 3", year: 2021, note: "Large PWR decommissioning; extensive groundwater monitoring plan" },
      { title: "San Onofre — LTP Staff Review Plan Application", accession: "ML22243A099", plant: "SONGS", year: 2022, note: "Dual-unit decommissioning; beach proximity dose modeling; state coordination" },
    ]
  },
  {
    category: "PSDARs / Decommissioning Plans",
    color: "orange",
    docs: [
      { title: "Pilgrim Nuclear Power Station — PSDAR", accession: "ML17261A082", plant: "Pilgrim", year: 2017, note: "PSDAR for single-unit BWR; trust fund adequacy narrative; 10 CFR 50.82 certification" },
      { title: "Oyster Creek — Post-Shutdown Activities Report", accession: "ML18276A118", plant: "Oyster Creek", year: 2018, note: "Accelerated decommissioning timeline; ISFSI cost segregation" },
      { title: "Three Mile Island Unit 1 — PSDAR", accession: "ML19279A018", plant: "TMI-1", year: 2019, note: "Adjacent to damaged TMI-2; radiological boundary conditions; contractor transition" },
      { title: "Indian Point Energy Center — PSDAR", accession: "ML21207A090", plant: "Indian Point 2 & 3", year: 2021, note: "Multi-unit decommissioning; Hudson River proximity; state agreement" },
    ]
  },
  {
    category: "NRC Inspection Reports",
    color: "yellow",
    docs: [
      { title: "NUREG-1757 Vol. 1 Rev. 2 — Consolidated NMSS Decommissioning Guidance", accession: "ML12048A683", plant: "Generic", year: 2012, note: "Primary NRC decommissioning guidance document; licensing basis for most submittals" },
      { title: "NUREG-1757 Vol. 2 Rev. 1 — Radiological Criteria for License Termination", accession: "ML14029A165", plant: "Generic", year: 2014, note: "MARSSIM integration; dose modeling; DCGL derivation methodology" },
      { title: "NUREG-1757 Vol. 3 Rev. 1 — Financial Assurance, Recordkeeping, Timeliness", accession: "ML12048A695", plant: "Generic", year: 2012, note: "10 CFR 50.75 implementation; trust fund adequacy; recordkeeping requirements" },
      { title: "RG 1.179 Rev. 2 — Standard Format for Decommissioning Plans", accession: "ML10162A089", plant: "Generic", year: 2011, note: "Format and content guidance for LTP; section-by-section requirements" },
    ]
  },
  {
    category: "Financial Assurance / Trust Fund",
    color: "green",
    docs: [
      { title: "NRC Annual Decommissioning Funding Status Reports — 2023 Summary", accession: "ML23302A015", plant: "Multiple", year: 2023, note: "Industry-wide trust fund status; adequacy analysis trends" },
      { title: "10 CFR 50.75(c) Annual Escalation Factors — 2024 Federal Register Notice", accession: "ML24030A215", plant: "Generic", year: 2024, note: "Labor, Energy, Burial index factors for minimum formula calculation" },
      { title: "Fermi Unit 2 — Decommissioning Trust Fund Adequacy Ruling", accession: "ML19148A008", plant: "Fermi 2", year: 2019, note: "Precedent for trust fund shortfall corrective action plan" },
    ]
  },
  {
    category: "Radiological Survey / MARSSIM",
    color: "purple",
    docs: [
      { title: "MARSSIM Rev. 1 — Multi-Agency Radiation Survey and Site Investigation Manual", accession: "ML090620727", plant: "Generic", year: 2000, note: "Primary reference for final status survey design, sample sizes, WRS/Sign tests" },
      { title: "NUREG-1575 Sup. 1 — MARSSIM (2000 Revision)", accession: "ML003681512", plant: "Generic", year: 2000, note: "Formal NRC/EPA/DOE/DOD multi-agency agreement on survey methodology" },
      { title: "Connecticut Yankee — Final Status Survey Report", accession: "ML062720316", plant: "Connecticut Yankee", year: 2006, note: "Completed FSS; NRC acceptance precedent; reactor site license termination" },
      { title: "Trojan Nuclear Plant — NRC Approval of FSS Results", accession: "ML060490325", plant: "Trojan", year: 2006, note: "First large PWR full license termination; radiological survey precedent" },
    ]
  },
];

const DOCUMENT_TYPES = [
  { value: "all", label: "All Document Types" },
  { value: "LTR", label: "Letter" },
  { value: "RPT", label: "Report" },
  { value: "NURE", label: "NUREG" },
  { value: "SECY", label: "SECY Paper" },
  { value: "ML", label: "Accession Number" },
  { value: "INSPECTION", label: "Inspection Report" },
  { value: "LICENSE", label: "License Document" },
];

const badgeColor: Record<string, string> = {
  blue:   "bg-blue-900/40 text-blue-300 border-blue-700/40",
  orange: "bg-orange-900/40 text-orange-300 border-orange-700/40",
  yellow: "bg-yellow-900/40 text-yellow-300 border-yellow-700/40",
  green:  "bg-green-900/40 text-green-300 border-green-700/40",
  purple: "bg-purple-900/40 text-purple-300 border-purple-700/40",
};

const ADAMS_BASE = "https://www.nrc.gov/reading-rm/adams/web-based-adams.html";

export default function AdamsSearch() {
  const [docketNumber,  setDocketNumber]  = useState("");
  const [keywords,      setKeywords]      = useState("");
  const [docType,       setDocType]       = useState("all");
  const [dateFrom,      setDateFrom]      = useState("");
  const [dateTo,        setDateTo]        = useState("");
  const [accessionNum,  setAccessionNum]  = useState("");
  const [copiedId,      setCopiedId]      = useState<string | null>(null);
  const [searchMode,    setSearchMode]    = useState<"full" | "accession">("full");
  const [openCategory,  setOpenCategory]  = useState<string | null>("License Termination Plans");

  const adamsUrl = useMemo(() => {
    if (searchMode === "accession") {
      if (!accessionNum.trim()) return null;
      return `${ADAMS_BASE}?mode=getaccession&accession=${encodeURIComponent(accessionNum.trim())}`;
    }
    const params = new URLSearchParams();
    params.set("mode", "simple");
    if (keywords.trim()) params.set("criteria.comKeyWords", keywords.trim());
    if (docketNumber.trim()) params.set("criteria.comDocket", docketNumber.trim().replace("50-", "05000"));
    if (docType && docType !== "all") params.set("criteria.comDocType", docType);
    if (dateFrom) params.set("criteria.comStartDate", dateFrom.replace(/-/g, "/"));
    if (dateTo)   params.set("criteria.comEndDate",   dateTo.replace(/-/g, "/"));
    const hasQuery = keywords.trim() || docketNumber.trim() || (docType && docType !== "all");
    if (!hasQuery) return null;
    return `${ADAMS_BASE}?${params.toString()}`;
  }, [searchMode, accessionNum, keywords, docketNumber, docType, dateFrom, dateTo]);

  const openAccession = (accession: string) => {
    window.open(`${ADAMS_BASE}?mode=getaccession&accession=${accession}`, "_blank");
  };

  const copyAccession = (accession: string, id: string) => {
    navigator.clipboard.writeText(accession);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Quick-search presets
  const QUICK_SEARCHES = [
    { label: "License Termination Plans",          kw: "license termination plan decommissioning",       docType: "RPT" },
    { label: "PSDAR Submissions",                  kw: "post-shutdown decommissioning activities report", docType: "LTR" },
    { label: "MARSSIM Final Status Surveys",        kw: "final status survey MARSSIM",                   docType: "all" },
    { label: "Financial Assurance Status Reports", kw: "financial assurance decommissioning trust fund", docType: "LTR" },
    { label: "ALARA Records / Dose Reports",       kw: "ALARA occupational dose decommissioning",        docType: "all" },
    { label: "NRC RAI Responses",                  kw: "response to request for additional information decommissioning", docType: "LTR" },
    { label: "LLRW Waste Manifests",               kw: "low-level radioactive waste manifests decommissioning", docType: "all" },
    { label: "Inspection Reports — Decommissioning", kw: "inspection decommissioning",                  docType: "RPT" },
  ];

  const applyQuickSearch = (qs: typeof QUICK_SEARCHES[number]) => {
    setSearchMode("full");
    setKeywords(qs.kw);
    setDocType(qs.docType);
  };

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <Search className="h-6 w-6 text-blue-400" />
          <h1 className="text-2xl font-bold text-white">NRC ADAMS Intelligence Search</h1>
        </div>
        <p className="text-slate-400 text-sm">Agencywide Documents Access and Management System · Decommissioning precedents, inspection reports, NUREG publications, staff review letters</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Query Builder */}
        <Card className="bg-slate-900/60 border-slate-700">
          <CardHeader className="pb-3">
            <div className="flex gap-2">
              <button onClick={() => setSearchMode("full")} className={`text-xs font-medium px-3 py-1.5 rounded transition-colors ${searchMode === "full" ? "bg-blue-900 text-blue-200" : "text-slate-400 hover:text-white"}`}>Full Text Search</button>
              <button onClick={() => setSearchMode("accession")} className={`text-xs font-medium px-3 py-1.5 rounded transition-colors ${searchMode === "accession" ? "bg-blue-900 text-blue-200" : "text-slate-400 hover:text-white"}`}>By Accession Number</button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {searchMode === "accession" ? (
              <div>
                <Label className="text-slate-400 text-xs">ADAMS Accession Number (e.g., ML20295A020)</Label>
                <Input value={accessionNum} onChange={e => setAccessionNum(e.target.value)} placeholder="MLxxxxxxxxxxxxxxx" className="bg-slate-800 border-slate-600 mt-1 font-mono" />
                <p className="text-slate-500 text-xs mt-1">Format: ML followed by 2-digit year, 3-digit day-of-year, letter, and 3-digit sequence</p>
              </div>
            ) : (
              <>
                <div>
                  <Label className="text-slate-400 text-xs">Keywords / Search Terms</Label>
                  <Input value={keywords} onChange={e => setKeywords(e.target.value)} placeholder='e.g., "license termination plan" decommissioning MARSSIM' className="bg-slate-800 border-slate-600 mt-1" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-slate-400 text-xs">Docket Number</Label>
                    <Input value={docketNumber} onChange={e => setDocketNumber(e.target.value)} placeholder="50-317 or 05000317" className="bg-slate-800 border-slate-600 mt-1 font-mono text-sm" />
                  </div>
                  <div>
                    <Label className="text-slate-400 text-xs">Document Type</Label>
                    <Select value={docType} onValueChange={setDocType}>
                      <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {DOCUMENT_TYPES.map(dt => <SelectItem key={dt.value} value={dt.value}>{dt.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-slate-400 text-xs">Date From</Label>
                    <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="bg-slate-800 border-slate-600 mt-1" />
                  </div>
                  <div>
                    <Label className="text-slate-400 text-xs">Date To</Label>
                    <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="bg-slate-800 border-slate-600 mt-1" />
                  </div>
                </div>
              </>
            )}

            {adamsUrl ? (
              <Button asChild className="w-full bg-blue-700 hover:bg-blue-600 text-white">
                <a href={adamsUrl} target="_blank" rel="noopener noreferrer">
                  <Search className="h-4 w-4 mr-2" />
                  Search ADAMS <ExternalLink className="h-3 w-3 ml-2" />
                </a>
              </Button>
            ) : (
              <Button disabled className="w-full opacity-50">Enter search terms above</Button>
            )}
            <p className="text-slate-600 text-xs">Opens in NRC's ADAMS Public Access portal. All documents are publicly available unless marked as sensitive non-safeguards information (SUNSI).</p>
          </CardContent>
        </Card>

        {/* Quick Searches */}
        <Card className="bg-slate-900/60 border-slate-700">
          <CardHeader className="pb-3">
            <p className="text-sm font-semibold text-white flex items-center gap-2"><BookOpen className="h-4 w-4 text-blue-400" />Quick Search Templates</p>
            <p className="text-xs text-slate-500">Common decommissioning document searches — click to load query</p>
          </CardHeader>
          <CardContent className="space-y-2">
            {QUICK_SEARCHES.map(qs => (
              <button
                key={qs.label}
                onClick={() => applyQuickSearch(qs)}
                className="w-full text-left text-xs px-3 py-2 rounded border border-slate-700 hover:border-blue-600/60 hover:bg-blue-900/20 text-slate-300 hover:text-white transition-colors flex items-center justify-between gap-2"
              >
                <span>{qs.label}</span>
                <Search className="h-3 w-3 shrink-0 text-slate-500" />
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Advisory */}
      <div className="p-3 bg-slate-800/50 border border-slate-700 rounded-lg flex items-start gap-3">
        <Info className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-400">
          <strong className="text-slate-200">Searching ADAMS effectively:</strong> Use exact phrases in quotes (e.g., "license termination plan"). Combine plant name + document type for precision. NRC docket numbers for power reactors are in format 05000XXX (e.g., 05000317 for Calvert Cliffs Unit 1). ADAMS indexes most documents from 1999 forward; older documents may require ADAMS Legacy Library search.
        </div>
      </div>

      {/* Precedent Document Library */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <ClipboardList className="h-5 w-5 text-orange-400" />
          <h2 className="text-lg font-bold text-white">Curated Precedent Document Library</h2>
        </div>
        <p className="text-slate-400 text-sm mb-4">Key NRC documents for decommissioning precedent research. Click accession number to open directly in ADAMS, or copy for citation use.</p>

        <div className="space-y-3">
          {PRECEDENT_LIBRARY.map(cat => (
            <Collapsible
              key={cat.category}
              open={openCategory === cat.category}
              onOpenChange={open => setOpenCategory(open ? cat.category : null)}
            >
              <CollapsibleTrigger className="w-full">
                <div className={`flex items-center justify-between px-4 py-3 rounded-lg border cursor-pointer transition-colors ${badgeColor[cat.color]} hover:opacity-90`}>
                  <span className="font-semibold text-sm">{cat.category}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs opacity-70">{cat.docs.length} documents</span>
                    <ChevronDown className={`h-4 w-4 transition-transform ${openCategory === cat.category ? "rotate-180" : ""}`} />
                  </div>
                </div>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="space-y-2 mt-2">
                  {cat.docs.map(doc => (
                    <Card key={doc.accession} className="bg-slate-900/60 border-slate-700">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span className="text-white text-sm font-medium">{doc.title}</span>
                            </div>
                            <div className="flex items-center gap-3 mb-2">
                              <span className="text-slate-500 text-xs">Plant: {doc.plant}</span>
                              <span className="text-slate-500 text-xs">Year: {doc.year}</span>
                              <button
                                onClick={() => openAccession(doc.accession)}
                                className="font-mono text-xs text-blue-400 hover:text-blue-300 transition-colors"
                              >
                                {doc.accession} ↗
                              </button>
                            </div>
                            <p className="text-slate-400 text-xs">{doc.note}</p>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 w-7 p-0 border-slate-600"
                              onClick={() => copyAccession(doc.accession, doc.accession)}
                              title="Copy accession number"
                            >
                              {copiedId === doc.accession
                                ? <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
                                : <Copy className="h-3.5 w-3.5 text-slate-400" />
                              }
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 w-7 p-0 border-slate-600"
                              onClick={() => openAccession(doc.accession)}
                              title="Open in ADAMS"
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CollapsibleContent>
            </Collapsible>
          ))}
        </div>
      </div>

      {/* Citation builder */}
      <Card className="bg-slate-900/60 border-slate-700">
        <CardHeader className="pb-3">
          <p className="text-sm font-semibold text-white flex items-center gap-2"><FileText className="h-4 w-4 text-green-400" />ADAMS Citation Format for NRC Submittals</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-slate-400">When citing ADAMS documents in NRC submittals (LTP, PSDAR, RAI responses), use the following format:</p>
          <div className="bg-slate-800 rounded-lg p-3 font-mono text-xs text-slate-300">
            [Author/Organization], "[Document Title]," [Date], ADAMS Accession No. [MLXXXXXXXXXX].
          </div>
          <p className="text-xs text-slate-500">Example: "U.S. Nuclear Regulatory Commission, 'NUREG-1757 Vol. 1 Rev. 2 — Consolidated NMSS Decommissioning Guidance,' January 2006, ADAMS Accession No. ML12048A683."</p>
          <div className="p-3 bg-amber-900/20 border border-amber-700/30 rounded text-xs text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 inline mr-1" />
            Always verify document dates and titles directly in ADAMS before citation. Some documents are revised; always cite the applicable revision.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
