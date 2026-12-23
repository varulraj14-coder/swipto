import type { Metadata } from 'next';
import '@fontsource-variable/figtree';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/noto-sans-tamil';
import '@fontsource-variable/plus-jakarta-sans';

import './globals.css';
import { AuthProvider } from '@/providers/AuthProvider';
import { StoreProvider } from '@/providers/StoreProvider';

export const metadata: Metadata = {
  title: 'Swipto — Freshness Delivered in 10 Minutes',
  description:
    'Order fresh groceries, daily essentials, snacks and beverages with 10-minute delivery.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-main-bg text-text-primary antialiased">
        <AuthProvider>
          <StoreProvider>{children}</StoreProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
