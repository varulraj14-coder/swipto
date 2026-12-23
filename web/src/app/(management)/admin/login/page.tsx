'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function LegacyAdminLoginRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/login?redirect=/admin');
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-main-bg">
      <p className="text-sm text-text-secondary">Redirecting to unified sign-in...</p>
    </div>
  );
}
