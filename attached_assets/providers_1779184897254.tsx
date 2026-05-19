
'use client';

import { SessionProvider } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { Toaster } from '@/components/ui/toaster';

export default function Providers({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <>{children}</>;
  }

  return (
    <SessionProvider>
      {children}
      <Toaster />
    </SessionProvider>
  );
}
