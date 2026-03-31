import { ReactNode, useEffect } from "react";
import { Link, useLocation } from "wouter";

export function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  return (
    <div className="min-h-screen flex flex-col w-full bg-background text-foreground font-sans">
      <header className="border-b border-border bg-card/50 sticky top-0 z-10 backdrop-blur-sm">
        <div className="container mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="font-mono font-bold text-xl tracking-tighter flex items-center gap-2 text-primary hover:text-primary/80 transition-colors">
            <span className="text-foreground">AUTO</span>SPEC<span className="text-muted-foreground text-sm font-normal ml-2 tracking-normal">// engineering suite</span>
          </Link>
          <nav className="flex gap-4 text-sm font-mono hidden md:flex">
            <Link href="/vfd-sizer" className={`hover:text-primary transition-colors ${location === '/vfd-sizer' ? 'text-primary' : 'text-muted-foreground'}`}>VFD_SIZER</Link>
            <Link href="/motor-load" className={`hover:text-primary transition-colors ${location === '/motor-load' ? 'text-primary' : 'text-muted-foreground'}`}>MOTOR_LOAD</Link>
            <Link href="/inertia" className={`hover:text-primary transition-colors ${location === '/inertia' ? 'text-primary' : 'text-muted-foreground'}`}>INERTIA_SERVO</Link>
            <Link href="/braking-resistor" className={`hover:text-primary transition-colors ${location === '/braking-resistor' ? 'text-primary' : 'text-muted-foreground'}`}>DBR_SIZER</Link>
          </nav>
        </div>
      </header>
      <main className="flex-1 container mx-auto px-4 py-8">
        {children}
      </main>
      <footer className="border-t border-border py-6 mt-12 bg-card/30">
        <div className="container mx-auto px-4 text-xs font-mono text-muted-foreground flex justify-between">
          <p>AUTOSPEC v1.0.0 // NO BLACK BOXES</p>
          <p>RUNS LOCALLY</p>
        </div>
      </footer>
    </div>
  );
}
