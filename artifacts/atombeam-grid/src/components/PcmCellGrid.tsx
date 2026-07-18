import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

const CELL_PX = 42;
const GAP_PX  = 3;
const STEP    = CELL_PX + GAP_PX;

// Atombeam-grid palette: volt, cyan, violet, rose
const STATE_FILL = [
  [255, 255, 255, 0.04],
  [212, 255,   0, 0.30],
  [ 34, 211, 238, 0.30],
  [167, 139, 250, 0.35],
] as const;

const STATE_STROKE = [
  [255, 255, 255, 0.11],
  [212, 255,   0, 0.65],
  [ 34, 211, 238, 0.65],
  [167, 139, 250, 0.70],
] as const;

function rgba([r, g, b, a]: readonly [number, number, number, number]) {
  return `rgba(${r},${g},${b},${a})`;
}

function initGrid(total: number): Uint8Array {
  const arr = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    arr[i] = Math.random() < 0.22 ? (Math.floor(Math.random() * 3) + 1) : 0;
  }
  return arr;
}

export function PcmCellGrid({ opacity = 0.38 }: { opacity?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gridRef   = useRef<Uint8Array | null>(null);
  const rafRef    = useRef<number>(0);
  const lastTick  = useRef<number>(0);
  const reduce    = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    function cols() { return Math.ceil((canvas?.width  ?? 0) / STEP) + 1; }
    function rows() { return Math.ceil((canvas?.height ?? 0) / STEP) + 1; }

    function resize() {
      if (!canvas) return;
      const parent = canvas.parentElement;
      canvas.width  = parent ? parent.offsetWidth  : window.innerWidth;
      canvas.height = parent ? parent.offsetHeight : window.innerHeight;
      gridRef.current = initGrid(cols() * rows());
    }
    resize();

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    function draw() {
      if (!canvas || !ctx || !gridRef.current) return;
      const nc = cols(), nr = rows();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let r = 0; r < nr; r++) {
        for (let c = 0; c < nc; c++) {
          const s = gridRef.current[r * nc + c];
          const x = c * STEP;
          const y = r * STEP;
          ctx.fillStyle = rgba(STATE_FILL[s]);
          ctx.strokeStyle = rgba(STATE_STROKE[s]);
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.roundRect(x, y, CELL_PX, CELL_PX, 4);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    function tick(ts: number) {
      rafRef.current = requestAnimationFrame(tick);
      if (!gridRef.current) return;
      if (!reduce && ts - lastTick.current > 380) {
        lastTick.current = ts;
        const total = cols() * rows();
        const n = Math.floor(Math.random() * 5) + 1;
        for (let i = 0; i < n; i++) {
          const idx = Math.floor(Math.random() * total);
          gridRef.current[idx] = (Math.floor(Math.random() * 4)) as 0 | 1 | 2 | 3;
        }
      }
      draw();
    }

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
    };
  }, [reduce]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="absolute inset-0 pointer-events-none w-full h-full"
      style={{ opacity }}
    />
  );
}
