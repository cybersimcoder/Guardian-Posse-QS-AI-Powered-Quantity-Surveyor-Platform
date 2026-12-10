import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Cpu } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}modbus-rtu-timing`;

function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color ?? "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

const BAUD_RATES = ["1200", "2400", "4800", "9600", "19200", "38400", "57600", "115200"];

export default function ModbusRTUTiming() {
  const [baud,      setBaud]      = useState("9600");
  const [dataBits,  setDataBits]  = useState("8");
  const [parity,    setParity]    = useState("even");
  const [stopBits,  setStopBits]  = useState("1");
  const [registers, setRegisters] = useState("10");
  const [funcCode,  setFuncCode]  = useState("03");
  const [stations,  setStations]  = useState("1");
  const [turnaround,setTurnaround]= useState("5");

  type Result = {
    charTime: number; interFrameGap: number; requestBytes: number; responseBytes: number;
    requestTime: number; responseTime: number; turnaroundMs: number;
    totalCyclePerStation: number; totalScanCycle: number; maxUpdateRate: number;
    utilization: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const b  = parseInt(baud);
    const db = parseInt(dataBits);
    const sb = parseInt(stopBits);
    const par = parity === "none" ? 0 : 1;
    const regs = parseInt(registers);
    const sta  = parseInt(stations);
    const ta   = parseFloat(turnaround) || 0;

    if (!regs || regs < 1 || regs > 125) { setError("Register count must be 1–125 (Modbus limit per request)."); return; }
    if (!sta  || sta < 1)                  { setError("Station count must be ≥ 1."); return; }

    const bitsPerChar = 1 + db + par + sb; // start + data + parity + stop
    const charTime    = bitsPerChar / b * 1000; // ms per character

    // Inter-frame gap: 3.5 character times
    const interFrameGap = 3.5 * charTime;

    // Request frame: Address(1) + Function(1) + Start Addr(2) + Qty(2) + CRC(2) = 8 bytes
    const requestBytes = 8;
    // Response frame: Address(1) + Function(1) + Byte Count(1) + Data(regs×2) + CRC(2)
    const responseBytes = 5 + regs * 2;

    const requestTime  = requestBytes  * charTime;
    const responseTime = responseBytes * charTime;
    const turnaroundMs = ta; // ms

    const totalCyclePerStation = interFrameGap + requestTime + turnaroundMs + interFrameGap + responseTime + interFrameGap;
    const totalScanCycle       = sta * totalCyclePerStation;
    const maxUpdateRate        = 1000 / totalScanCycle; // Hz
    const utilization          = (requestTime + responseTime) / totalScanCycle * 100;

    setResult({ charTime, interFrameGap, requestBytes, responseBytes, requestTime, responseTime, turnaroundMs, totalCyclePerStation, totalScanCycle, maxUpdateRate, utilization });
  }

  return (
    <>
      <SiteMeta
        title="Modbus RTU Timing Calculator — Scan Cycle, Polling Rate, Message Time"
        description="Calculate Modbus RTU message time, polling cycle, and max scan rate from baud rate, register count, and station count. Licensed SCADA engineering tool."
        keywords="Modbus RTU timing calculator, Modbus polling rate, scan cycle time, SCADA, baud rate, register count"
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Modbus RTU Timing Calculator", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-sky-400/10 text-sky-400 border border-sky-400/20 shrink-0">
            <Cpu className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Modbus RTU Timing Calculator</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-sky-400/10 text-sky-400 border-sky-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm">Calculates per-message time, total scan cycle, and maximum polling rate for a Modbus RTU serial network. Required for SCADA tag budget planning and serial link sizing.</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-3">Serial Port Configuration</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Baud Rate</Label>
              <Select value={baud} onValueChange={setBaud}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{BAUD_RATES.map(b => <SelectItem key={b} value={b}>{b} baud</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Parity</Label>
              <Select value={parity} onValueChange={setParity}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (N)</SelectItem>
                  <SelectItem value="even">Even (E) — Modbus default</SelectItem>
                  <SelectItem value="odd">Odd (O)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Stop Bits</Label>
              <Select value={stopBits} onValueChange={setStopBits}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 stop bit (with parity)</SelectItem>
                  <SelectItem value="2">2 stop bits (no parity)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Function Code</Label>
              <Select value={funcCode} onValueChange={setFuncCode}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="01">FC01 — Read Coils</SelectItem>
                  <SelectItem value="02">FC02 — Read Discrete Inputs</SelectItem>
                  <SelectItem value="03">FC03 — Read Holding Registers</SelectItem>
                  <SelectItem value="04">FC04 — Read Input Registers</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Registers / Coils per Request</Label>
              <Input value={registers} onChange={e => setRegisters(e.target.value)} placeholder="e.g. 10 (max 125)" />
              <p className="text-xs text-muted-foreground">Modbus limit: 125 holding registers or 2000 coils per PDU</p>
            </div>
            <div className="space-y-1.5">
              <Label>Number of Slave Stations</Label>
              <Input value={stations} onChange={e => setStations(e.target.value)} placeholder="e.g. 5" />
            </div>
            <div className="space-y-1.5">
              <Label>Slave Turnaround Time (ms)</Label>
              <Input value={turnaround} onChange={e => setTurnaround(e.target.value)} placeholder="e.g. 5 ms" />
              <p className="text-xs text-muted-foreground">Processing delay before slave starts transmitting response</p>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-sky-500 hover:bg-sky-400 text-black font-bold">
            Calculate Scan Timing
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Stat label="Total Scan Cycle" value={`${result.totalScanCycle.toFixed(1)} ms`} color="text-sky-400" />
              <Stat label="Max Polling Rate" value={`${result.maxUpdateRate.toFixed(2)} Hz`} sub={`${(1/result.maxUpdateRate).toFixed(2)} sec/scan`} color={result.maxUpdateRate >= 1 ? "text-emerald-400" : "text-yellow-400"} />
              <Stat label="Bus Utilization" value={`${result.utilization.toFixed(1)}%`} color={result.utilization < 70 ? "text-emerald-400" : "text-red-400"} />
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Message Timing Breakdown</p>
              {[
                { label: "Character time",                       value: `${result.charTime.toFixed(3)} ms/char`, note: `${1 + parseInt(dataBits) + (parity !== "none" ? 1 : 0) + parseInt(stopBits)} bits ÷ ${baud} baud` },
                { label: "Inter-frame gap (3.5 char times)",     value: `${result.interFrameGap.toFixed(3)} ms`,  note: "Modbus spec §2.5.1.1 — silence between frames" },
                { label: "Request frame",                        value: `${result.requestBytes} bytes → ${result.requestTime.toFixed(2)} ms`, note: "Addr+FC+Start+Qty+CRC = 8 bytes" },
                { label: "Slave turnaround delay",               value: `${result.turnaroundMs.toFixed(1)} ms`,   note: "Slave processing before response TX" },
                { label: "Response frame",                       value: `${result.responseBytes} bytes → ${result.responseTime.toFixed(2)} ms`, note: `Addr+FC+ByteCount+${registers}×2 data+CRC` },
                { label: "Cycle per station",                    value: `${result.totalCyclePerStation.toFixed(2)} ms`, note: "IFG + req + TA + IFG + resp + IFG" },
                { label: `Total scan (${stations} stations)`,    value: `${result.totalScanCycle.toFixed(2)} ms`,  note: `${stations} × ${result.totalCyclePerStation.toFixed(2)} ms` },
              ].map(r => (
                <div key={r.label} className="flex justify-between items-start text-xs py-1.5 border-b border-border/40 last:border-0 gap-4">
                  <div><p className="font-semibold text-foreground">{r.label}</p><p className="text-muted-foreground/70">{r.note}</p></div>
                  <span className="font-mono font-bold text-sm shrink-0">{r.value}</span>
                </div>
              ))}
            </div>

            {parseInt(stations) > 1 && (
              <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Update Rate vs. Register Count @ {baud} baud</p>
                {[5, 10, 20, 50, 100, 125].map(n => {
                  const reqT = 8 * result.charTime;
                  const resT = (5 + n * 2) * result.charTime;
                  const cycSta = result.interFrameGap + reqT + result.turnaroundMs + result.interFrameGap + resT + result.interFrameGap;
                  const scan = parseInt(stations) * cycSta;
                  const rate = 1000 / scan;
                  return (
                    <div key={n} className="flex justify-between text-xs py-0.5 border-b border-border/30 last:border-0">
                      <span className="text-muted-foreground">{n} registers / station</span>
                      <span className="font-mono">{scan.toFixed(1)} ms scan</span>
                      <span className={`font-mono font-semibold ${rate >= 1 ? "text-emerald-400" : "text-yellow-400"}`}>{rate.toFixed(2)} Hz</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="p-4 bg-sky-400/5 border border-sky-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-sky-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>Modbus Application Protocol Specification V1.1b3 §2.5.1. Inter-frame gap = 3.5 character times (silence). Default framing: 8E1 (8 data, even parity, 1 stop). At baud rates ≥ 19200, minimum inter-frame gap is fixed at 1.75 ms per spec. Bus utilization &gt; 70% increases timeout risk — add stations or split across separate COM ports.</p>
            </div>
            <SaveToProject
              tool="modbus-rtu-timing"
              toolLabel="Modbus RTU Timing Calculator"
              inputs={{ baud, dataBits, parity, stopBits, registers, funcCode, stations, turnaround }}
              outputs={{ totalScanCycle_ms: +result.totalScanCycle.toFixed(3), maxUpdateRate_Hz: +result.maxUpdateRate.toFixed(3), utilization_pct: +result.utilization.toFixed(2) }}
              resultSummary={`${baud} baud · ${stations} station(s) · ${result.totalScanCycle.toFixed(1)} ms scan`}
            />
          </div>
        )}
      </div>
    </>
  );
}
