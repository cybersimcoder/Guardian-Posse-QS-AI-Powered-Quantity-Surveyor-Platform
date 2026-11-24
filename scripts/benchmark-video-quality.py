#!/usr/bin/env python3
"""Generated-only Linux study. Never imported by the production media worker."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import platform
import re
import statistics
import subprocess
import tempfile
import time


PSNR_TOLERANCE_DB = 0.25
SSIM_TOLERANCE = 0.0005
PRESETS = ("medium", "slow")
CRFS = tuple(n / 2 for n in range(40, 57))
REPEATS = 3
CONTROLS = (
    ("camera-motion-and-tone", "testsrc2=size=320x240:rate=15", True),
    ("screen-grid-and-pointer",
     "color=c=0x20304a:s=640x360:r=15,drawgrid=w=80:h=40:t=1:c=white@0.5,"
     "drawbox=x=20:y=20:w=140:h=22:c=cyan:t=fill,"
     "drawbox=x=300:y=80:w=20:h=20:c=yellow:t=fill:enable='lt(mod(t,2),1)'", False),
)


def run(tool, args, cwd):
    # Same namespace, environment, resource limits and timeout as media.ts.
    return subprocess.run(
        ["unshare", "-Urn", "--", "prlimit", "--as=2147483648", "--cpu=40",
         "--fsize=67108864", "--core=0", "--nofile=128", "--", tool, *args],
        cwd=cwd, env={"PATH": os.environ["PATH"], "LANG": "C", "HOME": "/nonexistent"},
        timeout=45, check=True, capture_output=True, text=True,
    )


def ff(args, cwd):
    return run("ffmpeg", ["-nostdin", "-hide_banner", "-xerror", "-max_alloc", "67108864",
                         "-filter_threads", "1", "-filter_complex_threads", "1", *args], cwd)


def decode(file):
    return ["-threads", "1", "-noautorotate", "-protocol_whitelist", "file,pipe",
            "-format_whitelist", "matroska,webm", "-probesize", "8388608",
            "-analyzeduration", "15000000", "-f", "matroska", "-i", file]


def generate(graph, audio, cwd):
    ff(["-v", "error", "-f", "lavfi", "-i", graph,
        *(["-f", "lavfi", "-i", "sine=frequency=440:sample_rate=16000",
           "-c:a", "pcm_s16le"] if audio else []),
        "-t", "4", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
        "-pix_fmt", "yuv420p", "-threads", "1", "-f", "matroska", "input.mkv"], cwd)
    if not 0 < (cwd / "input.mkv").stat().st_size <= 8 * 1024 * 1024:
        raise ValueError("Generated input exceeds console input bounds")


def encode(preset, crf, cwd):
    output = cwd / "output.mkv"
    output.unlink(missing_ok=True)
    start = time.perf_counter()
    ff(["-v", "error", *decode("input.mkv"), "-map", "0:v:0", "-map", "0:a:0?",
        "-map_metadata", "-1", "-map_chapters", "-1", "-fps_mode", "passthrough",
        "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", preset, "-crf", str(crf),
        "-threads", "1", "-c:a", "pcm_s16le", "-f", "matroska", "output.mkv"], cwd)
    size = output.stat().st_size
    if not 0 < size < 64 * 1024 * 1024:
        raise ValueError("Output exceeds console output bounds")
    return {"bytes": size, "encodeMs": (time.perf_counter() - start) * 1000}


def frames(file, cwd):
    text = ff(["-v", "error", *decode(file), "-map", "0:v:0", "-an",
               "-fps_mode", "passthrough", "-pix_fmt", "yuv420p", "-c:v", "rawvideo",
               "-threads", "1", "-enc_time_base", "1/1000", "-f", "framehash", "-"], cwd).stdout
    rows = [row.split(",") for row in text.splitlines() if re.match(r"\s*0,", row)]
    result = [(int(row[2]), int(row[4])) for row in rows]
    if len(result) != 60 or any(b[0] <= a[0] for a, b in zip(result, result[1:])):
        raise ValueError("Expected exactly 60 ordered frames")
    return result


def pcm(file, cwd):
    text = ff(["-v", "error", *decode(file), "-map", "0:a:0", "-vn",
               "-c:a", "pcm_s16le", "-f", "hash", "-"], cwd).stdout
    match = re.search(r"^SHA256=([a-f0-9]{64})$", text, re.M)
    if not match:
        raise ValueError("PCM sample hash missing")
    return match[1]


def quality(cwd, original_frames, original_pcm):
    final = frames("output.mkv", cwd)
    if any(a[1] != b[1] or abs((a[0] - original_frames[0][0]) -
                              (b[0] - final[0][0])) > 1
           for a, b in zip(original_frames, final)):
        raise ValueError("Frame geometry or relative timestamps differ")
    if original_pcm is not None and pcm("output.mkv", cwd) != original_pcm:
        raise ValueError("PCM sample stream differs")
    text = ff(["-v", "info", *decode("input.mkv"), *decode("output.mkv"),
               "-filter_complex",
               "[0:v]settb=1/1000,setpts=N[a];[1:v]settb=1/1000,setpts=N[b];"
               "[a]split[p][s];[b]split[q][t];[p][q]psnr=shortest=1[pout];"
               "[s][t]ssim=shortest=1[sout]",
               "-map", "[pout]", "-map", "[sout]", "-an",
               "-fps_mode", "passthrough", "-f", "null", "-"], cwd).stderr
    psnr = re.search(r"PSNR[^\n]*average:(inf|[\d.]+)", text)
    ssim = re.search(r"SSIM[^\n]*All:([\d.]+)", text)
    if not psnr or not ssim:
        raise ValueError("Quality metrics missing")
    scores = {"psnrDb": float(psnr[1]), "ssim": float(ssim[1])}
    if not all(math.isfinite(v) for v in scores.values()) or not 0 <= scores["ssim"] <= 1:
        raise ValueError("Nonfinite or invalid quality metrics; no match inferred")
    return scores


def matches(target, observed):
    return (all(math.isfinite(v) for q in (target, observed) for v in q.values())
            and observed["psnrDb"] >= 30
            and abs(target["psnrDb"] - observed["psnrDb"]) <= PSNR_TOLERANCE_DB + 1e-12
            and abs(target["ssim"] - observed["ssim"]) <= SSIM_TOLERANCE + 1e-12)


def select(target, attempts):
    eligible = [a for a in attempts if a["status"] == "measured" and matches(target, a["quality"])]
    # Predetermined quality-distance ranking: never select using size or timing.
    return min(eligible, key=lambda a: (
        abs(a["quality"]["psnrDb"] - target["psnrDb"]) / PSNR_TOLERANCE_DB
        + abs(a["quality"]["ssim"] - target["ssim"]) / SSIM_TOLERANCE,
        a["crf"]), default=None)


def summary(measurements):
    values = [m["encodeMs"] for m in measurements]
    return {"bytes": sorted({m["bytes"] for m in measurements}),
            "encodeMs": {"median": statistics.median(values), "min": min(values), "max": max(values)}}


def study(cwd):
    results = []
    for name, graph, audio in CONTROLS:
        work = cwd / name
        work.mkdir()
        generate(graph, audio, work)
        original_frames = frames("input.mkv", work)
        original_pcm = pcm("input.mkv", work) if audio else None
        encode("veryfast", 23, work)
        target = quality(work, original_frames, original_pcm)
        if target["psnrDb"] < 30:
            raise ValueError("Target below console quality floor")
        row = {"input": name, "generator": graph, "audio": audio,
               "inputSha256": hashlib.sha256((work / "input.mkv").read_bytes()).hexdigest(),
               "target": {"preset": "veryfast", "crf": 23, "quality": target}, "presets": []}
        chosen = []
        for preset in PRESETS:
            attempts = []
            for crf in CRFS:
                try:
                    encode(preset, crf, work)
                    observed = quality(work, original_frames, original_pcm)
                    attempts.append({"crf": crf, "status": "measured", "quality": observed})
                except (subprocess.SubprocessError, ValueError, OSError) as error:
                    attempts.append({"crf": crf, "status": "failed", "reason": type(error).__name__})
            best = select(target, attempts)
            record = {"preset": preset, "status": "matched" if best else "unmatched",
                      "attempts": attempts}
            if best:
                record["crf"] = best["crf"]
                chosen.append(record)
            else:
                record["reason"] = "No measured CRF in the bounded grid met both tolerances"
            row["presets"].append(record)
        # Separate measurement phase, serial reference first each round; no warmup discarded.
        target_runs = []
        runs = {record["preset"]: [] for record in chosen}
        for _ in range(REPEATS):
            for record, dest in [(row["target"], target_runs),
                                 *((record, runs[record["preset"]]) for record in chosen)]:
                measured = encode(record["preset"], record["crf"], work)
                observed = quality(work, original_frames, original_pcm)
                if not matches(target, observed):
                    raise ValueError("Selected match did not reproduce; no comparison published")
                dest.append({**measured, "quality": observed})
        if chosen:
            row["target"]["measurements"] = target_runs
            row["target"]["summary"] = summary(target_runs)
        for record in chosen:
            record["measurements"] = runs[record["preset"]]
            record["summary"] = summary(record["measurements"])
        results.append(row)
        print(f"{name}: " + ", ".join(f'{r["preset"]} {r["status"]}' for r in row["presets"]),
              flush=True)
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", required=True, type=Path, help="New private JSON path; never overwritten")
    args = parser.parse_args()
    if platform.system() != "Linux":
        parser.error("Only the qualified Linux namespace path is supported")
    if args.report.exists():
        parser.error("Report already exists")
    with tempfile.TemporaryDirectory(prefix="video-quality-", dir=args.report.parent) as temp:
        cwd = Path(temp)
        version = run("ffmpeg", ["-version"], cwd).stdout.splitlines()[0]
        probe = run("ffprobe", ["-version"], cwd).stdout.splitlines()[0]
        report = {
            "kind": "generated-only-metric-matching-not-perceptual-equivalence",
            "utc": datetime.now(timezone.utc).isoformat(),
            "sourceRevision": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
            "harnessSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            "host": {"platform": platform.platform(), "ffmpeg": version, "ffprobe": probe},
            "policy": {"psnrToleranceDb": PSNR_TOLERANCE_DB, "ssimTolerance": SSIM_TOLERANCE,
                       "psnrFloorDb": 30, "presets": PRESETS, "crfs": CRFS, "repeats": REPEATS,
                       "selection": "Minimum sum of normalized absolute metric differences, then lower CRF",
                       "maxEncodes": len(CONTROLS) * (1 + len(PRESETS) * len(CRFS)
                                                     + REPEATS * (1 + len(PRESETS)))},
            "results": study(cwd),
        }
        fd = os.open(args.report, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as out:
            json.dump(report, out, indent=2, allow_nan=False)
            out.write("\n")


if __name__ == "__main__":
    main()
