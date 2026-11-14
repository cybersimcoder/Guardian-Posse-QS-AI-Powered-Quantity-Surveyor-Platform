import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { resolveHubUrl } from "@/lib/hubUrl";
import {
  Cpu, ChevronRight, ArrowRight, RefreshCw, ExternalLink,
  CheckCircle2, AlertTriangle, BookOpen, Zap, ShieldAlert
} from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth, isOfflineMode } from "@/lib/authContext";
import { hasNucleusLocalSession } from "@/lib/nucleusLocalSession";
import { useNucleusOperation } from "@/hooks/useNucleusOperation";
import { NucleusSessionRecovery } from "./NucleusSessionRecovery";
import { NucleusLiveRuns } from "./NucleusLiveRuns";
import { NucleusFailureReports } from "./NucleusFailureReports";
import { useNucleusFailureReports } from "@/hooks/useNucleusFailureReports";
import { failureCode, type FailureObservation } from "@/lib/nucleusFailureReports";
import { appendLiveRun, failedLiveRun, observedApiDuration, verifiedLiveRun,
  type NucleusLiveRun } from "@/lib/nucleusLiveMeasurements";

const API_BASE = getApiBase();

const SAMPLE_PAYLOADS: { label: string; text: string }[] = [
  {
    label: "Nuclear Telemetry",
    text:  "REACTOR-UNIT-2 | TIMESTAMP:2026-07-25T17:00:00Z | COOLANT-TEMP:547.3K | PRESSURE:15.5MPa | NEUTRON-FLUX:3.2e13 n/cm2/s | CONTROL-ROD-POS:85% | SCRAM-STATUS:NORMAL | RADIATION-LEVEL:1.2mSv/hr | COOLANT-FLOW:12800gpm | TURBINE-RPM:1800 | OUTPUT-MW:1050 | FUEL-BURNUP:42GWd/t | CORE-REGION-A:NORMAL CORE-REGION-B:NORMAL CORE-REGION-C:NORMAL CORE-REGION-D:NORMAL | ALARM-COUNT:0 | OPERATOR-ID:NRC-7741 | SHIFT:ALPHA | GP-CRTA-CHAIN-HEAD:0x8f2a19cc",
  },
  {
    label: "MARSSIM Survey",
    text:  "SURVEY-UNIT:SU-14B | SITE:ELK-CREEK-GEN | DATE:2026-07-25 | GRID:N-47 E-23 | INSTRUMENT:LUDLUM-2241 | BACKGROUND:0.08mR/hr | GROSS-COUNT:312 | NET-COUNT:280 | DCGL-E:0.24Bq/cm2 | DCGL-W:0.17Bq/cm2 | RESULT:PASS | ISOTOPE:Cs-137 | HALF-LIFE:30.17yr | SURVEYOR:THORNTON-J | VERIFIED-BY:GUARDIAN-QS-AI | CRTA:MRSM-A7F2-PASS | NRC-RG:1.179",
  },
  {
    label: "Radiation Reading",
    text:  "INST:HP-210 | LOC:BUILDING-2-SOUTH | TIME:0842 | GAMMA:0.12mR/hr | BETA:0.04mR/hr | ALPHA:ND | NEUTRON:ND | CONTACT:0.22mR/hr | 30cm:0.08mR/hr | 1m:0.03mR/hr | SURFACE-CONTAM:ND | AIR-SAMPLE:ND | WIND:2mph-NE | TEMP:72F | RH:44% | BADGE-ID:HP-7721 | SURVEYOR:WILLIAMS-C | GP-RECEIPT:RCRD-7A2F-PASS",
  },
];

