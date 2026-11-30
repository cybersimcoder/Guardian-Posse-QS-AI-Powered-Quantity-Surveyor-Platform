import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLocation } from "wouter";
import { initChainKey, mintTag, PcmEvent } from "@/lib/pcmChain";

const MAX_EVENTS = 20;

interface PcmChainCtx {
  events: PcmEvent[];
  chainHead: string;
  latestEvent: PcmEvent | null;
  emit: (label: string) => void;
}

const Ctx = createContext<PcmChainCtx>({
  events: [],
  chainHead: "00000000",
  latestEvent: null,
  emit: () => {},
});

export function usePcmChain() {
  return useContext(Ctx);
}

export function PcmChainProvider({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const keyRef = useRef<CryptoKey | null>(null);
  const prevFullTagRef = useRef<string>("0".repeat(64));
  const prevTsRef = useRef<number>(Date.now());
  const [events, setEvents] = useState<PcmEvent[]>([]);
  const [chainHead, setChainHead] = useState("00000000");
  const emitInFlight = useRef(false);

  useEffect(() => {
    initChainKey().then((k) => {
      keyRef.current = k;
    });
  }, []);

  const emit = (label: string) => {
    if (!keyRef.current || emitInFlight.current) return;
    emitInFlight.current = true;
    const ts = Date.now();
    mintTag(keyRef.current, prevFullTagRef.current, label, ts)
      .then(({ tag, fullTag, chainHead: head }) => {
        const delta = ts - prevTsRef.current;
        prevFullTagRef.current = fullTag;
        prevTsRef.current = ts;
        setChainHead(head);
        const ev: PcmEvent = {
          id: Math.random().toString(36).slice(2),
          tag,
          fullTag,
          chainHead: head,
          label,
          timestamp: ts,
          delta,
        };
        setEvents((prev) => [ev, ...prev].slice(0, MAX_EVENTS));
      })
      .finally(() => {
        emitInFlight.current = false;
      });
  };

  useEffect(() => {
    if (!keyRef.current) {
      const tid = setTimeout(() => emit(location || "/"), 300);
      return () => clearTimeout(tid);
    }
    emit(location || "/");
    return undefined;
  }, [location]);

  return (
    <Ctx.Provider
      value={{
        events,
        chainHead,
        latestEvent: events[0] ?? null,
        emit,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
