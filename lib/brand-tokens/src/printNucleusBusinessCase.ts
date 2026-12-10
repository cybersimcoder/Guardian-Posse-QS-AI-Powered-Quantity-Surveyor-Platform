/** A transient, local-only print document. No storage, requests, files or lead submission. */
export function printNucleusBusinessCase(
  source: HTMLElement,
  inputs: { label: string; unit: string; value: string }[],
  onError: () => void,
): () => void {
  const frame = document.createElement("iframe");
  frame.title = "Nucleus business case print preview";
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0";
  const dispose = () => {
    frame.onload = null;
    frame.remove();
  };
  const doc = document.implementation.createHTMLDocument("Nucleus business case — procurement summary");
  doc.documentElement.lang = "en";
  const policy = doc.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = "default-src 'none'; style-src 'unsafe-inline'";
  doc.head.append(policy);
  const style = doc.createElement("style");
  style.textContent = `
    @page { size: auto; margin: 14mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #111; background: white; font: 10pt/1.4 Arial, sans-serif; }
    h1 { font-size: 18pt; margin: 0 0 8pt; } h2 { font-size: 12pt; }
    p { margin: 6pt 0; } table { width: 100%; border-collapse: collapse; margin: 10pt 0; table-layout: fixed; }
    th, td { border: 1px solid #777; padding: 5pt; text-align: left; overflow-wrap: anywhere; }
    th { width: 38%; } tr, .gp-nbc-figures > div, .gp-nbc-math li { break-inside: avoid; }
    thead { display: table-header-group; }
    dl { margin: 10pt 0; } dt { font-weight: bold; } dd { margin: 0 0 5pt; }
    small { margin-left: 4pt; } ol, ul { padding-left: 16pt; }
    li { margin: 5pt 0; } code { display: block; font: 9pt/1.4 monospace; overflow-wrap: anywhere; white-space: normal; }
    h1, h2 { break-after: avoid; } .gp-nbc-flag { font-weight: bold; }
  `;
  doc.head.append(style);

  // Clone only the estimator's result and disclosures, never the enclosing page.
  const report = source.cloneNode(true) as HTMLElement;
  report.removeAttribute("aria-labelledby");
  report.querySelector("header")?.remove();
  report.querySelector("form")?.remove();
  report.querySelector("[data-print-controls]")?.remove();
  const heading = doc.createElement("h1");
  heading.textContent = "Nucleus business case — procurement summary";
  const basis = doc.createElement("p");
  basis.textContent = "Guardian Posse · Customer-input projection, not a measured result or a quote. Basis: decimal GB (1 GB = 1,000,000,000 bytes); all costs and benefits are monthly USD.";
  const table = doc.createElement("table");
  const caption = doc.createElement("caption");
  caption.textContent = "All customer inputs (as entered)";
  table.append(caption);
  const tbody = doc.createElement("tbody");
  for (const input of inputs) {
    const row = doc.createElement("tr");
    const label = doc.createElement("th");
    label.scope = "row";
    label.textContent = input.label;
    const value = doc.createElement("td");
    value.textContent = `${input.value} ${input.unit}`;
    row.append(label, value);
    tbody.append(row);
  }
  table.append(tbody);
  report.prepend(heading, basis, table);
  const rounding = doc.createElement("p");
  rounding.textContent = "Calculations use unrounded inputs and intermediate values. Displayed USD amounts are rounded to cents; small nonzero results may display as ±$0.00. Negative results are costs, not savings.";
  report.append(rounding);
  doc.body.append(report);

  frame.onload = () => {
    frame.onload = null;
    try {
      const target = frame.contentWindow;
      if (!target) throw new Error("Print window unavailable");
      target.addEventListener("afterprint", dispose, { once: true });
      target.focus();
      target.print();
    } catch {
      dispose();
      onError();
    }
  };
  frame.srcdoc = `<!doctype html>${doc.documentElement.outerHTML}`;
  document.body.append(frame);
  return dispose;
}
