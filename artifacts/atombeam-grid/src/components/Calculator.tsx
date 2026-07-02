import { useState, useMemo, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Info } from 'lucide-react';
import { useActiveVertical } from '@/hooks/use-active-vertical';

export function Calculator() {
  const { vertical } = useActiveVertical();
  const [deviceCount, setDeviceCount] = useState<number>(vertical.defaultDeviceCount);
  const [deviceTypeId, setDeviceTypeId] = useState<string>(vertical.defaultDeviceId);
  const [networkId, setNetworkId] = useState<string>(vertical.defaultNetworkId);

  useEffect(() => {
    setDeviceCount(vertical.defaultDeviceCount);
    setDeviceTypeId(vertical.defaultDeviceId);
    setNetworkId(vertical.defaultNetworkId);
  }, [vertical.id]);

  const activeDevice = vertical.devices.find(d => d.id === deviceTypeId) ?? vertical.devices[0];
  const activeNetwork = vertical.networks.find(n => n.id === networkId) ?? vertical.networks[0];

  const sliderMax = Math.max(activeDevice ? vertical.defaultDeviceCount * 50 : 100000, 5000);

  const results = useMemo(() => {
    const bytesPerMonthPerDevice = activeDevice.payload * activeDevice.hz * 60 * 60 * 24 * 30;
    const mbPerMonthPerDevice = bytesPerMonthPerDevice / (1024 * 1024);

    const totalMbRaw = mbPerMonthPerDevice * deviceCount;
    const totalMbCompacted = totalMbRaw / activeDevice.compaction;

    const costRaw = totalMbRaw * activeNetwork.costPerMB;
    const costCompacted = totalMbCompacted * activeNetwork.costPerMB;

    const monthlySavings = costRaw - costCompacted;
    const yearlySavings = monthlySavings * 12;
    const bandwidthReclaimed = totalMbRaw > 0 ? ((totalMbRaw - totalMbCompacted) / totalMbRaw) * 100 : 0;

    return { totalMbRaw, totalMbCompacted, costRaw, costCompacted, monthlySavings, yearlySavings, bandwidthReclaimed };
  }, [deviceCount, activeDevice, activeNetwork]);

  const formatCurrency = (val: number) => {
    if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
    if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}k`;
    return `$${val.toFixed(2)}`;
  };

  const formatData = (val: number) => {
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)} TB`;
    if (val >= 1_000) return `${(val / 1_000).toFixed(1)} GB`;
    if (val >= 1) return `${val.toFixed(1)} MB`;
    return `${(val * 1024).toFixed(1)} KB`;
  };

  const hzLabel = activeDevice.hz < 1
    ? `1 msg / ${Math.round(1 / activeDevice.hz)}s`
    : `${activeDevice.hz} Hz`;

  return (
    <section className="py-24 bg-background scroll-mt-20" id="calculator">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="mb-16">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">{vertical.shortName}</div>
          <h2 className="text-3xl md:text-5xl font-bold mb-4">{vertical.calculatorTitle}</h2>
          <p className="text-muted-foreground text-lg max-w-2xl">{vertical.calculatorSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 flex flex-col gap-8">
            <div className="space-y-4">
              <label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-2">
                Number of Devices
                <span className="text-primary font-bold" data-testid="device-count-value">{deviceCount.toLocaleString()}</span>
              </label>
              <Slider
                value={[deviceCount]}
                onValueChange={(v) => setDeviceCount(v[0])}
                min={10}
                max={sliderMax}
                step={Math.max(1, Math.round(sliderMax / 5000))}
                className="[&>[role=slider]]:border-primary"
              />
            </div>

            <div className="space-y-4">
              <label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono">Telemetry Profile</label>
              <div className="grid grid-cols-2 gap-2">
                {vertical.devices.map(d => (
                  <button
                    key={d.id}
                    onClick={() => setDeviceTypeId(d.id)}
                    title={d.note}
                    data-testid={`device-profile-${d.id}`}
                    className={`p-3 text-left rounded-md text-sm transition-colors border ${
                      deviceTypeId === d.id
                        ? 'bg-primary/10 border-primary text-primary font-medium shadow-[0_0_15px_rgba(0,229,255,0.1)]'
                        : 'bg-card border-border hover:border-primary/50 text-foreground'
                    }`}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono">Network / Backhaul</label>
              <div className="flex flex-col gap-2">
                {vertical.networks.map(n => (
                  <button
                    key={n.id}
                    onClick={() => setNetworkId(n.id)}
                    data-testid={`network-${n.id}`}
                    className={`p-3 text-left rounded-md text-sm transition-colors border flex justify-between ${
                      networkId === n.id
                        ? 'bg-primary/10 border-primary text-primary font-medium shadow-[0_0_15px_rgba(0,229,255,0.1)]'
                        : 'bg-card border-border hover:border-primary/50 text-foreground'
                    }`}
                  >
                    <span>{n.name}</span>
                    <span className={`font-mono ${networkId === n.id ? 'text-primary' : 'text-foreground/80'}`}>
                      {n.displayRate ?? `$${n.costPerMB.toFixed(2)}/MB`}
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-2 flex items-start gap-2 bg-card p-3 rounded border border-border/50">
                <Info className="w-4 h-4 text-primary shrink-0" />
                Tariffs are illustrative benchmarks. Math assumes {activeDevice.payload}B payload at {hzLabel} 24/7. Compaction estimate: {activeDevice.compaction}× ({vertical.benchmark === 'pending-validation' ? 'pending benchmark validation' : vertical.benchmark.replace('-', ' ')}).
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <Card className="border-border bg-card/40 backdrop-blur">
              <CardHeader className="border-b border-border/50 pb-6">
                <CardTitle className="text-2xl font-normal">Monthly Projection · {vertical.shortName}</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="grid grid-cols-2 divide-x divide-border/50 border-b border-border/50">
                  <div className="p-8">
                    <div className="text-sm text-muted-foreground font-mono mb-2 uppercase tracking-wide">Raw Bandwidth</div>
                    <div className="text-3xl font-mono mb-1" data-testid="raw-bandwidth">{formatData(results.totalMbRaw)}</div>
                    <div className="text-sm text-foreground/80 font-mono">{formatCurrency(results.costRaw)} / mo</div>
                  </div>
                  <div className="p-8 bg-primary/5">
                    <div className="text-sm text-primary font-mono mb-2 uppercase tracking-wide">Compacted (NeurPac)</div>
                    <div className="text-3xl font-mono text-primary mb-1" data-testid="compacted-bandwidth">{formatData(results.totalMbCompacted)}</div>
                    <div className="text-sm text-primary/80 font-mono">{formatCurrency(results.costCompacted)} / mo</div>
                  </div>
                </div>

                <div className="p-8 flex flex-col md:flex-row justify-between items-center gap-6">
                  <div>
                    <div className="text-sm text-muted-foreground font-mono mb-2 uppercase tracking-wide">Est. Annual Opex Savings</div>
                    <div className="text-5xl font-bold tracking-tight text-primary" data-testid="annual-savings">
                      {formatCurrency(results.yearlySavings)}
                    </div>
                  </div>

                  <div className="inline-flex items-center justify-center rounded-full bg-primary/10 border border-primary/20 px-4 py-1.5">
                    <span className="text-primary font-mono font-medium">{results.bandwidthReclaimed.toFixed(1)}% Bandwidth Reclaimed</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {vertical.benchmark === 'pending-validation' && (
              <div className="mt-4 rounded-md border border-border bg-card/50 p-3 text-xs text-muted-foreground font-mono">
                Figures are mathematical estimates from payload profiles. Production reduction is benchmarked per deployment.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
