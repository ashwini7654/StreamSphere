import React from 'react';
import Link from 'next/link';
import { Clock, PlayCircle } from 'lucide-react';
import type { ContentItem } from '@/types/api';

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

const POSTER_GRADIENTS = [
  'from-indigo-900 via-slate-900 to-zinc-950',
  'from-emerald-900 via-teal-950 to-zinc-950',
  'from-purple-900 via-fuchsia-950 to-zinc-950',
  'from-amber-900 via-orange-950 to-zinc-950',
  'from-sky-900 via-blue-950 to-zinc-950',
];

export function ContentCard({ item }: { item: ContentItem }) {
  const colorIdx =
    item.slug.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    POSTER_GRADIENTS.length;

  return (
    <Link
      href={`/content/${item.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-900/50 transition-all hover:border-indigo-500/60 hover:bg-zinc-900"
    >
      <div
        className={`relative aspect-video w-full bg-gradient-to-br ${POSTER_GRADIENTS[colorIdx]} p-4 flex flex-col justify-between`}
      >
        <div className="flex items-center justify-between text-xs font-medium">
          <span className="rounded bg-black/50 px-2 py-0.5 text-zinc-200 backdrop-blur">
            {item.category_name}
          </span>
          <span className="rounded border border-zinc-600/60 bg-black/50 px-1.5 py-0.5 text-zinc-200">
            {item.maturity_rating}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 text-xs text-zinc-300">
            <Clock className="h-3.5 w-3.5" />
            {formatDuration(item.duration_seconds)}
          </span>
          <PlayCircle className="h-8 w-8 text-white/80 transition-transform group-hover:scale-110 group-hover:text-indigo-400" />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="line-clamp-1 font-semibold text-zinc-100 group-hover:text-indigo-300">
          {item.title}
        </h3>
        <p className="line-clamp-2 text-xs text-zinc-400">{item.description}</p>
      </div>
    </Link>
  );
}
