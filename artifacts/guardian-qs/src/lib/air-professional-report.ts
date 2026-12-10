import type { AirConfig, AirSummary } from "./air-monitoring";
import type { AirDailyAdjustment, AirMonitorGroups } from "./air-daily-adjustments";

export async function buildAirReport(o: {
  config: AirConfig; daily: AirSummary[]; calculatedDaily: AirSummary[]; adjustments: AirDailyAdjustment[];
  sourceName: string; sourceSha256: string; provenance: string; scope: string; groups: AirMonitorGroups;
  clockBasis: string; charts: { location: string; png: Blob }[];
}) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const width = 180;
  let y = 20;
  const page = () => { pdf.addPage(); y = 20; };
  const line = (value: string, size = 10) => {
    pdf.setFontSize(size);
    const wrapped = pdf.splitTextToSize(value, width) as string[];
    for (const text of wrapped) {
      if (y > 275) page();
      pdf.text(text, 15, y); y += size * 0.45 + 1.5;
    }
  };
  const number = (n: number | null) => n === null ? "Missing" : n.toExponential(4);
  pdf.setTextColor(20, 45, 65);
  line("GUARDIAN POSSE | ESH&Q", 13);
  line("Nuclear air monitoring", 24);
  line(o.config.projectName, 16);
  line("DAILY MONITORING REPORT - DRAFT / UNAPPROVED", 11);
  y += 4;
  line(`Reporting period: ${o.config.startDate} to ${o.config.endDate}`);
  line(`Reporting scope: ${o.scope}`);
  line(`Clock basis: ${o.clockBasis}`);
  line(`Daily calculation: ${o.config.method === "sample" ? "Equal-per-present-channel-sample mean" : "Duration-weighted mean"}; units: reported DAC-h.`);
  line("Period means use equal days with present channel values. Missing values are not zero; negative values are retained.");
  line(`Group of 6: ${o.groups.six.join(", ")}`);
  line(`Group of 7: ${o.groups.seven.join(", ")}`);
  line("Group memberships are operator-configured aliases, not independently verified instrument or location assignments.");
  line(`Source: ${o.sourceName} (${o.provenance})`);
  line(`Original SHA-256: ${o.sourceSha256}`, 9);
  line(`Generated: ${new Date().toISOString()} (browser clock)`);
  line(`${o.adjustments.length} operator-entered daily correction(s). Original readings and calculated values are retained separately.`);
  y += 4;
  line("Review limitations", 13);
  line("Calculation-method equivalence to the original reporting procedure, instrument clock/DST convention, calibration, site limits and independent review remain unconfirmed. This report is not a compliance determination, site release, certified measurement or approval.");
  for (const chart of o.charts) {
    page(); line(`Daily trend - ${chart.location}`, 16);
    line("Alpha and beta daily reporting values (DAC-h). Gaps remain missing; corrected values are identified in the daily register.");
    pdf.addImage(new Uint8Array(await chart.png.arrayBuffer()), "PNG", 15, 45, 180, 142.5);
    y = 196;
    line("The following register retains the calculated originals beside the reporting values and records correction reasons.");
  }
  page(); line("Daily value register", 16);
  line("Date | location | alpha original -> reporting | beta original -> reporting", 9);
  for (const row of o.daily) {
    const base = o.calculatedDaily.find(d => d.date === row.date && d.location === row.location)!;
    line(`${row.date} | ${row.location} | ${number(base.alpha)} -> ${number(row.alpha)} | ${number(base.beta)} -> ${number(row.beta)}`, 9);
    line(`Included samples: ${row.samples}. ${row.flags.join("; ") || "No calculation flags."}`, 8);
  }
  page(); line("Daily correction register", 16);
  line("Operator-entered correction times are browser-clock observations, not trusted timestamps or electronic signatures.", 9);
  if (!o.adjustments.length) line("No daily corrections were entered.");
  for (const edit of o.adjustments) {
    line(`${edit.date} | ${edit.location} | ${edit.channel}: ${number(edit.previousValue)} -> ${number(edit.value)}`, 10);
    line(`Reason: ${edit.reason}`, 9); line(`Recorded: ${edit.recordedAt}`, 8);
  }
  const total = pdf.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    pdf.setPage(p); pdf.setFontSize(8); pdf.setTextColor(90);
    pdf.text(`Guardian Posse | ESH&Q | DRAFT - UNAPPROVED | ${p} / ${total}`, 15, 290);
  }
  return pdf.output("blob");
}
