import { Link } from 'wouter';
import { AlertCircle } from 'lucide-react';

export default function NotFound() {
  const base = import.meta.env.BASE_URL;

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-destructive/10 rounded-full mb-6">
          <AlertCircle className="w-8 h-8 text-destructive" />
        </div>
        <h1 className="text-6xl font-bold text-foreground mb-4">404</h1>
        <p className="text-xl text-muted-foreground mb-8">Evidence package not found</p>
        <Link
          href={base}
          className="inline-block px-6 py-3 bg-primary text-primary-foreground rounded font-semibold hover:bg-primary/90 transition-all"
        >
          Return to Evidence Registry
        </Link>
      </div>
    </div>
  );
}
