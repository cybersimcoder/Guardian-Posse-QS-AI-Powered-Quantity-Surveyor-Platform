import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

// Loops through `steps` stages on a fixed cadence, restarting whenever the demo
// is (re)mounted so each open of a dialog plays from the top.
export function useLoop(steps: number, interval = 1700) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((p) => (p + 1) % steps), interval);
    return () => clearInterval(t);
  }, [steps, interval]);
  return i;
}

export const stageClass =
  "relative h-[220px] rounded-xl border border-border bg-secondary/30 overflow-hidden flex items-center justify-center px-6";

export function Caption({ step, captions }: { step: number; captions: string[] }) {
  return (
    <div className="mt-6 min-h-[3rem] flex flex-col items-center gap-3">
      <AnimatePresence mode="wait">
        <motion.p
          key={step}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.35 }}
          className="text-sm text-muted-foreground text-center max-w-md"
        >
          {captions[step]}
        </motion.p>
      </AnimatePresence>
      <div className="flex items-center gap-1.5">
        {captions.map((_, i) => (
          <span
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === step ? "w-5 bg-primary" : "w-1.5 bg-border"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

// Shared dialog shell: header with icon + title + blurb, then the demo body.
export function DemoDialog({
  open,
  onOpenChange,
  icon,
  title,
  blurb,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: React.ReactNode;
  title: string;
  blurb: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 font-serif">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {icon}
            </span>
            {title}
          </DialogTitle>
          <DialogDescription className="text-left">{blurb}</DialogDescription>
        </DialogHeader>
        <div className="mt-2">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
