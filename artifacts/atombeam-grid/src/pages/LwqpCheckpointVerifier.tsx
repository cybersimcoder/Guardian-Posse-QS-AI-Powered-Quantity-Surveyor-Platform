/**
 * LWQP Checkpoint Verifier — production page for PCM-XXXVII (LWQP, GP-#57).
 *
 * Runs the REAL pipeline in-browser over an ACTUAL safetensors checkpoint
 * file the user picks from disk: parse the real container format, extract
 * a real tensor's float values, quantize them with real GCQ, and produce a
 * signed, chained LWQP receipt — client-side, nothing uploaded to a server.
 *
 * Honest scope is stated on-page (see the note above the results panel):
 * this reads the safetensors container only (not pickle .bin/.pt), and the
 * binary-pattern quantizer here is a real uniform quantizer, not a
 * production INT4/AWQ/GPTQ replacement.
 */
import { useCallback, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  parseSafetensorsHeader,
  listSafetensorsTensors,
  verifySafetensorsCheckpoint,
  type SafetensorsFile,
  type CheckpointCheckReport,
} from "@workspace/neurpac-pcm";
import { Header } from "../components/Header";

type TensorInfo = ReturnType<typeof listSafetensorsTensors>[number];

export default function LwqpCheckpointVerifier() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedFile, setParsedFile] = useState<SafetensorsFile | null>(null);
  const [tensors, setTensors] = useState<TensorInfo[]>([]);
  const [selectedTensor, setSelectedTensor] = useState<string>("");
  const [valuesPerBlock, setValuesPerBlock] = useState(8);
  const [bitsPerValue, setBitsPerValue] = useState(8);
  const [codebookSize, setCodebookSize] = useState(16);
  const [distortionBound, setDistortionBound] = useState<number | undefined>(undefined);
  const [parseError, setParseError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [report, setReport] = useState<CheckpointCheckReport | null>(null);

  const onFilePicked = useCallback(async (file: File) => {
    setParseError(null);
    setReport(null);
    setFileName(file.name);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const parsed = parseSafetensorsHeader(buf);
      setParsedFile(parsed);
      const list = listSafetensorsTensors(parsed);
      setTensors(list);
      setSelectedTensor(list[0]?.name ?? "");
    } catch (err) {
      setParsedFile(null);
      setTensors([]);
      setParseError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const runPipeline = useCallback(async () => {
    if (!parsedFile || !selectedTensor) return;
    setRunning(true);
    setRunError(null);
    setReport(null);
    try {
      const buf = parsedFile.bytes;
      const r = await verifySafetensorsCheckpoint(buf, {
        tensorName: selectedTensor,
        valuesPerBlock,
        bitsPerValue,
        codebookSize,
        distortionBound,
        modelId: fileName ?? "uploaded-checkpoint",
        layerId: selectedTensor,
      });
      setReport(r);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }, [parsedFile, selectedTensor, valuesPerBlock, bitsPerValue, codebookSize, distortionBound, fileName]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="container mx-auto px-6 pt-28 pb-16 md:pt-32 md:pb-24 max-w-4xl">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <div className="text-xs font-mono uppercase tracking-widest text-primary mb-2">
            PCM-XXXVII &middot; LWQP &middot; GP-#57
          </div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-3">
            LLM Weight Quantization Provenance — Checkpoint Verifier
          </h1>
          <p className="text-muted-foreground max-w-3xl">
            Pick a real <code className="text-foreground">.safetensors</code> file from disk. This
            page parses the real container format, extracts an actual weight tensor's float values,
            runs real GCQ quantization over them, and signs a chained LWQP receipt — entirely in
            your browser. Nothing is uploaded anywhere.
          </p>

          <div className="mt-4 rounded border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-200/90">
            <strong className="text-amber-300">Honest scope:</strong> reads the safetensors
            container format only — not PyTorch pickle <code>.bin</code>/<code>.pt</code> files
            (those require an unpickler this repo intentionally does not ship). The quantizer here
            is a real, working uniform binary-pattern quantizer bound to GCQ's Hamming-lattice
            codebook — a genuine but different scheme than production INT4/AWQ/GPTQ quantizers.
          </div>
        </motion.div>

        <div className="mt-10 rounded-lg border border-border bg-card p-6">
          <label className="block text-sm font-mono uppercase tracking-widest text-muted-foreground mb-2">
            1. Checkpoint file
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept=".safetensors"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFilePicked(f);
            }}
            className="block w-full text-sm text-foreground file:mr-4 file:rounded file:border-0 file:bg-primary file:text-primary-foreground file:px-4 file:py-2 file:font-mono file:uppercase file:tracking-wider file:text-xs file:cursor-pointer"
          />
          {parseError && (
            <div className="mt-3 text-sm text-red-400">Parse error: {parseError}</div>
          )}
          {parsedFile && (
            <div className="mt-3 text-sm text-muted-foreground">
              Parsed OK — {tensors.length} tensor{tensors.length === 1 ? "" : "s"} found in {fileName}.
            </div>
          )}
        </div>

        {tensors.length > 0 && (
          <div className="mt-6 rounded-lg border border-border bg-card p-6">
            <label className="block text-sm font-mono uppercase tracking-widest text-muted-foreground mb-2">
              2. Select tensor
            </label>
            <select
              value={selectedTensor}
              onChange={(e) => setSelectedTensor(e.target.value)}
              className="w-full rounded border border-border bg-background px-3 py-2 text-sm font-mono"
            >
              {tensors.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} — {t.dtype} [{t.shape.join(",")}] ({t.numElements.toLocaleString()} values)
                </option>
              ))}
            </select>

            <label className="block text-sm font-mono uppercase tracking-widest text-muted-foreground mb-2 mt-6">
              3. Quantization parameters
            </label>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-muted-foreground mb-1">Values / block</div>
                <input type="number" min={1} max={64} value={valuesPerBlock}
                  onChange={(e) => setValuesPerBlock(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground mb-1">Bits / value</div>
                <input type="number" min={1} max={16} value={bitsPerValue}
                  onChange={(e) => setBitsPerValue(Math.max(1, Math.min(16, Number(e.target.value) || 1)))}
                  className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground mb-1">Codebook size</div>
                <input type="number" min={2} max={256} value={codebookSize}
                  onChange={(e) => setCodebookSize(Math.max(2, Number(e.target.value) || 2))}
                  className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground mb-1">Distortion bound (blank = auto)</div>
                <input type="number" min={1} value={distortionBound ?? ""}
                  placeholder="auto"
                  onChange={(e) => {
                    const v = e.target.value;
                    setDistortionBound(v === "" ? undefined : Math.max(1, Number(v) || 1));
                  }}
                  className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm" />
              </div>
            </div>

            <button
              onClick={() => void runPipeline()}
              disabled={running}
              className="mt-6 rounded bg-primary text-primary-foreground font-mono uppercase tracking-widest text-xs px-5 py-3 hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {running ? "Quantizing + signing…" : "Run LWQP pipeline on this tensor"}
            </button>
            {runError && <div className="mt-3 text-sm text-red-400">Run error: {runError}</div>}
          </div>
        )}

        {report && (
          <div className="mt-6 rounded-lg border border-primary/40 bg-primary/5 p-6">
            <div className="text-sm font-mono uppercase tracking-widest text-primary mb-4">
              Result — real quantization + signed receipt
            </div>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
              <Row label="Tensor" value={report.tensorName} />
              <Row label="Blocks quantized" value={report.result.numBlocks.toLocaleString()} />
              <Row label="Trailing values dropped" value={report.result.droppedTrailingValues.toLocaleString()} />
              <Row label="Codebook size" value={report.result.codebookSize.toString()} />
              <Row label="Final Hamming distortion" value={report.result.finalDistortion.toLocaleString()} />
              <Row label="Mean abs reconstruction error (sampled)" value={report.result.meanAbsReconstructionError.toFixed(6)} />
              <Row label="Value range used" value={`[${report.result.range.min.toFixed(4)}, ${report.result.range.max.toFixed(4)}]`} />
              <Row label="Verdict" value={report.result.receipt.entry.verdict} highlight={report.result.receipt.entry.verdict === "DISTORTION_ACCEPTABLE"} />
              <Row label="Self-verification" value={`${report.selfVerify.verdict} (valid=${report.selfVerify.valid})`} highlight={report.selfVerify.valid} />
            </dl>
            <div className="mt-4">
              <div className="text-xs text-muted-foreground mb-1">LWQP tag (sha256 of signed material)</div>
              <div className="font-mono text-xs break-all text-foreground/90 bg-background/60 rounded px-3 py-2">
                {report.result.receipt.lwqpTag}
              </div>
            </div>
            <div className="mt-4">
              <div className="text-xs text-muted-foreground mb-1">Public key (hand this to downstream verifiers)</div>
              <div className="font-mono text-xs break-all text-foreground/90 bg-background/60 rounded px-3 py-2">
                {report.publicKeyHex}
              </div>
            </div>
            <button
              onClick={() => {
                const blob = new Blob([JSON.stringify(report.result.receipt, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${fileName ?? "checkpoint"}.lwqp-receipt.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="mt-4 rounded border border-primary/40 text-primary font-mono uppercase tracking-widest text-xs px-4 py-2 hover:bg-primary/10 transition-colors"
            >
              Download receipt JSON
            </button>
          </div>
        )}

        {report && (
          <div className="mt-6 rounded-lg border border-border bg-card p-6">
            <div className="text-sm font-mono uppercase tracking-widest text-foreground mb-1">
              Compliance evidence
            </div>
            <p className="text-xs text-muted-foreground mb-4">
              Self-asserted mapping of this receipt's fields to named public standards —
              not a certification and not evaluated by any accredited body. Summary:{" "}
              {Object.entries(report.complianceSummary)
                .map(([status, count]) => `${count} ${status}`)
                .join(", ")}.
            </p>
            <div className="space-y-3">
              {report.complianceEvidence.map((item, i) => (
                <div key={i} className="rounded border border-border/60 bg-background/40 p-3">
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span
                      className={
                        "rounded px-1.5 py-0.5 uppercase tracking-wider " +
                        (item.status === "evidenced"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : item.status === "partial"
                          ? "bg-amber-500/15 text-amber-300"
                          : item.status === "requires-human"
                          ? "bg-sky-500/15 text-sky-300"
                          : "bg-muted text-muted-foreground")
                      }
                    >
                      {item.status}
                    </span>
                    <span className="text-foreground">{item.framework}</span>
                    <span className="text-muted-foreground">— {item.clauseId}</span>
                  </div>
                  <div className="mt-1.5 text-sm text-muted-foreground">{item.evidence}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-10 rounded-lg border border-border bg-card/50 p-6 text-sm text-muted-foreground">
          <div className="font-mono uppercase tracking-widest text-xs text-foreground mb-2">
            CLI equivalent (same pipeline, no browser needed)
          </div>
          <pre className="overflow-x-auto text-xs bg-background/60 rounded p-3">
{`pnpm --filter @workspace/scripts run lwqp:verify -- --file model.safetensors --list

pnpm --filter @workspace/scripts run lwqp:verify -- \\
  --file model.safetensors --tensor <tensor-name> \\
  --values-per-block 8 --bits-per-value 8 \\
  --codebook-size 16 --out receipt.json

pnpm --filter @workspace/scripts run lwqp:verify -- \\
  --verify-only --receipt receipt.json`}
          </pre>
          <div className="mt-3 text-xs">
            SDK equivalent (one call, no CLI, no file I/O — for embedding LWQP
            directly in your own build/CI pipeline):
          </div>
          <pre className="overflow-x-auto text-xs bg-background/60 rounded p-3 mt-2">
{`import { verifySafetensorsCheckpoint } from "@workspace/neurpac-pcm";

const report = await verifySafetensorsCheckpoint(fileBytes);
report.result.receipt.entry.verdict; // DISTORTION_ACCEPTABLE | DISTORTION_EXCEEDS_BOUND`}
          </pre>
        </div>
      </main>
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`font-mono text-sm ${highlight ? "text-emerald-400" : "text-foreground"}`}>{value}</dd>
    </div>
  );
}
