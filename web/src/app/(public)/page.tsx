import type { StorefrontHomePayload } from '@/shared/storefront-types';
import { StorefrontHomepageRenderer } from '@/components/storefront/StorefrontHomepageRenderer';

const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

async function fetchHome(): Promise<StorefrontHomePayload | null> {
  try {
    const res = await fetch(`${api}/storefront/home`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json as StorefrontHomePayload;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const payload = await fetchHome();
  if (!payload) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6 text-center">
        <div className="bg-white border border-[#E8E8E8] rounded-[16px] p-8 max-w-md space-y-3">
          <h1 className="text-xl font-extrabold text-[#161616]">Swipto Storefront Unavailable</h1>
          <p className="text-sm text-[#525252]">
            Could not reach the backend API. Make sure the NestJS server is running on port 4000.
          </p>
          <a
            href="/"
            className="inline-flex px-5 py-2.5 rounded-[10px] bg-[#008749] text-white font-semibold text-sm"
          >
            Retry
          </a>
        </div>
      </div>
    );
  }

  return <StorefrontHomepageRenderer payload={payload} />;
}
