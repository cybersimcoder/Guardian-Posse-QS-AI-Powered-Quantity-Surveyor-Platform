import { motion, useReducedMotion } from 'framer-motion';

/**
 * AIGovAmbient — talent-scout-style ambient background adapted for
 * guardianposse-grid's deep-blue (#06182b) theme.
 *
 * Uses position:fixed so it can be dropped as a first child of any root div
 * and still cover the full viewport without affecting layout flow.
 *
 * Accent colors: neon-cyan primary / violet secondary / amber tertiary —
 * matching the guardianposse-grid brand token palette.
 */
export function AIGovAmbient() {
  const reduce = useReducedMotion();
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden="true">
      {/* Faint cyan dot-grid — fades toward edges */}
      <div
        className="absolute inset-0 opacity-[0.045]"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(0,229,255,.65) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage:
            'radial-gradient(ellipse 80% 60% at 50% 30%, black 20%, transparent 75%)',
        }}
      />

      {/* Orb 1 — neon cyan (top-left) */}
      <motion.div
        className="absolute -top-48 -left-48 w-[520px] h-[520px] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(0,229,255,0.13) 0%, transparent 70%)' }}
        animate={reduce ? undefined : { x: [0, 70, 0], y: [0, 35, 0] }}
        transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Orb 2 — violet (right-center) */}
      <motion.div
        className="absolute top-1/4 -right-48 w-[580px] h-[580px] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(167,139,250,0.11) 0%, transparent 70%)' }}
        animate={reduce ? undefined : { x: [0, -55, 0], y: [0, 65, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Orb 3 — amber/gold (bottom-center) */}
      <motion.div
        className="absolute -bottom-56 left-1/3 w-[500px] h-[500px] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.09) 0%, transparent 70%)' }}
        animate={reduce ? undefined : { x: [0, 40, 0], y: [0, -40, 0] }}
        transition={{ duration: 32, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Subtle cyan edge-scan line (horizontal) */}
      <motion.div
        className="absolute left-0 right-0 h-px"
        style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(0,229,255,0.25) 30%, rgba(0,229,255,0.25) 70%, transparent 100%)' }}
        animate={reduce ? undefined : { top: ['15%', '60%', '15%'], opacity: [0, 0.6, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut', delay: 4 }}
      />
    </div>
  );
}
