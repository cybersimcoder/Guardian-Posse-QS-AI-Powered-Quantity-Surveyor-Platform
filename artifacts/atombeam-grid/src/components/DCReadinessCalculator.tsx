import { useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Info, Check, AlertTriangle } from 'lucide-react';

const COLLECTOR_PROFILES = [
  { id: 'small', name: 'Edge POP', syslog: 2_000, snmp: 1_000, mqtt: 500, api: 200 },
  { id: 'medium', name: 'Regional DC', syslog: 25_000, snmp: 10_000, mqtt: 8_000, api: 3_000 },
  { id: 'large', name: 'Hyperscale row', syslog: 120_000, snmp: 40_000, mqtt: 60_000, api: 15_000 },
  { id: 'campus', name: 'Multi-site campus', syslog: 300_000, snmp: 80_000, mqtt: 150_000, api: 40_000 },
];

const APPLIANCE_THROUGHPUT_EPS = 50_000;
const PAIR_WATTS = 700;
const APPLIANCE_U = 1;
const FIBER_PORTS_PER_PAIR = 4;
const RAW_BYTES_PER_EVENT = 480;
const COMPACTION = 4.2;

export function DCReadinessCalculator() {
  const [profileId, setProfileId] = useState('medium');
  const [rackBudget, setRackBudget] = useState(8);
  const [inletTempF, setInletTempF] = useState(75);

  const profile = COLLECTOR_PROFILES.find((p) => p.id === profileId)!;

  const results = useMemo(() => {
    const totalEps = profile.syslog + profile.snmp + profile.mqtt + profile.api;
    const pairsNeeded = Math.max(1, Math.ceil(totalEps / APPLIANCE_THROUGHPUT_EPS));
    const includeTOR = pairsNeeded >= 3;

    const watts = pairsNeeded * PAIR_WATTS + (includeTOR ? 150 : 0);
    const kW = watts / 1000;
    const btuHr = watts * 3.412;
    const tonsCooling = btuHr / 12_000;

    const rackU = pairsNeeded * APPLIANCE_U * 2 + (includeTOR ? 2 : 0);
    const fiberPorts = pairsNeeded * FIBER_PORTS_PER_PAIR;

    const rawGbps = (totalEps * RAW_BYTES_PER_EVENT * 8) / 1e9;
    const compactedGbps = rawGbps / COMPACTION;

    const fitsRack = rackU <= rackBudget;
    const inletOk = inletTempF <= 80;
    const ready = fitsRack && inletOk;

    return {
      totalEps,
      pairsNeeded,
      includeTOR,
      kW,
      btuHr,
      tonsCooling,
      rackU,
      fiberPorts,
      rawGbps,
      compactedGbps,
      fitsRack,
      inletOk,
      ready,
    };
  }, [profile, rackBudget, inletTempF]);

  const fmtNum = (n: number, digits = 1) =>
    n >= 1000 ? `${(n / 1000).toFixed(digits)}k` : n.toFixed(digits);

  return (
    <section className="py-24 bg-card/30 border-y border-border" id="dc-readiness">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="mb-16">
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1 rounded-full border border-primary/30 bg-primary/5">
            <span className="text-[10px] font-mono uppercase tracking-widest text-primary">
              Readiness Layer
            </span>
          </div>
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Data Center Readiness Calculator</h2>
          <p className="text-muted-foreground text-lg max-w-2xl">
            Size the encoder/decoder appliance pairs for your facility. Power, cooling, rack U, and
            fiber-port budget — all in one pass.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 flex flex-col gap-8">
            <div className="space-y-4">
              <label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono">
                Collector Profile
              </label>
              <div className="grid grid-cols-2 gap-2">
                {COLLECTOR_PROFILES.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setProfileId(p.id)}
                    className={`p-3 text-left rounded-md text-sm transition-colors border ${
                      profileId === p.id
                        ? 'bg-primary/10 border-primary text-primary font-medium shadow-[0_0_15px_rgba(0,229,255,0.1)]'
                        : 'bg-card border-border hover:border-primary/50 text-foreground'
                    }`}
                  >
                    <div>{p.name}</div>
                    <div
                      className={`text-[10px] font-mono mt-1 ${
                        profileId === p.id ? 'text-primary/80' : 'text-muted-foreground'
                      }`}
                    >
                      {fmtNum(p.syslog + p.snmp + p.mqtt + p.api, 0)} events/sec
                    </div>
                  </button>
                ))}
              </div>
              <div className="bg-card border border-border/50 rounded p-3 grid grid-cols-4 gap-2 text-[10px] font-mono">
                {[
                  ['Syslog', profile.syslog],
                  ['SNMP', profile.snmp],
                  ['MQTT', profile.mqtt],
                  ['API', profile.api],
                ].map(([label, v]) => (
                  <div key={label as string}>
                    <div className="text-muted-foreground uppercase tracking-widest">{label}</div>
                    <div className="text-foreground mt-1">{(v as number).toLocaleString()}/s</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-2">
                Rack U Budget
                <span className="text-primary font-bold">{rackBudget}U</span>
              </label>
              <Slider
                value={[rackBudget]}
                onValueChange={(v) => setRackBudget(v[0])}
                min={2}
                max={42}
                step={1}
                className="[&>[role=slider]]:border-primary"
              />
            </div>

            <div className="space-y-4">
              <label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-2">
                Cold Aisle Inlet
                <span className="text-primary font-bold">{inletTempF}°F</span>
              </label>
              <Slider
                value={[inletTempF]}
                onValueChange={(v) => setInletTempF(v[0])}
                min={60}
                max={95}
                step={1}
                className="[&>[role=slider]]:border-primary"
              />
              <p className="text-xs text-muted-foreground flex items-start gap-2 bg-card p-3 rounded border border-border/50">
                <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                Appliance spec: 1U, {PAIR_WATTS / 2}W each, ASHRAE A2 (10–35°C / 50–95°F). One
                pair = encoder + decoder. Throughput ~{(APPLIANCE_THROUGHPUT_EPS / 1000).toFixed(0)}
                k events/sec per pair with codebook hot-cached.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <Card className="border-border bg-card/40 backdrop-blur">
              <CardHeader className="border-b border-border/50 pb-6 flex flex-row items-center justify-between">
                <CardTitle className="text-2xl font-normal">Sizing Output</CardTitle>
                <div
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-mono uppercase tracking-wider ${
                    results.ready
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                  }`}
                >
                  {results.ready ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {results.ready ? 'DC-Ready' : 'Review Needed'}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="grid grid-cols-2 divide-x divide-border/50 border-b border-border/50">
                  <div className="p-6">
                    <div className="text-xs text-muted-foreground font-mono mb-2 uppercase tracking-wide">
                      Appliance Pairs
                    </div>
                    <div className="text-3xl font-mono text-primary">{results.pairsNeeded}</div>
                    <div className="text-xs text-foreground/70 font-mono mt-1">
                      {results.pairsNeeded * 2} units · {results.includeTOR ? '+ TOR switch' : 'direct uplink'}
                    </div>
                  </div>
                  <div className="p-6">
                    <div className="text-xs text-muted-foreground font-mono mb-2 uppercase tracking-wide">
                      Rack Footprint
                    </div>
                    <div
                      className={`text-3xl font-mono ${
                        results.fitsRack ? 'text-foreground' : 'text-amber-300'
                      }`}
                    >
                      {results.rackU}U
                    </div>
                    <div className="text-xs text-foreground/70 font-mono mt-1">
                      vs {rackBudget}U budget {results.fitsRack ? '✓' : '✗ exceeds'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 divide-x divide-border/50 border-b border-border/50">
                  <div className="p-6">
                    <div className="text-xs text-muted-foreground font-mono mb-2 uppercase tracking-wide">
                      Steady-state Power
                    </div>
                    <div className="text-3xl font-mono text-foreground">{results.kW.toFixed(2)} kW</div>
                    <div className="text-xs text-foreground/70 font-mono mt-1">
                      single-phase 208V acceptable
                    </div>
                  </div>
                  <div className="p-6 bg-primary/5">
                    <div className="text-xs text-primary font-mono mb-2 uppercase tracking-wide">
                      Cooling Load
                    </div>
                    <div className="text-3xl font-mono text-primary">
                      {fmtNum(results.btuHr, 1)} BTU/hr
                    </div>
                    <div className="text-xs text-primary/80 font-mono mt-1">
                      ≈ {results.tonsCooling.toFixed(2)} tons · inlet {inletTempF}°F{' '}
                      {results.inletOk ? '✓' : '✗ trim required'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 divide-x divide-border/50 border-b border-border/50">
                  <div className="p-6">
                    <div className="text-xs text-muted-foreground font-mono mb-2 uppercase tracking-wide">
                      Fiber Ports
                    </div>
                    <div className="text-3xl font-mono text-foreground">{results.fiberPorts}</div>
                    <div className="text-xs text-foreground/70 font-mono mt-1">
                      LC duplex · upstream + downstream
                    </div>
                  </div>
                  <div className="p-6">
                    <div className="text-xs text-muted-foreground font-mono mb-2 uppercase tracking-wide">
                      Backhaul Saved
                    </div>
                    <div className="text-3xl font-mono text-foreground">
                      {results.rawGbps.toFixed(2)} → <span className="text-primary">{results.compactedGbps.toFixed(2)}</span> Gb/s
                    </div>
                    <div className="text-xs text-foreground/70 font-mono mt-1">
                      {(((results.rawGbps - results.compactedGbps) / results.rawGbps) * 100).toFixed(0)}% off the WAN
                    </div>
                  </div>
                </div>

                <div className="p-6 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
                  {[
                    { q: 'Power', ok: true, v: `${results.kW.toFixed(1)} kW` },
                    { q: 'Cooling', ok: results.inletOk, v: `${results.tonsCooling.toFixed(2)} t` },
                    { q: 'Architecture', ok: results.fitsRack, v: `${results.rackU}U / ${rackBudget}U` },
                    { q: 'BMS', ok: true, v: 'Modbus / BACnet' },
                  ].map((row) => (
                    <div
                      key={row.q}
                      className={`rounded border p-3 ${
                        row.ok
                          ? 'border-primary/30 bg-primary/5'
                          : 'border-amber-400/30 bg-amber-400/5'
                      }`}
                    >
                      <div className="text-muted-foreground uppercase tracking-widest text-[10px]">
                        {row.q}
                      </div>
                      <div
                        className={`mt-1 ${
                          row.ok ? 'text-primary' : 'text-amber-300'
                        } flex items-center gap-1`}
                      >
                        {row.ok ? <Check className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                        {row.v}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}
