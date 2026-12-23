'use client';

import React from 'react';
import Link from 'next/link';
import { AlertCircle, PackageOpen, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-card-border rounded-2xl p-8 md:p-12 text-center max-w-lg mx-auto">
      <div className="w-12 h-12 rounded-2xl bg-surface-muted text-text-secondary flex items-center justify-center mx-auto mb-4">
        {icon ?? <PackageOpen size={24} />}
      </div>
      <h2 className="text-lg font-bold text-text-primary">{title}</h2>
      <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">{description}</p>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-primary text-white text-sm font-semibold hover:bg-brand-primary-hover transition-colors"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && !actionHref && (
        <Button onClick={onAction} className="mt-5">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message = 'We could not load this content right now. Please try again.',
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-white border border-[#F5C0C0] rounded-2xl p-8 text-center max-w-lg mx-auto"
    >
      <div className="w-12 h-12 rounded-2xl bg-[#FDECEC] text-[#C62828] flex items-center justify-center mx-auto mb-4">
        <AlertCircle size={24} />
      </div>
      <h2 className="text-lg font-bold text-text-primary">{title}</h2>
      <p className="text-sm text-text-secondary mt-1.5">{message}</p>
      {onRetry && (
        <Button onClick={onRetry} variant="outline" className="mt-5">
          <RefreshCw size={15} />
          Try again
        </Button>
      )}
    </div>
  );
}
