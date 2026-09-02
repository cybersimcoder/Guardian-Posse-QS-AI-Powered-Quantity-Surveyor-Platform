"""Stage: exposed-codebook adversarial work-factor (ILLUSTRATIVE).

==========================================================================
 THREAT MODEL IS ILLUSTRATIVE, NOT VALIDATED.
==========================================================================
This models an adversary who sees the codebook and the compacted stream
but lacks authorized context, across graded payload-fluency tiers. The
per-tier "knowledge reduction" coefficients are ASSUMPTIONS used to show
the harness's output shape; real coefficients require runtime integration to expose
codebook/decoder internals and a measured known-plaintext / chosen-payload
campaign (gated; see GATED.md).

Work-factor is reported as residual posterior uncertainty in bits and an
expected brute-force recovery time at an assumed guess rate.
"""

from __future__ import annotations

from dataclasses import dataclass

# Fraction of the payload's residual entropy an adversary removes at each
# fluency tier. ILLUSTRATIVE — placeholders pending measurement.
FLUENCY_TIERS: dict[str, float] = {
    "none": 0.00,
    "framing": 0.20,
    "schema": 0.45,
    "domain": 0.65,
    "known_plaintext": 0.90,
    "chosen_payload": 0.99,
}


@dataclass
class WorkFactor:
    tier: str
    residual_bits: float
    expected_seconds: float
    expected_human: str

    def row(self) -> dict:
        return {
            "fluency_tier": self.tier,
            "work_bits": round(self.residual_bits, 1),
            "expected_recovery": self.expected_human,
        }


def _humanize(seconds: float) -> str:
    if seconds == float("inf"):
        return "infeasible"
    units = [("yr", 31_557_600), ("day", 86_400), ("hr", 3600), ("min", 60), ("s", 1)]
    for name, size in units:
        if seconds >= size:
            return f"~{seconds / size:.2f} {name}"
    return f"~{seconds:.2e} s"


def work_factors(payload_entropy_bits: float, guesses_per_sec: float) -> list[WorkFactor]:
    out: list[WorkFactor] = []
    for tier, reduction in FLUENCY_TIERS.items():
        residual = max(0.0, payload_entropy_bits * (1.0 - reduction))
        if residual > 60:  # avoid overflow; clearly "infeasible"
            seconds = float("inf")
        else:
            seconds = (2.0 ** residual) / max(1.0, guesses_per_sec)
        out.append(WorkFactor(tier, residual, seconds, _humanize(seconds)))
    return out


@dataclass
class FalseAcceptResult:
    trials: int
    hard_errors: int           # decoder rejected (obvious failure) — good
    plausible_outputs: int     # decoded to different bytes (silent risk) — bad
    note: str

    def row(self) -> dict:
        return {
            "trials": self.trials,
            "obvious_failures": self.hard_errors,
            "silent_risk_outputs": self.plausible_outputs,
        }


def false_accept_trial(wrong_codec, frames: list[bytes], correct_coded: list[bytes]) -> FalseAcceptResult:
    """Feed payloads coded under the right codebook to the WRONG codebook.

    Classifies each outcome as a hard error (obvious failure, the safe case)
    or a plausible-but-wrong decode (silent corruption risk). With the zstd
    surrogate, a dictionary mismatch is normally rejected outright; a real
    Nucleus silent-risk assessment needs decoder introspection (gated).
    """
    hard = 0
    plausible = 0
    for coded in correct_coded:
        try:
            out = wrong_codec.decode(coded)
        except Exception:
            hard += 1
            continue
        plausible += 1 if out else 0
    return FalseAcceptResult(
        trials=len(correct_coded),
        hard_errors=hard,
        plausible_outputs=plausible,
        note="Surrogate zstd rejects dict mismatch; Nucleus silent-risk eval is gated.",
    )
