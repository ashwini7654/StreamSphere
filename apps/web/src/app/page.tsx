'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Play, ArrowRight } from 'lucide-react';
import { ContentCard } from '@/components/catalog/ContentCard';
import { CatalogSkeletonGrid, EmptyState, ErrorState } from '@/components/ui/StateViews';
import { apiFetch, mediaFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { ContentListResponse, RecommendationsResponse } from '@/types/api';

const ANONYMOUS_REC_UUID = '00000000-0000-4000-8000-000000000000';

export default function HomePage() {
  const { user } = useAuth();
  const recUserId = user?.id || ANONYMOUS_REC_UUID;

  const catalogQuery = useQuery({
    queryKey: ['catalog', 'home'],
    queryFn: () => apiFetch<ContentListResponse>('/api/v1/content?status=published&limit=12'),
  });

  const recsQuery = useQuery({
    queryKey: ['recommendations', recUserId],
    queryFn: () =>
      mediaFetch<RecommendationsResponse>(`/api/v1/recommendations/${recUserId}?limit=4`),
  });

  const items = catalogQuery.data?.items ?? [];
  const featured = items[0];
  const categories = Array.from(
    new Map(items.map((i) => [i.category_slug, i.category_name])).entries()
  );

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-indigo-950 via-slate-900 to-zinc-950 p-8 sm:p-12">
        <div className="max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Featured on StreamSphere
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
            {featured ? featured.title : 'Stream engineering & sci-fi originals'}
          </h1>
          <p className="text-base text-zinc-300">
            {featured
              ? featured.description
              : 'Explore technical deep dives, documentaries, and curated series with adaptive HLS playback.'}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {featured ? (
              <Link
                href={`/content/${featured.slug}`}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                <Play className="h-4 w-4" />
                Watch Now
              </Link>
            ) : null}
            <Link
              href="/browse"
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900/70 px-5 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              Browse Catalog
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Recommendations Shelf */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">
              {user ? 'Recommended for You' : 'Trending Now'}
            </h2>
            <p className="text-xs text-zinc-400">
              {user
                ? 'Picked based on your viewing history and saved playlists'
                : 'Most watched originals and series across StreamSphere'}
            </p>
          </div>
        </div>

        {recsQuery.isLoading ? (
          <CatalogSkeletonGrid count={3} />
        ) : recsQuery.isError ? (
          <p className="text-xs text-zinc-500">
            Explore our latest published releases below.
          </p>
        ) : recsQuery.data && recsQuery.data.items.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recsQuery.data.items.map((rec) => (
              <Link
                key={rec.content_id}
                href={`/content/${rec.slug}`}
                className="group rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-4 transition-all hover:border-indigo-500/60 hover:bg-zinc-900"
              >
                <div className="flex items-center justify-between text-xs text-indigo-300">
                  <span className="uppercase tracking-wider">{rec.category_slug}</span>
                  <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                    Top Pick
                  </span>
                </div>
                <h3 className="mt-2 font-semibold text-white group-hover:text-indigo-300">
                  {rec.title}
                </h3>
                <p className="mt-1 text-xs text-zinc-400">{rec.reason}</p>
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      {/* Recently Published */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">Published Catalog</h2>
          <Link href="/browse" className="text-sm text-indigo-400 hover:text-indigo-300">
            View all
          </Link>
        </div>

        {catalogQuery.isLoading ? (
          <CatalogSkeletonGrid count={6} />
        ) : catalogQuery.isError ? (
          <ErrorState message="Unable to load catalog. Ensure the API server is running." />
        ) : items.length === 0 ? (
          <EmptyState
            title="No published titles yet"
            description="Check back soon or publish a title from Studio."
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ContentCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>

      {/* Category Rows */}
      {categories.map(([slug, name]) => {
        const catItems = items.filter((i) => i.category_slug === slug);
        if (catItems.length === 0) return null;
        return (
          <section key={slug} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">{name}</h2>
              <Link
                href={`/browse?category=${slug}`}
                className="text-xs text-indigo-400 hover:text-indigo-300"
              >
                Explore {name}
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {catItems.map((item) => (
                <ContentCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
