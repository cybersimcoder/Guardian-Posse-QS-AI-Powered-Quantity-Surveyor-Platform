"""Stage 7: assemble the professional example report PDF."""

from __future__ import annotations

from pathlib import Path

from reportlab.lib.units import inch
from reportlab.platypus import KeepTogether, PageBreak, Paragraph, Spacer

from . import pdfbase as pb

HONESTY = (
    "<b>EXAMPLE / SYNTHETIC OUTPUT.</b> This report was produced by the Nucleus measurement "
    "harness scaffold running on <b>synthetic surrogate telemetry</b> with a <b>surrogate codec</b> "
    "(a zstd trained dictionary standing in for a learned codebook). It is <b>not the Nucleus runtime</b> "
    "and the figures are illustrative of the harness's output format — they are <b>not performance "
    "claims</b> about Nucleus. Items requiring runtime integration are marked GATED (see GATED.md)."
)


def generate(results: dict, path: Path) -> Path:
    st = pb.styles()
    cfg = results["config"]
    story: list = []

    story += pb.title_block(
        "Nucleus Compression — Example Measurement Report",
        f"Experimental harness scaffold &nbsp;•&nbsp; run {cfg['run_id']} &nbsp;•&nbsp; seed {cfg['seed']}",
        st,
    )
    story.append(pb.banner(HONESTY, st))
    story.append(Spacer(1, 12))

    # Pipeline overview
    story.append(Paragraph("Pipeline", st["h2"]))
    story.append(Paragraph(
        "corpus → encode/decode → timing/size/hash → entropy → drift → adversarial → report. "
        "Every stage emits tamper-evident telemetry (Stage 7).", st["body"]))

    # Run configuration
    cfg_rows = [
        {"parameter": "seed", "value": cfg["seed"]},
        {"parameter": "train / val / operational frames",
         "value": f"{cfg['train_frames']} / {cfg['val_frames']} / {cfg['operational_frames']}"},
        {"parameter": "surrogate codebook size", "value": f"{cfg['dict_size_bytes']} bytes"},
        {"parameter": "fast-path latency budget", "value": f"{cfg['fast_path_budget_micros']} µs (measured-on-host)"},
        {"parameter": "drift / cohort JS threshold",
         "value": f"{cfg['drift_js_threshold']} / {cfg['cohort_js_threshold']}"},
    ]
    story.append(pb.data_table(cfg_rows, st, col_widths=[3.2 * inch, 3.5 * inch]))

    # Stage 1 — corpus
    story.append(Paragraph("1 — Corpus (synthetic surrogate)", st["h2"]))
    story.append(Paragraph(
        "Disjoint RNG substreams guarantee no leakage between train, validation and operational "
        "splits. Two cohorts model a drifted swarm half; negative controls are near-incompressible "
        "by construction.", st["body"]))
    story.append(pb.data_table(results["corpus"], st))

    # Stage 2 — codebook
    story.append(Paragraph("2 — Codebook lifecycle, reproducibility & convergence", st["h2"]))
    cb = results["codebook"]
    cb_rows = [
        {"property": "codebook hash (surrogate)", "value": cb["lifecycle"]["codebook_hash"][:24] + "…"},
        {"property": "trained on", "value": f"{cb['lifecycle']['trained_on_frames']} frames / {cb['lifecycle']['trained_on_bytes']} B"},
        {"property": "reproducible (same data+params → same hash)", "value": str(cb["reproducible"])},
        {"property": "is Nucleus runtime", "value": str(cb["lifecycle"]["is_nucleus"]) + "  (surrogate)"},
    ]
    story.append(pb.data_table(cb_rows, st, col_widths=[3.6 * inch, 3.1 * inch]))
    story.append(Spacer(1, 8))
    story.append(Paragraph("Convergence — reduction on validation vs. training volume", st["h3"]))
    story.append(pb.data_table(results["convergence"], st))

    # Stage 3 — timing/size/hash
    story.append(PageBreak())
    story.append(Paragraph("3 — Timing, size & bit-perfect restoration", st["h2"]))
    story.append(pb.data_table(results["measure"], st))
    story.append(Spacer(1, 6))
    lat = results["latency_operational"]
    story.append(Paragraph(
        f"Operational encode latency (µs): p50 {lat['p50']:.1f} · p95 {lat['p95']:.1f} · "
        f"p99 {lat['p99']:.1f} · jitter {lat['jitter']:.1f}. "
        f"Within {cfg['fast_path_budget_micros']} µs fast-path budget: {lat['within_budget_pct']:.1f}% "
        "(measured-on-host; not a fielded real-time guarantee).", st["body"]))
    chart = results.get("reduction_chart")
    if chart:
        story.append(Spacer(1, 6))
        story.append(Paragraph("Reduction ratio by corpus (×)", st["h3"]))
        story.append(pb.bar_chart(chart["labels"], chart["values"]))

    # Stage 4 — entropy
    story.append(Paragraph("4 — Entropy & entropy-relative compaction", st["h2"]))
    story.append(Paragraph(
        "Compaction efficiency = observed reduction ÷ theoretically removable redundancy "
        "(from a compression-bound entropy-rate proxy). Negative controls should show ~0% removable "
        "and be rejected as incompressible.", st["body"]))
    story.append(pb.data_table(results["entropy"], st))

    # Stage 5 — drift
    story.append(Paragraph("5 — Distribution drift & cohort divergence", st["h2"]))
    story.append(pb.data_table(results["drift"], st))

    # Stage 6 — adversarial
    story.append(PageBreak())
    story.append(Paragraph("6 — Exposed-codebook adversarial work-factor", st["h2"]))
    story.append(pb.banner(
        "<b>ILLUSTRATIVE THREAT MODEL.</b> Per-tier knowledge-reduction coefficients are assumptions. "
        "Real values require codebook/decoder integration plus a measured "
        "known-plaintext / chosen-payload campaign (GATED).", st))
    story.append(Spacer(1, 8))
    story.append(Paragraph(
        f"Assumed per-payload entropy: {results['adversarial']['payload_entropy_bits']:.1f} bits · "
        f"adversary guess rate: {cfg['adversary_guesses_per_sec']:.0e}/s.", st["body"]))
    story.append(pb.data_table(results["adversarial"]["work_factors"], st))
    story.append(Spacer(1, 8))
    story.append(Paragraph("False-accept / wrong-decode (right-codebook stream → wrong codebook)", st["h3"]))
    story.append(pb.data_table([results["adversarial"]["false_accept"]], st))

    # Stage 7 — telemetry
    story.append(Paragraph("7 — Telemetry & audit-log integrity", st["h2"]))
    tel = results["telemetry"]
    tel_rows = [
        {"property": "records emitted", "value": tel["records"]},
        {"property": "hash-chain re-verified", "value": str(tel["chain_ok"])},
        {"property": "chain head (attests whole log)", "value": tel["head_hash"][:32] + "…"},
        {"property": "integrity type", "value": tel.get("integrity", "tamper-evident (unkeyed)")},
        {"property": "keyed authenticity",
         "value": "ON — HMAC-SHA256 (non-FIPS)" if tel.get("keyed")
         else "dormant — set NUCLEUS_TELEMETRY_HMAC_KEY to enable"},
    ]
    story.append(pb.data_table(tel_rows, st, col_widths=[3.0 * inch, 3.7 * inch]))

    # Gated summary
    story.append(Paragraph("Gated items (blocked on runtime integration)", st["h2"]))
    for g in results["gated"]:
        story.append(Paragraph(f"• {g}", st["body"]))

    story.append(Spacer(1, 14))
    story.append(Paragraph(
        "Generated by the Nucleus measurement harness scaffold. Synthetic data, surrogate codec — "
        "for harness/format demonstration only.", st["small"]))

    return pb.build_pdf(path, "Nucleus Example Measurement Report (synthetic)", story)
