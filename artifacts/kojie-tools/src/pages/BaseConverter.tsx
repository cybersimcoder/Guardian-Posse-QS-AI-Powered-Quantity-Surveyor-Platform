import { useState, useMemo } from "react";
import { Binary, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type InputBase = "dec" | "bin" | "hex" | "oct";

export default function BaseConverter() {
  const [inputBase, setInputBase] = useCalcParams<InputBase>("base", "dec");
  const [value, setValue] = useCalcParams("value", "255");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    try {
      const radix = inputBase === "dec" ? 10 : inputBase === "bin" ? 2 : inputBase === "hex" ? 16 : 8;
      const n = parseInt(value.replace(/\s/g, ""), radix);
      if (isNaN(n) || n < 0) return null;
      const dec = n;
      const bin = n.toString(2);
      const hex = n.toString(16).toUpperCase();
      const oct = n.toString(8);
      const ascii = n >= 32 && n <= 126 ? String.fromCharCode(n) : n <= 31 ? `CTRL (${n})` : "non-printable";
      const groups4 = bin.padStart(Math.ceil(bin.length / 4) * 4, "0").match(/.{4}/g)?.join(" ") ?? bin;
      const groups8 = bin.padStart(Math.ceil(bin.length / 8) * 8, "0").match(/.{8}/g)?.join(" ") ?? bin;
      return { dec, bin, hex, oct, ascii, groups4, groups8, bitLen: bin.length };
    } catch {
      return null;
    }
  }, [value, inputBase]);

  const placeholder = inputBase === "dec" ? "255" : inputBase === "bin" ? "11111111" : inputBase === "hex" ? "FF" : "377";

  return (
    <>
      <SiteMeta
        title="Binary Hex Decimal Octal Converter | Number Base Converter — Kojie Tools"
        description="Convert between binary, hexadecimal, decimal, and octal number systems instantly. Also shows ASCII character, bit grouping (nibbles and bytes), and bit length."
        canonical={`https://kojie.works${BASE_URL}/base-converter`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Computer Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Number Base Converter</h1>
          <p className="text-muted-foreground mt-2">Instantly convert between binary, decimal, hexadecimal, and octal. Shows ASCII character and bit-grouped binary for PLC register and memory work.</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {([
            { key: "dec", label: "Decimal (Base 10)" },
            { key: "bin", label: "Binary (Base 2)" },
            { key: "hex", label: "Hex (Base 16)" },
            { key: "oct", label: "Octal (Base 8)" },
          ] as { key: InputBase; label: string }[]).map(({ key, label }) => (
            <button key={key} onClick={() => { setInputBase(key); setValue(""); }} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${inputBase === key ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{label}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Input</p>
          <div>
            <label className="text-sm font-semibold text-foreground">
              {inputBase === "dec" ? "Decimal value" : inputBase === "bin" ? "Binary value (0s and 1s)" : inputBase === "hex" ? "Hexadecimal value (0–9, A–F)" : "Octal value (0–7)"}
            </label>
            <input
              type="text"
              value={value}
              onChange={e => setValue(e.target.value.toUpperCase())}
              placeholder={placeholder}
              className="w-full rounded-xl border border-border bg-background px-3 py-3 text-lg font-mono mt-2 tracking-wider"
            />
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Conversions</p>
            <div className="space-y-3">
              {[
                { label: "Decimal", value: r.dec.toString(), active: inputBase === "dec" },
                { label: "Binary", value: r.groups8, active: inputBase === "bin" },
                { label: "Hexadecimal", value: `0x${r.hex}`, active: inputBase === "hex" },
                { label: "Octal", value: `0o${r.oct}`, active: inputBase === "oct" },
                { label: "ASCII", value: r.ascii, active: false },
                { label: "Bit Length", value: `${r.bitLen} bits`, active: false },
              ].map(({ label, value, active }) => (
                <div key={label} className={`flex items-center justify-between px-4 py-3 rounded-xl border ${active ? "border-primary/40 bg-primary/5" : "border-border bg-background"}`}>
                  <span className="text-xs text-muted-foreground w-28 shrink-0">{label}</span>
                  <span className={`text-base font-mono font-bold break-all text-right ${active ? "text-primary" : "text-foreground"}`}>{value}</span>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs text-muted-foreground mb-1">Binary (nibble groups)</p>
              <p className="text-sm font-mono text-foreground break-all">{r.groups4}</p>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Number Systems Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p>PLC registers: Modbus holding registers are 16-bit unsigned (0–65535). Modbus input/output coils are 1-bit. Reading a Modbus register in hex then converting to binary reveals individual bit statuses.</p>
              <p>Common hex landmarks: 0xFF = 255 (8-bit max), 0xFFFF = 65535 (16-bit max), 0x7FFF = 32767 (16-bit signed max), 0x8000 = -32768 (16-bit signed min).</p>
              <p>IP addresses: each octet is 8 bits (0–255). 192.168.1.1 = C0.A8.01.01 hex. Subnet masks in binary show the network/host boundary clearly.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
