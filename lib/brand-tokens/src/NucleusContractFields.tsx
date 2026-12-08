import { useId } from "react";
import type { BusinessCaseContract, PricingTierInput } from "./nucleusBusinessCaseModel";

export function emptyContract(): BusinessCaseContract {
  return {
    storageTiers: [{ upToGb: "", usdPerGb: "" }],
    transferTiers: [{ upToGb: "", usdPerGb: "" }],
    committedMinimumUsdPerMonth: "",
  };
}

export function NucleusContractFields({ value, onChange, error }: {
  value: BusinessCaseContract;
  onChange: (value: BusinessCaseContract) => void;
  error?: string;
}) {
  const id = useId();
  return <fieldset className="gp-nbc-contract" aria-describedby={`${id}-help`}>
    <legend>Customer-supplied monthly contract</legend>
    <p id={`${id}-help`}>Graduated marginal tiers only: each rate applies to bytes within its band, not all bytes.
      Limits are cumulative decimal GB (GB-month for storage). The last tier is unlimited.
      Both schedules are required, even for zero volume. Enter zero rates explicitly where applicable.
      No prices are fetched or suggested. All-units discounts, separate service minimums and other contract terms are not modeled.</p>
    {(["storageTiers", "transferTiers"] as const).map(key => {
      const label = key === "storageTiers" ? "Storage" : "Transfer";
      const tiers = value[key];
      const update = (index: number, patch: Partial<PricingTierInput>) =>
        onChange({ ...value, [key]: tiers.map((tier, i) => i === index ? { ...tier, ...patch } : tier) });
      return <fieldset key={key}>
        <legend>{label} tiers</legend>
        {tiers.map((tier, i) => <div key={i}>
          <label className="gp-nbc-field">
            <span className="gp-nbc-label">{label} tier {i + 1} cumulative limit (GB)</span>
            <input aria-label={`${label} tier ${i + 1} cumulative limit (GB)`} inputMode="decimal" autoComplete="off"
              disabled={i === tiers.length - 1} value={tier.upToGb ?? ""}
              placeholder={i === tiers.length - 1 ? "Unlimited" : undefined}
              required={i !== tiers.length - 1}
              onChange={e => update(i, { upToGb: e.target.value })} />
          </label>
          <label className="gp-nbc-field">
            <span className="gp-nbc-label">{label} tier {i + 1} rate (USD / {key === "storageTiers" ? "GB-month" : "GB"})</span>
            <input aria-label={`${label} tier ${i + 1} rate`} inputMode="decimal" autoComplete="off" required
              value={tier.usdPerGb ?? ""} onChange={e => update(i, { usdPerGb: e.target.value })} />
          </label>
          {tiers.length > 1 && <button type="button" onClick={() => {
            const next = tiers.filter((_, index) => index !== i);
            next[next.length - 1] = { ...next[next.length - 1], upToGb: "" };
            onChange({ ...value, [key]: next });
          }}>Remove {label.toLowerCase()} tier {i + 1}</button>}
        </div>)}
        <button type="button" onClick={() => onChange({
          ...value, [key]: [...tiers, { upToGb: "", usdPerGb: "" }],
        })}>Add {label.toLowerCase()} tier</button>
      </fieldset>;
    })}
    <label className="gp-nbc-field">
      <span className="gp-nbc-label">Committed minimum spend (USD / month)</span>
      <input aria-label="Committed minimum spend (USD / month)" inputMode="decimal" autoComplete="off" required
        value={value.committedMinimumUsdPerMonth ?? ""}
        onChange={e => onChange({ ...value, committedMinimumUsdPerMonth: e.target.value })} />
      <span className="gp-nbc-hint">Shared floor on the combined storage and transfer bill, not an added fee. Enter zero for none.</span>
    </label>
    {error && <p className="gp-nbc-err" role="alert">{error}</p>}
  </fieldset>;
}
