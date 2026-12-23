import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
      <p className="text-xs font-black uppercase tracking-widest text-brand-primary mb-2">404</p>
      <h1 className="text-3xl font-black text-text-primary mb-3">Page Not Found</h1>
      <p className="text-sm text-text-secondary mb-6">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link href="/" className="btn-primary">
        Back to Home
      </Link>
    </div>
  );
}
