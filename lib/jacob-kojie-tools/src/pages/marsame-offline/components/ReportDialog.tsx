import { useEffect, useState } from "react";
import { X, Printer, ShieldCheck } from "lucide-react";
import { MarsameSurvey, MarsameItem, MarsameMeasurement, MarsameNcr, ReleaseDecisionResult, buildCanonicalReportData, digestReportData } from "../logic";

interface Props {
  survey: MarsameSurvey;
  item: MarsameItem;
  measurements: MarsameMeasurement[];
  ncrs: MarsameNcr[];
  evalResult: ReleaseDecisionResult;
  onClose: () => void;
}

export function ReportDialog({ survey, item, measurements, ncrs, evalResult, onClose }: Props) {
  const [digest, setDigest] = useState<string>("calculating...");

  useEffect(() => {
    digestReportData(buildCanonicalReportData(survey, item, measurements, ncrs, evalResult))
      .then(d => setDigest(d))
      .catch(e => setDigest("ERROR: Web Crypto unavailable"));
  }, [survey, item, measurements, ncrs, evalResult]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4 sm:p-6 print:p-0 print:bg-white print:block overflow-y-auto">
      <div className="bg-card w-full max-w-4xl mx-auto rounded-xl border border-border shadow-2xl overflow-hidden print:border-none print:shadow-none print:rounded-none relative my-auto">
        
        {/* Print Action Bar (Hidden when printing) */}
        <div className="sticky top-0 bg-background/90 backdrop-blur border-b border-border p-4 flex items-center justify-between print:hidden z-10">
          <div className="flex items-center gap-2 text-primary font-bold">
             <ShieldCheck className="w-5 h-5" /> MARSAME Calculation Record
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => window.print()} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-bold shadow-md hover:opacity-90 flex items-center gap-2">
              <Printer className="w-4 h-4" /> Print PDF
            </button>
            <button onClick={onClose} className="p-2 text-muted-foreground hover:bg-muted rounded-full transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Report Content */}
        <div className="p-8 sm:p-12 print:p-0 bg-white text-black font-sans print:w-full space-y-8">
          
          <div className="border-b-2 border-black pb-6 mb-8 flex justify-between items-end">
            <div>
               <div className="text-xs font-bold tracking-widest text-slate-500 uppercase mb-2">MARSAME Equipment / Material Survey Calculation Record</div>
              <h1 className="text-3xl font-display font-bold text-black m-0">{item.itemName}</h1>
              <div className="text-sm font-semibold text-slate-600 mt-1">{survey.surveyName}</div>
            </div>
            <div className="text-right">
               <div className="text-xs font-bold text-slate-500 uppercase">Configured-Criteria Result</div>
              <div className={`text-xl font-mono font-bold mt-1 uppercase ${evalResult.passed ? 'text-emerald-700' : 'text-red-700'}`}>
                {evalResult.releaseStatus}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 text-sm">
            <div className="space-y-4">
              <div><span className="font-bold text-slate-500 uppercase text-xs">Framework:</span> <br/> <span className="font-semibold">{survey.regulatoryFramework}</span></div>
              <div><span className="font-bold text-slate-500 uppercase text-xs">Categorization:</span> <br/> <span className="font-semibold">{item.categorization.replace(/_/g, " ")}</span></div>
              <div><span className="font-bold text-slate-500 uppercase text-xs">Contaminant:</span> <br/> <span className="font-semibold">{item.contaminationType.replace(/_/g, " ")}</span></div>
            </div>
            <div className="space-y-4">
              <div><span className="font-bold text-slate-500 uppercase text-xs">Date:</span> <br/> <span className="font-semibold">{new Date().toLocaleDateString()}</span></div>
              <div><span className="font-bold text-slate-500 uppercase text-xs">Tag / Serial:</span> <br/> <span className="font-semibold font-mono">{item.tagId || "N/A"}</span></div>
              <div><span className="font-bold text-slate-500 uppercase text-xs">Material:</span> <br/> <span className="font-semibold">{item.material || "N/A"}</span></div>
            </div>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded">
            <h3 className="text-xs font-bold text-slate-500 uppercase mb-2">Calculation Basis</h3>
            <p className="font-medium text-black leading-relaxed">{evalResult.decisionBasis}</p>
            <p className="text-sm text-slate-600 mt-2 italic">Ref: {evalResult.regulatoryReference}</p>
            <p className="text-sm font-semibold text-slate-800 mt-3">
              The limits and minimum counts are user-controlled project criteria. This record is decision support and is not regulatory approval, certification, or authorization to release material.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="border border-slate-200 p-3">
              <strong>Fixed:</strong> average {evalResult.fixedContamination.average} / {evalResult.fixedContamination.limitAvg}; maximum {evalResult.fixedContamination.maximum} / {evalResult.fixedContamination.limitMax}
            </div>
            <div className="border border-slate-200 p-3">
              <strong>Removable:</strong> average {evalResult.removableContamination.average} / {evalResult.removableContamination.limitAvg}; maximum {evalResult.removableContamination.maximum} / {evalResult.removableContamination.limitMax}
              {evalResult.removableContamination.note && <div className="mt-1 italic">{evalResult.removableContamination.note}</div>}
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-bold border-b border-slate-200 pb-2">Measurement Log</h3>
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-bold">Type</th>
                  <th className="px-3 py-2 font-bold text-right">Gross</th>
                  <th className="px-3 py-2 font-bold text-right">Bkg</th>
                     <th className="px-3 py-2 font-bold text-right">Net</th>
                  <th className="px-3 py-2 font-bold">Location</th>
                </tr>
              </thead>
              <tbody>
                {measurements.map(m => (
                  <tr key={m.id} className="border-b border-slate-100">
                    <td className="px-3 py-2 capitalize">{m.scanOrSmear}</td>
                    <td className="px-3 py-2 text-right font-mono">{m.value}</td>
                    <td className="px-3 py-2 text-right font-mono">{m.backgroundValue ?? "—"}</td>
                    <td className="px-3 py-2 text-right font-mono font-bold">{m.netValue}</td>
                    <td className="px-3 py-2">{m.locationRef || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {ncrs.length > 0 && (
            <div className="space-y-4 pt-4">
              <h3 className="text-lg font-bold text-red-700 border-b border-red-200 pb-2">Non-Conformance Reports (NCR)</h3>
              <ul className="list-disc pl-5 text-sm space-y-2">
                {ncrs.map(n => (
                  <li key={n.id} className="text-slate-800">
                    <strong className="text-black">{n.reason}</strong> — Status: <span className="uppercase font-mono text-red-700">{n.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="pt-8 mt-12 border-t-2 border-black grid grid-cols-2 gap-8 page-break-inside-avoid">
            <div>
              <div className="border-b border-slate-400 h-10 mb-1"></div>
              <div className="text-xs text-slate-500 uppercase tracking-widest font-bold">Surveyor Signature</div>
            </div>
            <div>
              <div className="border-b border-slate-400 h-10 mb-1"></div>
              <div className="text-xs text-slate-500 uppercase tracking-widest font-bold">Reviewer Signature</div>
            </div>
          </div>

          <div className="pt-8 text-center text-xs text-slate-400 font-mono break-all">
            MARSAME Offline Engine — Complete Canonical Record Checksum (SHA-256; not a signature)<br/>
            {digest}
          </div>
        </div>

      </div>
    </div>
  );
}
