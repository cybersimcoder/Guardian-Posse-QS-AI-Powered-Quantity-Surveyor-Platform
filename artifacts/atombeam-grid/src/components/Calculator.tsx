import { useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const DEVICES = [
  { id: 'ami', name: 'AMI Smart Meter', payload: 120, hz: 1 / (15 * 60), compaction: 6.0 },
  { id: 'derms', name: 'DERMS Inverter', payload: 280, hz: 0.2, compaction: 4.0 },
  { id: 'scada', name: 'SCADA RTU', payload: 200, hz: 2.0, compaction: 5.0 },
  { id: 'pmu', name: 'PMU Synchrophasor', payload: 64, hz: 60.0, compaction: 3.5 },
  { id: 'ied', name: 'Substation IED', payload: 450, hz: 1.0, compaction: 8.0 },
  { id: 'dist', name: 'Dist. Sensor', payload: 80, hz: 1 / 60, compaction: 5.0 },
];

const NETWORKS = [
  { id: 'cellular_m', name: 'Cellular LTE-M / NB-IoT', costPerMB: 2.50, unit: 'MB' },
  { id: 'cellular_cat1', name: 'Cellular LTE Cat-1', costPerMB: 0.80, unit: 'MB' },
  { id: 'satellite', name: 'Satellite SBD (Iridium)', costPerMB: 1.10 * 1024, unit: 'MB' }, // $1.10/KB -> $1126.40/MB
  { id: 'private_lte', name: 'Private LTE / CBRS (Amortized)', costPerMB: 0.15, unit: 'MB' },
];

export function Calculator() {
  const [deviceCount, setDeviceCount] = useState(10000);
  const [deviceTypeId, setDeviceTypeId] = useState('ami');
  const [networkId, setNetworkId] = useState('cellular_m');

  const activeDevice = DEVICES.find(d => d.id === deviceTypeId)!;
  const activeNetwork = NETWORKS.find(n => n.id === networkId)!;

  const results = useMemo(() => {
    // Math:
    // bytes per month per device = payload * hz * 60 * 60 * 24 * 30
    const bytesPerMonthPerDevice = activeDevice.payload * activeDevice.hz * 60 * 60 * 24 * 30;
    const mbPerMonthPerDevice = bytesPerMonthPerDevice / (1024 * 1024);
    
    const totalMbRaw = mbPerMonthPerDevice * deviceCount;
    const totalMbCompacted = totalMbRaw / activeDevice.compaction;
    
    const costRaw = totalMbRaw * activeNetwork.costPerMB;
    const costCompacted = totalMbCompacted * activeNetwork.costPerMB;
    
    const monthlySavings = costRaw - costCompacted;
    const yearlySavings = monthlySavings * 12;
    const bandwidthReclaimed = ((totalMbRaw - totalMbCompacted) / totalMbRaw) * 100;

    return {
      totalMbRaw,
      totalMbCompacted,
      costRaw,
      costCompacted,
      monthlySavings,
      yearlySavings,
      bandwidthReclaimed
    };
  }, [deviceCount, activeDevice, activeNetwork]);

  const formatCurrency = (val: number) => {
    if (val >= 1000000) return `$${(val / 1000000).toFixed(2)}M`;
    if (val >= 1000) return `$${(val / 1000).toFixed(1)}k`;
    return `$${val.toFixed(2)}`;
  };

  const formatData = (val: number) => {
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)} TB`;
    if (val >= 1000) return `${(val / 1000).toFixed(1)} GB`;
    return `${val.toFixed(1)} MB`;
  };

  return (
    <section className="py-24 bg-background" id="calculator">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="mb-16">
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Backhaul ROI Calculator</h2>
          <p className="text-muted-foreground text-lg max-w-2xl">
            See the fiscal impact of compaction on your grid network.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          
          <div className="lg:col-span-5 flex flex-col gap-8">
            <div className="space-y-4">
              <label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-2">
                Number of Devices
                <span className="text-primary font-bold">{deviceCount.toLocaleString()}</span>
              </label>
              <Slider 
                value={[deviceCount]} 
                onValueChange={(v) => setDeviceCount(v[0])}
                min={100}
                max={500000}
                step={100}
                className="[&>[role=slider]]:border-primary"
              />
            </div>

            <div className="space-y-4">
              <label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono">Device Profile</label>
              <div className="grid grid-cols-2 gap-2">
                {DEVICES.map(d => (
                  <button
                    key={d.id}
                    onClick={() => setDeviceTypeId(d.id)}
                    className={`p-3 text-left rounded-md text-sm transition-colors border ${
                      deviceTypeId === d.id
                        ? 'bg-primary/10 border-primary text-primary font-medium shadow-[0_0_15px_rgba(212,255,0,0.1)]'
                        : 'bg-card border-border hover:border-primary/50 text-foreground'
                    }`}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono">Backhaul Tariff</label>
              <div className="flex flex-col gap-2">
                {NETWORKS.map(n => (
                  <button
                    key={n.id}
                    onClick={() => setNetworkId(n.id)}
                    className={`p-3 text-left rounded-md text-sm transition-colors border flex justify-between ${
                      networkId === n.id
                        ? 'bg-primary/10 border-primary text-primary font-medium shadow-[0_0_15px_rgba(212,255,0,0.1)]'
                        : 'bg-card border-border hover:border-primary/50 text-foreground'
                    }`}
                  >
                    <span>{n.name}</span>
                    <span className={`font-mono ${networkId === n.id ? 'text-primary' : 'text-foreground/80'}`}>
                      {n.id === 'satellite' ? '$1.10/KB' : `$${n.costPerMB.toFixed(2)}/MB`}
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-2 flex items-start gap-2 bg-card p-3 rounded border border-border/50">
                <Info className="w-4 h-4 text-primary shrink-0" />
                Tariffs are illustrative benchmarks. Math assumes {activeDevice.payload}B payload at {activeDevice.hz < 1 ? `1/${Math.round(1/activeDevice.hz)}Hz` : `${activeDevice.hz}Hz`} 24/7.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <Card className="border-border bg-card/40 backdrop-blur">
              <CardHeader className="border-b border-border/50 pb-6">
                <CardTitle className="text-2xl font-normal">Monthly Projection</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                
                <div className="grid grid-cols-2 divide-x divide-border/50 border-b border-border/50">
                  <div className="p-8">
                    <div className="text-sm text-muted-foreground font-mono mb-2 uppercase tracking-wide">Raw Bandwidth</div>
                    <div className="text-3xl font-mono mb-1">{formatData(results.totalMbRaw)}</div>
                    <div className="text-sm text-foreground/80 font-mono">{formatCurrency(results.costRaw)} / mo</div>
                  </div>
                  <div className="p-8 bg-primary/5">
                    <div className="text-sm text-primary font-mono mb-2 uppercase tracking-wide">Compacted (AtomBeam)</div>
                    <div className="text-3xl font-mono text-primary mb-1">{formatData(results.totalMbCompacted)}</div>
                    <div className="text-sm text-primary/80 font-mono">{formatCurrency(results.costCompacted)} / mo</div>
                  </div>
                </div>

                <div className="p-8 flex flex-col md:flex-row justify-between items-center gap-6">
                  <div>
                    <div className="text-sm text-muted-foreground font-mono mb-2 uppercase tracking-wide">Annual Opex Savings</div>
                    <div className="text-5xl font-bold tracking-tight text-primary">
                      {formatCurrency(results.yearlySavings)}
                    </div>
                  </div>
                  
                  <div className="flex flex-col gap-4 items-end">
                    <div className="inline-flex items-center justify-center rounded-full bg-primary/10 border border-primary/20 px-4 py-1.5">
                      <span className="text-primary font-mono font-medium">{results.bandwidthReclaimed.toFixed(1)}% Bandwidth Reclaimed</span>
                    </div>
                    <a 
                      href="https://smartgridintegrations.com/contact" 
                      target="_blank" rel="noreferrer"
                      className="bg-primary text-primary-foreground px-6 py-3 rounded font-medium hover:bg-primary/90 transition-colors w-full md:w-auto text-center"
                    >
                      Talk to SGI Engineering
                    </a>
                  </div>
                </div>

              </CardContent>
            </Card>
          </div>

        </div>
      </div>
    </section>
  );
}