interface EncodeResult {
  ok:              boolean;
  compressed?:     string;
  originalBytes?:  number;
  compressedBytes?: number;
  ratio?:          number;
  compressionFactor?: number;
  savingsPercent?: number;
  blockId?:        string;
  receiptId?:      string;
  seq?:            number;
  mode?:           string;
  codebookArtifactDigest?: string;
  error?:          string;
  roundtrip?: {
    verified: boolean; exactBytes: boolean; chainValid: boolean;
    inputSha256: string; payloadSha256: string; restoredSha256: string | null;
    applicationPayloadBytes: number; netPayloadSavingsPercent: number;
  } | null;
  receipt?: { sourceReceiptId?: string };
  decoderReceipt?: { sourceReceiptId?: string };
  decoderMirror?: { state?: string };
  telemetryMirror?: { state?: string };
}

interface DecodeResult {
  ok:      boolean;
  data?:   string;
  receiptId?: string;
  error?:  string;
  serverVerified?: boolean;
  restoredSha256?: string | null;
}

function AnimatedBytes({ active }: { active: boolean }) {
  return (
    <div className="relative flex items-center justify-center gap-0.5 h-6 overflow-hidden">
      {Array.from({ length: 12 }).map((_, i) => (
        <motion.div
          key={i}
          className="w-1 rounded-full"
          style={{ height: 4 + (i % 3) * 3, backgroundColor: i % 2 === 0 ? "#00E5FF" : "#34d399" }}
          animate={active ? {
            scaleY:  [1, 2.5, 1],
            opacity: [0.4, 1, 0.4],
          } : { scaleY: 1, opacity: 0.15 }}
          transition={{
            duration: 0.8 + (i % 3) * 0.2,
            delay:    i * 0.07,
            repeat:   active ? Infinity : 0,
            ease:     "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

function FlowArrow({ active }: { active: boolean }) {
  return (
    <div className="flex items-center gap-0 mx-2">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          animate={active ? { opacity: [0.2, 1, 0.2] } : { opacity: 0.2 }}
          transition={{
            duration: 0.9,
            delay:    i * 0.3,
            repeat:   active ? Infinity : 0,
          }}
        >
          <ChevronRight className="w-3 h-3 text-cyan-400" />
        </motion.div>
      ))}
    </div>
  );
}

export function NucleusCodecPanel() {
  const auth = useAuth();
  const authority = auth.isSignedIn && auth.userId
    ? `${auth.authSource}:${auth.userId}` : null;
  const operation = useNucleusOperation(authority);
  const failureReports = useNucleusFailureReports(auth);
  const [lastVerifiedAt, setLastVerifiedAt] = useState<string | null>(null);
  const [verifiedRuns, setVerifiedRuns] = useState(0);
  const [liveRuns, setLiveRuns] = useState<NucleusLiveRun[]>([]);
  const [profile, setProfile] = useState<"field" | "nc2">("nc2");
  const [lastSource, setLastSource] = useState<"manual" | "native" | null>(null);
  const [encodedInput, setEncodedInput] = useState<string | null>(null);
  const [liveStream, setLiveStream] = useState(false);
  const liveEncodeRef = useRef<(() => Promise<void>) | null>(null);
  const [payloadIdx, setPayloadIdx]   = useState(0);
  const [input, setInput]             = useState(SAMPLE_PAYLOADS[0]!.text);
  const [encoding, setEncoding]       = useState(false);
  const [decoding, setDecoding]       = useState(false);
  const [encResult, setEncResult]     = useState<EncodeResult | null>(null);
  const [decResult, setDecResult]     = useState<DecodeResult | null>(null);
  const [barWidth, setBarWidth]       = useState(0);
  const [flowActive, setFlowActive]   = useState(false);
  const animRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flowRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (animRef.current) clearInterval(animRef.current);
    if (flowRef.current) clearTimeout(flowRef.current);
  }, []);
  useEffect(() => {
    setLiveStream(false);
    setEncoding(false); setDecoding(false); setFlowActive(false);
    setEncResult(null); setDecResult(null); setEncodedInput(null);
    setLastVerifiedAt(null); setVerifiedRuns(0); setBarWidth(0);
    setLiveRuns([]);
    setLastSource(null);
    if (animRef.current) clearInterval(animRef.current);
    if (flowRef.current) clearTimeout(flowRef.current);
  }, [authority]);

  const runEncode = useCallback(async (live = false) => {
    if (!live && !input.trim()) return;
    if (!authority) {
      setEncResult({ ok: false, error: "A signed-in API session is required." });
      failureReports.record({
        attemptId: crypto.randomUUID(), source: live ? "native-host-telemetry" : "manual",
        codec: live || profile === "field" ? "field" : "nc2", operation: "encode", stage: "session",
        errorCode: "AUTH_REQUIRED", httpStatus: null, durationMs: null,
        inputBytes: live ? null : new TextEncoder().encode(input).byteLength,
        payloadBytes: null, inputSha256: null, payloadSha256: null,
      });
      if (live) setLiveStream(false);
      return;
    }
    const pending = operation.begin(65_000);
    if (!pending) return;
    setLastSource(live ? "native" : "manual");
    setEncoding(true);
    setDecResult(null);
    setFlowActive(true);
    setBarWidth(0);
    setEncResult(null);
    setEncodedInput(null);
    let requestStartedAt: number | null = null;
    let stage: FailureObservation["stage"] = "session";
    let httpStatus: number | null = null;
    let serverReport: unknown;

    try {
      if (live && !hasNucleusLocalSession(auth, isOfflineMode))
        throw new Error("Live Mac capture requires a verified local Hub session.");
      const token = await operation.wait(pending, Promise.resolve(auth.getApiToken?.()));
      if (!token) throw new Error("API access could not be established. Use Reconnect API access or sign in again; stopping Nucleus does not sign you out.");
      if (!operation.isCurrent(pending)) return;
      if (pending.controller.signal.aborted) throw new Error("Codec request timed out; execution outcome is unverified.");
      const field = live || profile === "field";
      requestStartedAt = performance.now();
      stage = "transport";
      const res = await operation.wait(pending, fetch(`${API_BASE}/api/nucleus/${field ? "encode" : "compress-transfer"}`, {
        method:  "POST",
        headers: { ...apiHeaders(), Authorization: `Bearer ${token}` },
        credentials: "omit",
        body: JSON.stringify(field
          ? { ...(live ? {} : { data: input }), source: live ? "native-host-telemetry" : "manual", verifyRoundtrip: true }
          : { data: input, label: "operator-manual-nc2" }),
        signal:  pending.controller.signal,
      }));
      stage = "response";
      httpStatus = res.status;
      if (res.status === 401) auth.invalidateApiSession?.("session_expired");
      if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
        throw new Error("API returned a page, not codec JSON. Check the same-origin API routing.");
      }
      const data = await operation.wait(pending, res.json()) as EncodeResult;
      serverReport = (data as EncodeResult & { failureReport?: unknown }).failureReport;
      if (!operation.isCurrent(pending)) return;
      if (pending.controller.signal.aborted) throw new Error("Codec request timed out; execution outcome is unverified.");
      if (!res.ok || data.ok !== true) {
        stage = "api"; throw new Error(data.error ?? `Codec request failed (HTTP ${res.status})`);
      }
      if (field && (data.roundtrip?.verified !== true || data.roundtrip.exactBytes !== true ||
          data.roundtrip.chainValid !== true ||
          !/^[a-f0-9]{64}$/.test(data.roundtrip.inputSha256) ||
          !/^[a-f0-9]{64}$/.test(data.roundtrip.payloadSha256) ||
          data.roundtrip.inputSha256 !== data.roundtrip.restoredSha256 ||
          !Number.isSafeInteger(data.originalBytes) || data.originalBytes! <= 0 ||
          !Number.isSafeInteger(data.roundtrip.applicationPayloadBytes) || data.roundtrip.applicationPayloadBytes < 0 ||
          !Number.isFinite(data.roundtrip.netPayloadSavingsPercent) ||
          Math.abs(data.roundtrip.netPayloadSavingsPercent -
            (1 - data.roundtrip.applicationPayloadBytes / data.originalBytes!) * 100) > 0.01)) {
        throw new Error("Field service did not return a verified roundtrip. Update the field contract; no proof is asserted.");
      }
      if (field && (typeof data.receipt?.sourceReceiptId !== "string" || !data.receipt.sourceReceiptId.trim() ||
          typeof data.decoderReceipt?.sourceReceiptId !== "string" || !data.decoderReceipt.sourceReceiptId.trim())) {
        throw new Error("Field roundtrip is missing actual receipt references. Receiver acceptance remains unverified.");
      }
      if (!field && (data.mode !== "nc2" || typeof data.compressed !== "string" || !data.compressed ||
          !Number.isSafeInteger(data.originalBytes) ||
          data.originalBytes !== new TextEncoder().encode(input).byteLength ||
          !Number.isSafeInteger(data.compressedBytes) || data.compressedBytes! <= 0)) {
        throw new Error("NC2 response does not match the requested payload; integrity is unverified.");
      }
      if (field) {
        data.mode = "native-field-gcq-retained-raw";
        data.compressedBytes = data.roundtrip!.applicationPayloadBytes;
        data.savingsPercent = data.roundtrip!.netPayloadSavingsPercent;
        setDecResult({ ok: true, serverVerified: true, restoredSha256: data.roundtrip!.restoredSha256,
          receiptId: data.decoderReceipt?.sourceReceiptId });
      } else {
        data.savingsPercent = (1 - (data.compressedBytes ?? 0) / Math.max(data.originalBytes ?? 0, 1)) * 100;
        setEncodedInput(input);
      }
      setEncResult(data);
      if (live) {
        const receivedAt = new Date().toISOString();
        const run = verifiedLiveRun({
          receivedAt, elapsedMs: observedApiDuration(requestStartedAt, performance.now()),
          inputBytes: data.originalBytes!, applicationBytes: data.roundtrip!.applicationPayloadBytes,
          encoderReference: data.receipt!.sourceReceiptId!, decoderReference: data.decoderReceipt!.sourceReceiptId!,
        });
        setLiveRuns(history => appendLiveRun(history, run));
        setLastVerifiedAt(receivedAt);
        setVerifiedRuns(count => count + 1);
      }
      if (data.ok && data.savingsPercent !== undefined) {
        const pct = Math.round(data.savingsPercent);
        let w = 0;
        if (animRef.current) clearInterval(animRef.current);
        animRef.current = setInterval(() => {
          w += 2;
          setBarWidth(Math.max(0, Math.min(w, pct, 100)));
          if (w >= pct && animRef.current) clearInterval(animRef.current);
        }, 16);
      }
    } catch (e) {
      if (!operation.isCurrent(pending)) return;
      failureReports.record({
        attemptId: crypto.randomUUID(), source: live ? "native-host-telemetry" : "manual",
        codec: live || profile === "field" ? "field" : "nc2", operation: "encode", stage,
        errorCode: failureCode(e, stage), httpStatus,
        durationMs: observedApiDuration(requestStartedAt, performance.now()),
        inputBytes: live ? null : new TextEncoder().encode(input).byteLength,
        payloadBytes: null, inputSha256: null, payloadSha256: null,
      }, serverReport);
      if (live) {
        setLiveStream(false);
        const run = failedLiveRun(new Date().toISOString(), observedApiDuration(requestStartedAt, performance.now()));
        setLiveRuns(history => appendLiveRun(history, run));
      }
      setEncResult({ ok: false, error: e instanceof Error ? e.message : "Network error" });
    } finally {
      if (!operation.isCurrent(pending)) { operation.finish(pending); return; }
      if (pending.controller.signal.aborted && live) setLiveStream(false);
      operation.finish(pending);
      setEncoding(false);
      if (flowRef.current) clearTimeout(flowRef.current);
      flowRef.current = setTimeout(() => setFlowActive(false), 1500);
    }
  }, [authority, input, profile, auth, operation, failureReports.record]);
  liveEncodeRef.current = () => runEncode(true);
  useEffect(() => {
    if (!liveStream) return;
    const timer = setInterval(() => void liveEncodeRef.current?.(), 30_000);
    return () => clearInterval(timer);
  }, [liveStream]);

  const runDecode = useCallback(async () => {
    if (!encResult?.compressed) return;
    const pending = operation.begin(10_000);
    if (!pending) return;
    setDecoding(true);
    setFlowActive(true);
    let startedAt: number | null = null;
    let stage: FailureObservation["stage"] = "session";
    let httpStatus: number | null = null;
    let serverReport: unknown;

    try {
      const token = await operation.wait(pending, Promise.resolve(auth.getApiToken?.()));
      if (!token) throw new Error("API access could not be established. Use Reconnect API access or sign in again; stopping Nucleus does not sign you out.");
      if (!operation.isCurrent(pending)) return;
      if (pending.controller.signal.aborted) throw new Error("Decode request timed out; execution outcome is unverified.");
      startedAt = performance.now(); stage = "transport";
      const res = await operation.wait(pending, fetch(`${API_BASE}/api/nucleus/decode`, {
        method:  "POST",
        headers: { ...apiHeaders(), Authorization: `Bearer ${token}` },
        credentials: "omit",
        body:    JSON.stringify({
          compressed: encResult.compressed,
          mode: encResult.mode,
          codebookArtifactDigest: encResult.codebookArtifactDigest
        }),
        signal:  pending.controller.signal,
      }));
      stage = "response"; httpStatus = res.status;
      const data = await operation.wait(pending, res.json()) as DecodeResult;
      serverReport = (data as DecodeResult & { failureReport?: unknown }).failureReport;
      if (!operation.isCurrent(pending)) return;
      if (pending.controller.signal.aborted) throw new Error("Decode request timed out; execution outcome is unverified.");
      if (!res.ok || data.ok !== true) { stage = "api"; throw new Error(data.error ?? `Decode failed (HTTP ${res.status})`); }
      stage = "integrity";
      if (encodedInput === null || data.data !== encodedInput) throw new Error("Exact-byte restoration failed; no verified roundtrip.");
      setDecResult(data);
    } catch (e) {
      if (!operation.isCurrent(pending)) return;
      failureReports.record({
        attemptId: crypto.randomUUID(), source: "manual", codec: encResult.mode === "nc2" ? "nc2" : "field",
        operation: "decode", stage, errorCode: failureCode(e, stage), httpStatus,
        durationMs: observedApiDuration(startedAt, performance.now()),
        inputBytes: encResult.originalBytes ?? null, payloadBytes: encResult.compressedBytes ?? null,
        inputSha256: null, payloadSha256: null,
      }, serverReport);
      setDecResult({ ok: false, error: e instanceof Error ? e.message : "Network error" });
    } finally {
      if (!operation.isCurrent(pending)) { operation.finish(pending); return; }
      operation.finish(pending);
      setDecoding(false);
      if (flowRef.current) clearTimeout(flowRef.current);
      flowRef.current = setTimeout(() => setFlowActive(false), 800);
    }
  }, [encResult, encodedInput, auth, operation, failureReports.record]);

  const pickPayload = (idx: number) => {
    setPayloadIdx(idx);
    setInput(SAMPLE_PAYLOADS[idx]!.text);
    setEncResult(null);
    setDecResult(null);
    setBarWidth(0);
  };

  const compressionPct = encResult?.savingsPercent !== undefined
    ? Math.round(encResult.savingsPercent)
    : 0;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5 space-y-5 shadow-lg shadow-black/30">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 flex items-center justify-center border border-cyan-800/50">
            <Cpu className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-200 tracking-wide">Nucleus Edge Codec</div>
            <div className="text-[10px] text-cyan-500/80 font-mono tracking-widest uppercase">Appliance Evaluation</div>
          </div>
        </div>
      </div>

      <NucleusSessionRecovery />
      {/* Profiles Banner */}
      <div className="bg-[#030810] border border-slate-800/80 rounded-lg p-3 flex flex-col gap-2.5 text-[10px] font-mono text-slate-400">
         <div className="flex items-center gap-3">
           <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"></span>
           <span className="text-slate-300 font-bold uppercase tracking-wider">NC2 Profile:</span>
           Production Lossless (Available)
         </div>
         <div className="flex items-center gap-3">
           <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]"></span>
           <span className="text-slate-300 font-bold uppercase tracking-wider">Codebook Profile:</span>
           Evaluation Mode Only
         </div>
      </div>

      {/* Sample selector */}
      <div className="text-[11px] text-slate-400 space-y-2">
        <label>Codec path{" "}
          <select aria-label="Codec path" value={profile} onChange={event => {
            setProfile(event.target.value as "field" | "nc2");
            setEncResult(null); setDecResult(null); setEncodedInput(null);
          }} className="bg-slate-900 border border-slate-700 rounded px-2 py-1">
            <option value="field">Field encoder → decoder (requires field services)</option>
            <option value="nc2">NC2 on this API host (manual payload; default)</option>
          </select>
        </label>
        <p>API: {typeof window === "undefined" ? API_BASE : `${window.location.origin}${API_BASE}`}/api — same origin, no dev-server fallback.</p>
        <p>Encode Payload defaults to the API-host NC2 codec, without external field servers. Verify Integrity checks exact restoration of that input. Samples are demonstrations, not live sensor observations; NC2 never proves Mac field-service operation or retained PCM acceptance. Live Mac buttons always use the separate native field path.</p>
        <button type="button" disabled={encoding} onClick={() => void runEncode(true)}
          className="rounded border border-cyan-700 px-3 py-1.5 text-cyan-300 disabled:opacity-50">
          Encode live Mac host telemetry
        </button>
        <button type="button" disabled={!liveStream && encoding} onClick={() => {
          if (liveStream) {
            operation.cancel(); setLiveStream(false);
            setEncoding(false); setDecoding(false); setFlowActive(false);
            if (animRef.current) clearInterval(animRef.current);
            if (flowRef.current) clearTimeout(flowRef.current);
            return;
          }
          setLiveStream(true); void runEncode(true);
        }} className="rounded border border-cyan-700 px-3 py-1.5 text-cyan-300 disabled:opacity-50">
          {liveStream ? "Stop live Mac telemetry flow" : "Start live Mac telemetry flow"}
        </button>
        <p>One fresh OS observation per click, or every 30 seconds while flow is enabled and this page stays open, with one browser operation at a time. Requires a verified local Mac super-admin and loopback field services; no Pi sensor claim. Stop cancels browser work and discards late results, but does not prove an already-dispatched server action stopped.</p>
        <p role="status">Live flow: {liveStream ? "sampling enabled" : "stopped"} · Verified live roundtrips this session: {verifiedRuns} · Last verified response: {lastVerifiedAt ?? "none"}. Timestamp is browser receipt time, not sensor freshness. PCM acceptance remains unverified.</p>
      </div>
      <div className="flex gap-2 flex-wrap">
        {SAMPLE_PAYLOADS.map((p, i) => (
          <button
            key={i}
            onClick={() => pickPayload(i)}
            className={
              "text-[10px] font-mono px-2.5 py-1.5 rounded border transition-colors " +
              (payloadIdx === i
                ? "border-cyan-600/60 bg-cyan-900/30 text-cyan-300"
                : "border-slate-700/60 text-slate-500 hover:text-slate-300 bg-slate-900/50")
            }
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Input */}
      <textarea
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          setEncResult(null);
          setDecResult(null);
          setBarWidth(0);
        }}
        rows={3}
        className="w-full rounded-lg bg-[#030810] border border-slate-800/80 text-[11px] font-mono text-slate-300 px-3 py-2.5 resize-none focus:outline-none focus:border-cyan-700/60 placeholder:text-slate-700 transition-colors"
        placeholder="Paste payload to compress…"
        spellCheck={false}
      />

      {/* Pipeline visualizer */}
      <div className="flex items-center justify-between gap-3 px-3 py-3 rounded-xl bg-[#030810] border border-slate-800/80">
        {/* Encoder node */}
        <div className="flex flex-col items-center gap-2 min-w-[72px]">
          <motion.div
            key="encode-result"
            animate={flowActive ? { boxShadow: ["0 0 0px #06b6d4", "0 0 12px #06b6d4", "0 0 0px #06b6d4"] } : {}}
            transition={{ duration: 0.8, repeat: flowActive ? Infinity : 0 }}
            className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center"
          >
            <Zap className="w-5 h-5 text-cyan-400" />
          </motion.div>
          <span className="text-[9px] text-slate-500 font-mono tracking-widest">ENCODER</span>
          <AnimatedBytes active={flowActive} />
        </div>

        {/* Flow arrows */}
        <div className="flex-1 flex flex-col items-center gap-2">
          <FlowArrow active={flowActive} />
          {encResult?.ok && encResult.ratio !== undefined && (
            <div className="w-full px-2">
              <div className="flex justify-between text-[10px] font-mono text-slate-500 mb-1.5">
                <span>{encResult.originalBytes}B → {encResult.compressedBytes}B</span>
                <span className="text-cyan-400 font-bold">{compressionPct}% saved</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                <motion.div
                  className="h-full rounded-full bg-cyan-500"
                  style={{ width: `${barWidth}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Decoder node */}
        <div className="flex flex-col items-center gap-2 min-w-[72px]">
          <motion.div
            key="decode-result"
            animate={decoding ? { boxShadow: ["0 0 0px #34d399", "0 0 12px #34d399", "0 0 0px #34d399"] } : {}}
            transition={{ duration: 0.8, repeat: decoding ? Infinity : 0 }}
            className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center"
          >
            <RefreshCw className={`w-5 h-5 text-emerald-400 ${decoding ? "animate-spin" : ""}`} />
          </motion.div>
          <span className="text-[9px] text-slate-500 font-mono tracking-widest">DECODER</span>
          <AnimatedBytes active={decoding} />
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-3">
        <button
          onClick={() => void runEncode(false)}
          disabled={encoding || !input.trim()}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-[11px] uppercase tracking-wider font-bold bg-cyan-900/40 border border-cyan-700/50 hover:bg-cyan-900/70 hover:border-cyan-600 disabled:opacity-40 disabled:cursor-not-allowed text-cyan-400 transition-all"
        >
          {encoding ? (
            <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Encoding…</>
          ) : (
            <><Zap className="w-3.5 h-3.5" /> Encode Payload</>
          )}
        </button>

        <button
          onClick={runDecode}
          disabled={decoding || !encResult?.compressed}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-[11px] uppercase tracking-wider font-bold bg-emerald-900/30 border border-emerald-800/50 hover:bg-emerald-900/60 hover:border-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-400 transition-all"
        >
          {decoding ? (
            <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Decoding…</>
          ) : (
            <><ArrowRight className="w-3.5 h-3.5" /> Verify Integrity</>
          )}
        </button>
      </div>

      {/* Results */}
      <AnimatePresence>
        {encResult && (
          <motion.div
            key="encode-observation"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`rounded-lg border px-4 py-3 text-[10px] font-mono space-y-1.5 ${
              encResult.ok
                ? "border-cyan-800/50 bg-cyan-950/20"
                : "border-red-800/50 bg-red-950/20"
            }`}
          >
            {encResult.ok ? (
              <>
                <div className="flex items-center gap-2 text-cyan-400 font-bold text-[11px] mb-1">
                  <CheckCircle2 className="w-4 h-4" />
                  Encode success · {compressionPct}% net payload savings
                </div>
                <div className="text-slate-400">
                  <span className="text-slate-500">Operation Mode:</span>{" "}
                  <span className="text-cyan-300">{encResult.mode ?? "Lossless"}</span>
                </div>
                {encResult.codebookArtifactDigest && (
                  <div className="text-slate-400">
                    <span className="text-slate-500">Artifact Bound:</span>{" "}
                    <span className="text-amber-400/80">{encResult.codebookArtifactDigest.slice(0, 16)}...</span>
                  </div>
                )}
                <div className="text-slate-400">
                    <span className="text-slate-500">Encoder reference (not acceptance):</span>{" "}
                    <span className="text-cyan-400/80">{encResult.receipt?.sourceReceiptId ?? encResult.receiptId ?? encResult.blockId ?? "Not returned"}</span>
                </div>
                {encResult.roundtrip && <div className="break-all text-slate-400">
                  <p>Input SHA-256: {encResult.roundtrip.inputSha256}</p>
                  <p>Payload SHA-256: {encResult.roundtrip.payloadSha256}</p>
                  <p>Restored SHA-256: {encResult.roundtrip.restoredSha256}</p>
                  <p>Decoder reference: {encResult.decoderReceipt?.sourceReceiptId ?? "Not returned"}</p>
                  <p>Receipt mirror: encoder {encResult.telemetryMirror?.state ?? "not configured"}; decoder {encResult.decoderMirror?.state ?? "not configured"}.</p>
                  <p>Legacy GCQ transports original blocks; net savings include that payload. Digest observations are not signed VeriGate acceptance.</p>
                </div>}
                <div className="text-slate-500 truncate mt-2 pt-2 border-t border-cyan-900/30">
                  {encResult.compressed?.slice(0, 64)}…
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-red-400 text-[11px]">
                <AlertTriangle className="w-4 h-4" />
                {encResult.error?.includes("503")
                  ? "Codec unavailable in current network context."
                  : encResult.error}
              </div>
            )}
          </motion.div>
        )}

        {decResult && (
          <motion.div
            key="decode-observation"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`rounded-lg border px-4 py-3 text-[10px] font-mono space-y-1.5 ${
              decResult.ok
                ? "border-emerald-800/50 bg-emerald-950/20"
                : "border-red-800/50 bg-red-950/20"
            }`}
          >
            {decResult.ok ? (
              <>
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-[11px] mb-1">
                  <CheckCircle2 className="w-4 h-4" />
                  Round-trip verified
                </div>
                {decResult.serverVerified || (encodedInput !== null && decResult.data === encodedInput) ? (
                  <div className="text-emerald-500/80">✓ Decoded output matches original input exactly</div>
                ) : (
                  <div className="text-amber-400">⚠ Output differs from original (lossy boundary applied)</div>
                )}
                <div className="text-slate-400 mt-2">
                  <span className="text-slate-500">Receipt Trace:</span> {decResult.receiptId ?? "Linked"}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-red-400 text-[11px]">
                <AlertTriangle className="w-4 h-4" />
                {decResult.error}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {encResult && !encResult.ok && profile === "field" && lastSource === "manual" && (
        <button type="button" disabled={encoding || decoding} onClick={() => {
          setProfile("nc2"); setEncResult(null); setDecResult(null); setEncodedInput(null);
        }} className="rounded border border-cyan-700 px-3 py-1.5 text-xs text-cyan-300">
          Use API-host NC2 for manual payload
        </button>
      )}

      <NucleusLiveRuns runs={liveRuns} />
      <NucleusFailureReports reports={failureReports.reports} loadError={failureReports.loadError}
        lastLive={liveRuns.find(run => run.outcome === "VERIFIED_ROUNDTRIP")} />

      {/* Footer links */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-800/60">
        <span className="text-[9px] font-mono text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
          <ShieldAlert className="w-3 h-3 text-slate-600" /> Evaluation bounds enforced
        </span>
        <a
          href={resolveHubUrl("/guardianposse-grid/nucleus-codec")}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] font-mono font-medium text-cyan-500/70 hover:text-cyan-400 transition-colors flex items-center gap-1"
        >
          <BookOpen className="w-3 h-3" /> Codebook Lab
        </a>
      </div>
    </div>
  );
}
