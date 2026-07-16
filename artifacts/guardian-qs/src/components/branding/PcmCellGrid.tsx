import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

const CELL_PX = 26;
const GAP_PX  = 2;
const STEP    = CELL_PX + GAP_PX;

// MLC state fill colours (r,g,b,a)
const STATE_FILL = [
  [255, 255, 255, 0.04],   // 0 RESET  — faint white cell body (keeps grid visible)
  [34,  211, 238, 0.28],   // 1 LOW    — cyan
  [251, 191, 36,  0.28],   // 2 MID    — amber
  [251, 113, 133, 0.32],   // 3 HIGH   — rose
] as const;

const STATE_STROKE = [
  [255, 255, 255, 0.11],   // 0 RESET  — grid line
  [34,  211, 238, 0.55],
  [251, 191, 36,  0.55],
  [251, 113, 133, 0.60],
] as const;

function rgba([r, g, b, a]: readonly [number, number, number, number]) {
  return `rgba(${r},${g},${b},${a})`;
}

/** seed ~25 % of cells as active on first render so the texture is immediately visible */
function initGrid(total: number): Uint8Array {
  const arr = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    arr[i] = Math.random() < 0.25 ? (Math.floor(Math.random() * 3) + 1) : 0;
  }
  return arr;
}

export function PcmCellGrid() {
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
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
      gridRef.current = initGrid(cols() * rows());
    }
    resize();
    window.addEventListener("resize", resize);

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
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.roundRect(x, y, CELL_PX, CELL_PX, 3);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    function tick(ts: number) {
      rafRef.current = requestAnimationFrame(tick);
      if (!gridRef.current) return;

      if (!reduce && ts - lastTick.current > 420) {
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
      window.removeEventListener("resize", resize);
    };
  }, [reduce]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="fixed inset-0 pointer-events-none"
      style={{ zIndex: 1, opacity: 0.32 }}
    />
  );
}
