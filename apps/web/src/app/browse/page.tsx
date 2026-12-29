'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { ContentCard } from '@/components/catalog/ContentCard';
import { CatalogSkeletonGrid, EmptyState, ErrorState } from '@/components/ui/StateViews';
import { apiFetch } from '@/lib/api';
import type { ContentListResponse } from '@/types/api';

const CATEGORIES = [
  { slug: '', label: 'All' },
  { slug: 'technology', label: 'Technology' },
  { slug: 'documentaries', label: 'Documentaries' },
  { slug: 'sci-fi', label: 'Sci-Fi' },
];

function BrowseContent() {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [sortBy, setSortBy] = useState<'newest' | 'title' | 'duration'>('newest');
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ['browse', search, category, page],
    queryFn: () => {
      const params = new URLSearchParams({
        status: 'published',
        page: String(page),
        limit: '9',
      });
      if (search.trim()) params.set('search', search.trim());
      if (category) params.set('category', category);
      return apiFetch<ContentListResponse>(`/api/v1/content?${params.toString()}`);
    },
  });

  const rawItems = query.data?.items ?? [];
  const items = [...rawItems].sort((a, b) => {
    if (sortBy === 'title') return a.title.localeCompare(b.title);
    if (sortBy === 'duration') return b.duration_seconds - a.duration_seconds;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const total = query.data?.pagination.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 9));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Browse Catalog</h1>
          <p className="text-sm text-zinc-400">
            Search and filter published StreamSphere titles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search titles..."
              className="w-60 rounded-lg border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort titles"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:border-indigo-500 focus:outline-none"
          >
            <option value="newest">Newest</option>
            <option value="title">Title (A-Z)</option>
            <option value="duration">Longest Duration</option>
          </select>
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.slug || 'all'}
            type="button"
            onClick={() => {
              setCategory(cat.slug);
              setPage(1);
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              category === cat.slug
                ? 'bg-indigo-600 text-white'
                : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {query.isLoading ? (
        <CatalogSkeletonGrid count={6} />
      ) : query.isError ? (
        <ErrorState message="Failed to load catalog results." />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching titles"
          description="Try clearing your search or selecting another category."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ContentCard key={item.id} item={item} />
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-zinc-800 pt-4 text-sm text-zinc-400">
            <span>
              Page {page} of {totalPages} ({total} titles)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-zinc-800 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-zinc-800 px-3 py-1.5 text-zinc-200 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-8"><CatalogSkeletonGrid /></div>}>
      <BrowseContent />
    </Suspense>
  );
}
