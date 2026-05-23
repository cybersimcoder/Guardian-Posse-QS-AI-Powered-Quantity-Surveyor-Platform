import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const DEVICE_PROFILES = [
  { id: 'ami', name: 'AMI Smart Meter', payload: 120, cadenceStr: 'every 15 min', hz: 1 / (15 * 60), compaction: 6.0 },
  { id: 'derms', name: 'DERMS Inverter', payload: 280, cadenceStr: 'every 5 s', hz: 0.2, compaction: 4.0 },
  { id: 'scada', name: 'SCADA RTU', payload: 200, cadenceStr: '2 Hz', hz: 2.0, compaction: 5.0 },
  { id: 'pmu', name: 'PMU Synchrophasor', payload: 64, cadenceStr: '60 Hz', hz: 60.0, compaction: 3.5 },
  { id: 'ied', name: 'Substation IED', payload: 450, cadenceStr: '1 Hz', hz: 1.0, compaction: 8.0 },
  { id: 'dist', name: 'Dist. Sensor', payload: 80, cadenceStr: 'every 1 min', hz: 1 / 60, compaction: 5.0 },
];

export function Visualizer() {
  const [activeDevice, setActiveDevice] = useState(DEVICE_PROFILES[3]); // PMU is high hz, good default for movement
  const [packets, setPackets] = useState<{ id: number; raw: number; compacted: number }[]>([]);
  const [stats, setStats] = useState({ totalRaw: 0, totalCompacted: 0, count: 0 });
  const packetIdRef = useRef(0);

  useEffect(() => {
    let intervalId: number;

    // For high hz, cap visual updates to 20hz to avoid overwhelming DOM, but math reflects actual
    const updateRate = Math.min(activeDevice.hz, 20);
    const msPerUpdate = 1000 / updateRate;
    const packetsPerUpdate = Math.max(1, activeDevice.hz / 20);

    intervalId = window.setInterval(() => {
      packetIdRef.current++;
      const packetId = Number(`${Date.now()}${packetIdRef.current % 1000}`);
      
      const rawBytes = activeDevice.payload * packetsPerUpdate;
      const compactedBytes = rawBytes / activeDevice.compaction;

      setStats(prev => ({
        totalRaw: prev.totalRaw + rawBytes,
        totalCompacted: prev.totalCompacted + compactedBytes,
        count: prev.count + packetsPerUpdate
      }));

      setPackets(prev => {
        const next = [...prev, { id: packetId, raw: rawBytes, compacted: compactedBytes }];
        if (next.length > 20) return next.slice(next.length - 20);
        return next;
      });
    }, msPerUpdate);

    return () => clearInterval(intervalId);
  }, [activeDevice]);

  // Reset stats on device change
  useEffect(() => {
    setStats({ totalRaw: 0, totalCompacted: 0, count: 0 });
    setPackets([]);
  }, [activeDevice]);

  const compactionRatio = stats.totalRaw > 0 ? (stats.totalRaw / stats.totalCompacted).toFixed(1) : "0.0";
  const savingsPct = stats.totalRaw > 0 ? ((1 - stats.totalCompacted / stats.totalRaw) * 100).toFixed(1) : "0.0";

  return (
    <section className="py-24 relative overflow-hidden bg-card" id="visualizer">
      <div className="absolute inset-0 bg-grid opacity-20" />
      <div className="container relative z-10 mx-auto px-6 max-w-6xl">
        
        <div className="mb-12">
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Live Telemetry Compaction</h2>
          <p className="text-muted-foreground text-lg max-w-2xl">
            Watch AtomBeam compress structured payloads in real-time. This is not standard compression; 
            it's pattern-recognition replacing repetitive sequences with micro-codewords.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          <div className="lg:col-span-3 flex flex-col gap-2">
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2 font-mono">Select Profile</div>
            {DEVICE_PROFILES.map(d => (
              <button
                key={d.id}
                onClick={() => setActiveDevice(d)}
                className={`text-left px-4 py-3 rounded-md transition-colors border ${
                  activeDevice.id === d.id 
                    ? 'bg-primary/10 border-primary shadow-[0_0_15px_rgba(212,255,0,0.1)]' 
                    : 'bg-background/50 border-border/50 text-muted-foreground hover:bg-muted/50 hover:border-border'
                }`}
              >
                <div className={`text-sm font-medium ${activeDevice.id === d.id ? 'text-primary' : 'text-foreground'}`}>{d.name}</div>
                <div className={`flex justify-between items-center mt-1 text-xs font-mono ${activeDevice.id === d.id ? 'text-primary/80' : 'opacity-80'}`}>
                  <span>{d.payload}B</span>
                  <span>{d.cadenceStr}</span>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-9 bg-background/80 border border-border rounded-xl p-6 md:p-8 backdrop-blur-sm flex flex-col">
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <div className="bg-card/50 p-4 rounded-lg border border-border/50">
                <div className="text-xs text-muted-foreground font-mono mb-1">Target Reduction</div>
                <div className="text-2xl font-bold">{activeDevice.compaction.toFixed(1)}x</div>
              </div>
              <div className="bg-card/50 p-4 rounded-lg border border-border/50">
                <div className="text-xs text-muted-foreground font-mono mb-1">Bandwidth Saved</div>
                <div className="text-2xl font-bold text-primary">{savingsPct}%</div>
              </div>
              <div className="bg-card/50 p-4 rounded-lg border border-border/50">
                <div className="text-xs text-muted-foreground font-mono mb-1">Raw Bytes</div>
                <div className="text-2xl font-mono">{Math.round(stats.totalRaw).toLocaleString()}</div>
              </div>
              <div className="bg-card/50 p-4 rounded-lg border border-border/50">
                <div className="text-xs text-muted-foreground font-mono mb-1">Compacted</div>
                <div className="text-2xl font-mono text-primary">{Math.round(stats.totalCompacted).toLocaleString()}</div>
              </div>
            </div>

            <div className="flex-1 min-h-[300px] border border-border/40 rounded-lg p-6 relative overflow-hidden bg-black/40">
              
              <div className="absolute inset-y-0 left-1/2 w-px bg-border/50 border-dashed" />
              
              <div className="flex justify-between mb-8 font-mono text-xs text-muted-foreground">
                <div className="w-1/2 text-center uppercase">Raw Payload Stream</div>
                <div className="w-1/2 text-center uppercase text-primary">AtomBeam Stream</div>
              </div>

              <div className="relative h-full flex items-end pb-8">
                <AnimatePresence>
                  {packets.map((p, i) => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: -20, scale: 0.8 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="absolute w-full flex justify-between px-8"
                      style={{ bottom: `${i * 12}px` }}
                    >
                      <div className="w-[45%] flex items-center gap-4 opacity-70">
                        <div className="h-2 bg-foreground/20 w-full rounded" />
                        <span className="text-xs font-mono w-16 text-right">{Math.round(p.raw)}B</span>
                      </div>
                      <div className="w-[45%] flex items-center gap-4 flex-row-reverse opacity-90">
                        <div 
                          className="h-2 bg-primary w-full rounded" 
                          style={{ width: `${(p.compacted / p.raw) * 100}%` }} 
                        />
                        <span className="text-xs font-mono w-16 text-left text-primary">{Math.round(p.compacted)}B</span>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
