import { useId, useMemo, useState } from "react";
import { BUSINESS_CASE_FIELDS, computeBusinessCase, formatSignedUsd, type BusinessCaseField, type BusinessCaseResult } from "./nucleusBusinessCase";

const FIELDS: { key: BusinessCaseField; label: string; unit: string; hint: string; group: "volume" | "measured" | "rate" | "cost" }[] = [
  { key: "storedGbMonth", label: "Stored volume", unit: "GB-month", hint: "Average decimal GB held per month (1 GB = 10⁹ bytes).", group: "volume" },
  { key: "transferredGbMonth", label: "Transferred volume", unit: "GB / month", hint: "Billable decimal GB moved per month.", group: "volume" },
  { key: "reductionPercent", label: "Measured net reduction", unit: "%", hint: "From your own baseline, including delivery overhead. Negative = expansion. Max 100.", group: "measured" },
  { key: "storageRateUsdPerGbMonth", label: "Storage rate", unit: "USD / GB-month", hint: "Your actual marginal rate. Zero is valid.", group: "rate" },
  { key: "transferRateUsdPerGb", label: "Transfer rate", unit: "USD / GB", hint: "Your actual marginal rate. Zero is valid.", group: "rate" },
  { key: "operationsUsdPerMonth", label: "Incremental operations", unit: "USD / month", hint: "Added compute, staff and monitoring.", group: "cost" },
  { key: "licenseUsdPerMonth", label: "Incremental license", unit: "USD / month", hint: "Proposed license cost, if any.", group: "cost" },
];

const n = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 6 });
const usd = (x: number) => x.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function NucleusBusinessCase() {
  const id = useId();
  const empty = Object.fromEntries(BUSINESS_CASE_FIELDS.map(f => [f, ""])) as Record<BusinessCaseField, string>;
  const [values, setValues] = useState(empty);
  const [touched, setTouched] = useState(false);
  const outcome = useMemo(() => computeBusinessCase(values), [values]);
  const errors = !outcome.ok ? outcome.errors : {};
  const anyEntered = Object.values(values).some(v => v.trim() !== "");

  return <section className="gp-nbc" aria-labelledby={`${id}-h`} data-testid="section-business-case">
    <header className="gp-nbc-head">
      <p className="gp-dc-kicker"><span className="gp-dc-seal gp-dc-seal--proposed">Projection</span> Customer-input estimator · browser only</p>
      <h2 id={`${id}-h`}>Your numbers, your arithmetic.</h2>
      <p>Nothing is prefilled and nothing leaves this page. Enter figures from your own bills and your own measured baseline. All amounts are monthly USD; volumes are decimal GB.</p>
    </header>
    <form className="gp-nbc-form" noValidate onSubmit={e => { e.preventDefault(); setTouched(true); }}>
      {FIELDS.map(f => {
        const err = (touched || values[f.key].trim() !== "") ? errors[f.key] : undefined;
        return <label key={f.key} className={`gp-nbc-field gp-nbc-field--${f.group}`} data-invalid={err ? "true" : undefined}>
          <span className="gp-nbc-label">{f.label} <em>{f.unit}</em></span>
          <input inputMode="decimal" autoComplete="off" required value={values[f.key]} data-testid={`input-${f.key}`}
            aria-invalid={err ? true : undefined} aria-describedby={`${id}-${f.key}-d`}
            onChange={e => setValues(s => ({ ...s, [f.key]: e.target.value }))} />
          <span id={`${id}-${f.key}-d`} className="gp-nbc-hint">{err ? <strong data-testid={`error-${f.key}`}>{err} </strong> : null}{f.hint}</span>
        </label>;
      })}
      <div className="gp-nbc-submit">
        <button type="submit" data-testid="button-calculate">Show the arithmetic</button>
        <button type="button" className="gp-nbc-reset" data-testid="button-reset" onClick={() => { setValues(empty); setTouched(false); }}>Clear</button>
      </div>
    </form>

    <div className="gp-nbc-out" aria-live="polite" data-testid="status-business-case">
      {outcome.ok ? <Result r={outcome.value} /> :
        (touched || anyEntered) && (errors.volumes || errors.result)
          ? <p className="gp-nbc-err" role="alert" data-testid="error-business-case">{errors.volumes ?? errors.result}</p>
          : <p className="gp-nbc-wait" data-testid="text-business-case-empty">Complete all seven inputs to see gross avoided cost and net projected benefit. Zero rates and costs are valid; at least one volume must be above zero.</p>}
    </div>

    <ul className="gp-nbc-caveats">
      <li><strong>Not a measured result or a quote.</strong> This projects your inputs. Guardian Posse has not measured your workload.</li>
      <li>Fewer bytes do not reduce a fixed-price, committed or tiered bill until the commitment, tier or contract changes.</li>
      <li>Excluded: one-time integration, migration, re-hydration, egress for migration, hardware, taxes and contract penalties.</li>
      <li>Assumes the measured reduction holds for the full volume and period; it may or may not require updates / revision as operational data arrives.</li>
      <li>Use one representative workload/profile and one net reduction for both volumes. Evaluate different storage and transfer profiles separately. Inputs are not saved and clear when this page reloads.</li>
    </ul>
  </section>;
}

function Result({ r }: { r: BusinessCaseResult }) {
  const label = r.outcome === "savings" ? "Projected net benefit" : r.outcome === "zero" ? "Projected break-even" : "Projected net cost";
  return <div className={`gp-nbc-result gp-nbc-result--${r.outcome}`}>
    <dl className="gp-nbc-figures">
      <div><dt>Variable baseline</dt><dd data-testid="text-baseline">{usd(r.baselineVariableUsdPerMonth)}<small>/month</small></dd></div>
      <div><dt>{r.grossAvoidedUsdPerMonth < 0 ? "Gross added cost (expansion)" : "Gross avoided cost"}</dt><dd data-testid="text-gross">{formatSignedUsd(r.grossAvoidedUsdPerMonth)}<small>/month</small></dd></div>
      <div className="gp-nbc-net"><dt>{label}</dt><dd data-testid="text-net">{formatSignedUsd(r.netProjectedUsdPerMonth)}<small>/month</small></dd></div>
    </dl>
    {r.outcome !== "savings" && <p className="gp-nbc-flag" data-testid="text-outcome-flag">{r.outcome === "zero" ? "No projected benefit at these inputs." : "At these inputs the change costs more than it avoids. That is a valid answer, and a reason not to proceed on this workload."}</p>}
    <ol className="gp-nbc-math" aria-label="Formulas and substitutions">
      <li><code>baseline = stored × storageRate + transferred × transferRate</code><code>= {n(r.storedGbMonth)} × {n(r.storageRateUsdPerGbMonth)} + {n(r.transferredGbMonth)} × {n(r.transferRateUsdPerGb)} = {usd(r.baselineVariableUsdPerMonth)}</code></li>
      <li><code>gross = baseline × reduction / 100</code><code>= {usd(r.baselineVariableUsdPerMonth)} × {n(r.reductionPercent)} / 100 = {formatSignedUsd(r.grossAvoidedUsdPerMonth)}</code></li>
      <li><code>net = gross − operations − license</code><code>= {formatSignedUsd(r.grossAvoidedUsdPerMonth)} − {usd(r.operationsUsdPerMonth)} − {usd(r.licenseUsdPerMonth)} = {formatSignedUsd(r.netProjectedUsdPerMonth)}</code></li>
    </ol>
  </div>;
}
