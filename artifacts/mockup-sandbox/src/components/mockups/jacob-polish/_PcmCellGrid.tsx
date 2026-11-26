import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

const CELL_PX = 18;
const GAP_PX  = 2;
const STEP    = CELL_PX + GAP_PX;

// Match guardianposse-grid hub palette: volt, cyan, violet
const STATE_FILL = [
  [255, 255, 255, 0.05],
  [212, 255,   0, 0.38],
  [ 34, 211, 238, 0.38],
  [167, 139, 250, 0.44],
] as const;

const STATE_STROKE = [
  [255, 255, 255, 0.13],
  [212, 255,   0, 0.70],
  [ 34, 211, 238, 0.70],
  [167, 139, 250, 0.75],
] as const;

function rgba([r, g, b, a]: readonly [number, number, number, number]) {
  return `rgba(${r},${g},${b},${a})`;
}

function initGrid(total: number): Uint8Array {
  const arr = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    arr[i] = Math.random() < 0.25 ? (Math.floor(Math.random() * 3) + 1) : 0;
  }
  return arr;
}

export function PcmCellGrid({ maxHeight = 360, fillContainer = false }: { maxHeight?: number; fillContainer?: boolean }) {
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
      canvas.height = fillContainer
        ? (parent ? parent.offsetHeight : window.innerHeight)
        : maxHeight;
      gridRef.current = initGrid(cols() * rows());
    }
    resize();

    let rafPending = false;
    const ro = new ResizeObserver(() => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => { rafPending = false; resize(); });
    });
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
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.roundRect(x, y, CELL_PX, CELL_PX, 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Draw once on mount
    draw();

    if (reduce) {
      return () => ro.disconnect();
    }

    // Pause animation when scrolled out of view — saves CPU for 5 simultaneous instances
    let intervalId: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!intervalId) {
            intervalId = setInterval(() => {
              if (!gridRef.current) return;
              const total = cols() * rows();
              const n = Math.floor(Math.random() * 4) + 1;
              for (let i = 0; i < n; i++) {
                const idx = Math.floor(Math.random() * total);
                gridRef.current[idx] = (Math.floor(Math.random() * 4)) as 0 | 1 | 2 | 3;
              }
              draw();
            }, 700);
          }
        } else {
          if (intervalId !== undefined) { clearInterval(intervalId); intervalId = undefined; }
        }
      },
      { rootMargin: "120px" },
    );
    io.observe(canvas);

    return () => {
      if (intervalId !== undefined) clearInterval(intervalId);
      io.disconnect();
      ro.disconnect();
    };
  }, [reduce]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="absolute top-0 left-0 w-full pointer-events-none"
      style={{ opacity: 0.27, height: fillContainer ? "100%" : `${maxHeight}px` }}
    />
  );
}
