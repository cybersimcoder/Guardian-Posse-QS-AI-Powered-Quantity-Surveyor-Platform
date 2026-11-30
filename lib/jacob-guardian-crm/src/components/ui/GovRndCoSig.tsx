interface GovRndCoSigProps {
  signature: string | null | undefined;
  className?: string;
}

export function GovRndCoSig({ signature, className }: GovRndCoSigProps) {
  if (!signature) return null;
  
  return (
    <div className={`inline-flex items-center gap-1 border border-primary/40 bg-primary/5 px-1.5 py-0.5 text-[10px] font-mono text-primary ${className || ''}`}>
      <span className="font-bold tracking-widest">GOV^RND</span>
      <span className="opacity-70">CO-SIG</span>
    </div>
  );
}
