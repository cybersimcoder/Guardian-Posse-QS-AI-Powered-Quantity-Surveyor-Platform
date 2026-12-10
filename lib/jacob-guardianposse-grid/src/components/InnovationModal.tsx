import { motion, AnimatePresence } from 'framer-motion';
import { X, ExternalLink } from 'lucide-react';
import { ReactNode } from 'react';

export interface InnovationItem {
  id: string;
  code?: string;
  family?: string;
  title: string;
  standard?: string;
  desc?: string;
  ext?: string;
  color: string;
  border?: string;
  bg?: string;
  icon?: ReactNode;
  // Extended fields used by RTOS / chain-page variants
  stage?: string;
  subtitle?: string;
  description?: string;
  claims?: string[];
  standards?: string[];
}

/**
 * InnovationModal — click-to-expand detail modal for PCM innovation cards.
 *
 * Drop into any page that uses an *_INNOVATIONS array:
 *   const [selected, setSelected] = useState<InnovationItem | null>(null);
 *   ...
 *   <InnovationModal item={selected} onClose={() => setSelected(null)} />
 *
 * Talent-scout branding: spring-physics entry, glowing border, backdrop blur.
 */
export function InnovationModal({
  item,
  onClose,
}: {
  item: InnovationItem | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {item && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 bg-black/65 backdrop-blur-md z-50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />

          {/* Modal panel */}
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className={`relative w-full max-w-2xl rounded-2xl border bg-[#06182b] shadow-2xl ${item.border}`}
              style={{
                boxShadow: '0 0 80px rgba(0,229,255,0.07), 0 25px 60px rgba(0,0,0,0.5)',
              }}
              initial={{ scale: 0.9, y: 24, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 24, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              onClick={e => e.stopPropagation()}
            >
              {/* Close button */}
              <button
                onClick={onClose}
                className="absolute top-4 right-4 w-7 h-7 flex items-center justify-center rounded-full border border-border/40 text-muted-foreground/60 hover:text-foreground hover:border-border transition-colors"
                aria-label="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <div className="p-6">
                {/* Header */}
                <div className="flex items-start gap-4 mb-5 pr-8">
                  {item.icon && (
                    <div
                      className={`shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-xl border ${item.border} ${item.bg} ${item.color}`}
                    >
                      {item.icon}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2 mb-1">
                      <span className={`text-base font-bold font-mono ${item.color}`}>
                        {item.code}
                      </span>
                      <span
                        className={`text-[13px] font-mono border rounded px-1.5 py-px ${item.color} ${item.border}`}
                      >
                        {item.id}
                      </span>
                      <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">
                        {item.family}
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-foreground leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-[13px] font-mono text-muted-foreground/70 mt-1">
                      {item.standard}
                    </p>
                  </div>
                </div>

                {/* Description */}
                <div className={`rounded-xl border p-5 mb-4 ${item.border} ${item.bg}`}>
                  <p className="text-sm text-foreground/90 leading-relaxed">{item.desc}</p>
                </div>

                {/* Extension / bridge info */}
                <div className="flex items-start gap-2">
                  <ExternalLink className={`w-3.5 h-3.5 shrink-0 mt-px ${item.color}`} />
                  <p className={`text-[13px] font-mono ${item.color} opacity-80 leading-relaxed`}>
                    {item.ext}
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
