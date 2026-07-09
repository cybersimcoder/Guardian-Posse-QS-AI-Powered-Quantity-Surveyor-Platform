// Shared "print to PDF" helper for calculation panels — opens a styled print
// window (same pattern as rwp.tsx handlePrint). Any admin (e.g. jubal.collins@yahoo.com)
// with a printer or "Save as PDF" can capture a hard copy of any calculation.
export function openPrintReport(title: string, bodyHtml: string) {
  const w = window.open("", "_blank", "width=850,height=750");
  if (!w) return;
  w.document.write(`
    <html><head><title>${title}</title>
    <style>
      body{font-family:Arial,sans-serif;margin:24px;font-size:12px;color:#1a1a1a}
      h1{font-size:17px;margin:0 0 2px 0}
      h2{font-size:12px;margin:16px 0 6px 0;padding-bottom:3px;border-bottom:1px solid #999}
      .sub{font-size:10px;color:#666;margin-bottom:14px}
      table{width:100%;border-collapse:collapse;margin-bottom:10px}
      th,td{border:1px solid #ccc;padding:4px 6px;font-size:10px;text-align:left}
      th{background:#f0f0f0;font-weight:bold}
      .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:12px}
      .stat{border:1px solid #ccc;border-radius:4px;padding:6px 8px}
      .label{font-size:9px;color:#666;text-transform:uppercase;font-weight:bold}
      .value{font-size:13px;margin-top:2px;font-weight:bold}
      .pass{color:#0a7a3d}.fail{color:#b91c1c}.warn{color:#b45309}
      .footer{margin-top:20px;font-size:9px;color:#999;border-top:1px solid #ccc;padding-top:6px}
      @media print{ body{margin:12mm} }
    </style></head><body>
    <h1>${title}</h1>
    <div class="sub">Guardian Posse QS · Generated ${new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" })}</div>
    ${bodyHtml}
    <div class="footer">Guardian Posse QS · kojie.works · Confidential — for authorized project/admin use.</div>
    </body></html>
  `);
  w.document.close();
  w.focus();
  w.print();
}
