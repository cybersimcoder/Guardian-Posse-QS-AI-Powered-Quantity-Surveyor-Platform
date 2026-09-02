"""Orchestrate the full measurement pipeline end-to-end."""

from __future__ import annotations

from pathlib import Path

import zstandard as zstd

from . import adversarial, compliance, corpus, drift, entropy, measure, report
from .codec import SurrogateCodec, train_codebook
from .config import RunConfig
from .entropy import shannon_bits_per_byte
from .telemetry import TelemetryLog, key_from_env, verify_chain


def _convergence(cfg: RunConfig, train_frames: list[bytes], val_frames: list[bytes], log: TelemetryLog) -> list[dict]:
    rows: list[dict] = []
    for frac in (0.25, 0.5, 0.75, 1.0):
        k = max(8, int(len(train_frames) * frac))
        subset = train_frames[:k]
        total = sum(len(f) for f in subset)
        dsize = min(cfg.dict_size_bytes, max(512, total // 4))
        try:
            cb = train_codebook(subset, dsize, cfg.seed)
            codec = SurrogateCodec(cb)
            m = measure.measure(codec, val_frames, cfg.fast_path_budget_micros)
            rows.append({
                "train_frames": k,
                "codebook_hash": cb.codebook_hash[:12] + "…",
                "val_reduction_x": round(m.reduction_ratio, 3),
                "val_reduction_pct": round(100 * m.reduction_pct, 2),
            })
            log.event("convergence", "step", {"train_frames": k, "reduction_x": round(m.reduction_ratio, 3)})
        except (zstd.ZstdError, Exception) as exc:  # noqa: BLE001
            rows.append({"train_frames": k, "codebook_hash": "—",
                         "val_reduction_x": "insufficient", "val_reduction_pct": str(exc)[:24]})
    return rows


def run_pipeline(cfg: RunConfig) -> dict:
    cfg.out_dir.mkdir(parents=True, exist_ok=True)
    hmac_key = key_from_env()
    log = TelemetryLog(cfg.out_dir / f"telemetry-{cfg.run_id}.jsonl", cfg.run_id, hmac_key=hmac_key)
    log.event("pipeline", "config", cfg.to_dict())

    # Stage 1 — corpus
    corpora = corpus.build_corpora(
        cfg.seed, cfg.train_frames, cfg.val_frames, cfg.operational_frames, cfg.cohort_frames)
    corpus_rows = [{"corpus": c.name, "frames": c.n, "raw_bytes": c.raw_bytes} for c in corpora.values()]
    log.event("corpus", "built", {"corpora": {k: v.n for k, v in corpora.items()}})

    # Stage 2 — codebook (train on train split only)
    train_frames = corpora["train"].frames
    cb = train_codebook(train_frames, cfg.dict_size_bytes, cfg.seed)
    cb2 = train_codebook(train_frames, cfg.dict_size_bytes, cfg.seed)
    reproducible = cb.codebook_hash == cb2.codebook_hash
    log.event("codebook", "trained", {**cb.lifecycle_record(), "reproducible": reproducible})
    codec = SurrogateCodec(cb)
    convergence_rows = _convergence(cfg, train_frames, corpora["validation"].frames, log)

    # Stage 3 — timing / size / hash (per evaluable corpus)
    eval_names = ["validation", "operational", "cohort_a", "cohort_b", "neg_random", "neg_precompressed"]
    measure_rows: list[dict] = []
    measure_objs: dict[str, measure.MeasureResult] = {}
    for name in eval_names:
        m = measure.measure(codec, corpora[name].frames, cfg.fast_path_budget_micros)
        measure_objs[name] = m
        row = {"corpus": name, **m.summary_row()}
        measure_rows.append(row)
        log.event("measure", "corpus", {"corpus": name, **m.summary_row()})

    lat = measure_objs["operational"]
    latency_operational = {
        "p50": lat.encode_us["p50"], "p95": lat.encode_us["p95"], "p99": lat.encode_us["p99"],
        "jitter": lat.encode_us["jitter"], "within_budget_pct": lat.within_fast_path_budget_pct,
    }

    # Stage 4 — entropy & efficiency
    entropy_rows: list[dict] = []
    for name in eval_names:
        m = measure_objs[name]
        er = entropy.analyse(corpora[name].blob(), m.reduction_pct)
        entropy_rows.append({"corpus": name, **er.row(),
                             "rejected_neg_control": er.rejects_as_incompressible})
        log.event("entropy", "corpus", {"corpus": name, **er.row()})

    # Stage 5 — drift & cohort divergence (over semantic telemetry channels,
    # excluding monotonic index/time fields so the control compares like-for-like)
    fn = corpus.FEATURE_NAMES
    drift_rows = []
    d1 = drift.compare_features("train→operational (drift)", corpora["train"].features(),
                                corpora["operational"].features(), cfg.drift_js_threshold, fn)
    d2 = drift.compare_features("cohort_a→cohort_b (swarm)", corpora["cohort_a"].features(),
                                corpora["cohort_b"].features(), cfg.cohort_js_threshold, fn)
    d3 = drift.compare_features("train→validation (control)", corpora["train"].features(),
                                corpora["validation"].features(), cfg.drift_js_threshold, fn)
    for d in (d1, d2, d3):
        drift_rows.append(d.row())
        log.event("drift", "comparison", d.row())

    # Stage 6 — adversarial work-factor
    payload_entropy = shannon_bits_per_byte(corpora["operational"].frames[0]) * len(corpora["operational"].frames[0])
    wfs = adversarial.work_factors(payload_entropy, cfg.adversary_guesses_per_sec)
    wf_rows = [w.row() for w in wfs]
    wrong_cb = train_codebook(corpora["cohort_b"].frames, cfg.dict_size_bytes, cfg.seed + 1)
    wrong_codec = SurrogateCodec(wrong_cb)
    correct_coded = [codec.encode(f) for f in corpora["operational"].frames[:50]]
    fa = adversarial.false_accept_trial(wrong_codec, corpora["operational"].frames[:50], correct_coded)
    log.event("adversarial", "work_factor", {"payload_entropy_bits": round(payload_entropy, 1)})
    log.event("adversarial", "false_accept", fa.row())

    # Telemetry close + integrity re-verification
    log.event("pipeline", "complete", {})
    head = log.head_hash
    keyed = log.keyed
    log.close()
    # Re-verify with the SAME key the log was written under (None when unkeyed),
    # so keyed runs prove authenticity, not just tamper-evidence.
    chain_ok, n_records, verified_head = verify_chain(log.path, hmac_key=hmac_key)

    telemetry_summary = {
        "path": str(log.path), "filename": log.path.name,
        "records": n_records, "chain_ok": chain_ok,
        "head_hash": verified_head or head,
        "keyed": keyed,
        "integrity": "keyed-authentic (HMAC-SHA256, non-FIPS)" if keyed else "tamper-evident (unkeyed)",
    }

    results = {
        "config": cfg.to_dict(),
        "corpus": corpus_rows,
        "codebook": {"lifecycle": cb.lifecycle_record(), "reproducible": reproducible},
        "convergence": convergence_rows,
        "measure": measure_rows,
        "latency_operational": latency_operational,
        "reduction_chart": {
            "labels": [r["corpus"] for r in measure_rows],
            "values": [float(r["reduction_x"]) for r in measure_rows],
        },
        "entropy": entropy_rows,
        "drift": drift_rows,
        "adversarial": {
            "payload_entropy_bits": payload_entropy,
            "work_factors": wf_rows,
            "false_accept": fa.row(),
        },
        "telemetry": telemetry_summary,
        "gated": [
            "Nucleus encoder/decoder/codebook integration (this run uses a zstd surrogate).",
            "Codebook reproducibility/determinism confirmation from the Nucleus runtime.",
            "Decoder introspection for silent wrong-decode (false-accept) risk.",
            "Control-context experiment (does authorized context affect codebook/decode).",
            "Adversarial knowledge-reduction coefficients from a measured campaign.",
        ],
    }

    # Stage 7 outputs
    report_pdf = report.generate(results, cfg.out_dir / f"example_report-{cfg.run_id}.pdf")
    cmmc_pdf = compliance.generate(telemetry_summary, cfg.out_dir / f"cmmc_mapping-{cfg.run_id}.pdf")
    results["artifacts"] = {
        "report_pdf": str(report_pdf),
        "cmmc_pdf": str(cmmc_pdf),
        "telemetry_jsonl": str(log.path),
    }
    return results
