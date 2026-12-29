import React from 'react';

export function CatalogSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-label="Loading catalog"
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50"
        >
          <div className="aspect-video w-full bg-zinc-800" />
          <div className="space-y-2 p-4">
            <div className="h-4 w-3/4 rounded bg-zinc-800" />
            <div className="h-3 w-full rounded bg-zinc-800/80" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center">
      <h3 className="text-base font-semibold text-zinc-200">{title}</h3>
      <p className="mt-1 text-sm text-zinc-400">{description}</p>
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-6 text-sm text-rose-200"
    >
      {message}
    </div>
  );
}
