'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, ListPlus, Play } from 'lucide-react';
import { PlaybackErrorBanner } from '@/components/player/PlaybackErrorBanner';
import { ErrorState } from '@/components/ui/StateViews';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type {
  ContentItem,
  PlaybackSessionStartResponse,
  Playlist,
  WatchHistoryItem,
} from '@/types/api';

function getDeviceFingerprint(): string {
  if (typeof window === 'undefined') return 'web-ssr';
  const key = 'streamsphere_device_fp';
  let fp = window.localStorage.getItem(key);
  if (!fp) {
    fp = `web-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, fp);
  }
  return fp;
}

export default function ContentDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [playbackError, setPlaybackError] = useState<{
    status: number;
    code?: string;
    message?: string;
  } | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState('');
  const [playlistFeedback, setPlaylistFeedback] = useState<string | null>(null);

  const contentQuery = useQuery({
    queryKey: ['content', slug],
    queryFn: () => apiFetch<{ item: ContentItem }>(`/api/v1/content/${slug}`),
  });

  const playlistsQuery = useQuery({
    queryKey: ['playlists'],
    queryFn: () => apiFetch<{ playlists: Playlist[] }>('/api/v1/playlists'),
    enabled: Boolean(user),
  });

  const historyQuery = useQuery({
    queryKey: ['watch-history'],
    queryFn: () => apiFetch<{ history: WatchHistoryItem[] }>('/api/v1/watch-history'),
    enabled: Boolean(user),
  });

  const addToPlaylistMutation = useMutation({
    mutationFn: ({ playlistId, contentId }: { playlistId: string; contentId: string }) =>
      apiFetch(`/api/v1/playlists/${playlistId}/items`, {
        method: 'POST',
        body: JSON.stringify({ contentId, position: 0 }),
      }),
    onSuccess: () => {
      setPlaylistFeedback('Added to playlist');
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
    },
    onError: (err) => {
      setPlaylistFeedback(err instanceof ApiError ? err.message : 'Failed to add');
    },
  });

  const playMutation = useMutation({
    mutationFn: (assetId: string) =>
      apiFetch<PlaybackSessionStartResponse>('/api/v1/playback/sessions', {
        method: 'POST',
        body: JSON.stringify({
          assetId,
          deviceFingerprint: getDeviceFingerprint(),
          deviceName: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 60) : 'Web',
        }),
      }),
    onSuccess: (session) => {
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(
          `streamsphere_session_${slug}`,
          JSON.stringify(session)
        );
      }
      router.push(`/watch/${slug}`);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setPlaybackError({ status: err.status, code: err.code, message: err.message });
      } else {
        setPlaybackError({ status: 500, message: 'Unable to start playback session' });
      }
    },
  });

  if (contentQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-2xl bg-zinc-900" />
      </div>
    );
  }

  if (contentQuery.isError || !contentQuery.data?.item) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <ErrorState message="Title not found or unable to load content details." />
      </div>
    );
  }

  const item = contentQuery.data.item;
  const primaryAsset = item.assets?.[0];
  const progress = historyQuery.data?.history.find((h) => h.content_id === item.id);
  const progressPct =
    progress && progress.duration_seconds > 0
      ? Math.min(100, Math.round((progress.position_seconds / progress.duration_seconds) * 100))
      : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      {/* Poster & Hero */}
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-indigo-950 via-slate-900 to-zinc-950 p-8">
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-indigo-300">
          <span className="rounded-full bg-indigo-500/20 px-3 py-1">
            {item.category_name}
          </span>
          <span className="rounded border border-zinc-700 px-2 py-0.5 text-zinc-300">
            {item.maturity_rating}
          </span>
          <span className="flex items-center gap-1 text-zinc-300">
            <Clock className="h-3.5 w-3.5" />
            {Math.floor(item.duration_seconds / 60)} min
          </span>
        </div>

        <h1 className="mt-4 text-3xl font-bold text-white sm:text-4xl">{item.title}</h1>
        <p className="mt-3 max-w-3xl text-base text-zinc-300">{item.description}</p>

        {progress && (
          <div className="mt-5 max-w-md space-y-1">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>{progress.completed ? 'Completed' : 'Watch progress'}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-indigo-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button
            type="button"
            disabled={!primaryAsset || playMutation.isPending}
            onClick={() => {
              setPlaybackError(null);
              if (!user) {
                setPlaybackError({
                  status: 401,
                  code: 'UNAUTHORIZED',
                  message: 'Sign in with an active subscription to stream this title.',
                });
                return;
              }
              if (primaryAsset) {
                playMutation.mutate(primaryAsset.id);
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {playMutation.isPending
              ? 'Starting Session...'
              : progress && !progress.completed
              ? 'Resume Playback'
              : 'Play Now'}
          </button>

          {user && playlistsQuery.data && playlistsQuery.data.playlists.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                value={selectedPlaylistId}
                onChange={(e) => setSelectedPlaylistId(e.target.value)}
                aria-label="Select playlist"
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-200"
              >
                <option value="">Add to playlist...</option>
                {playlistsQuery.data.playlists.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedPlaylistId || addToPlaylistMutation.isPending}
                onClick={() =>
                  addToPlaylistMutation.mutate({
                    playlistId: selectedPlaylistId,
                    contentId: item.id,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
              >
                <ListPlus className="h-4 w-4" />
                Add
              </button>
            </div>
          )}

          {playlistFeedback && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              {playlistFeedback}
            </span>
          )}
        </div>
      </div>

      {playbackError && (
        <PlaybackErrorBanner
          status={playbackError.status}
          code={playbackError.code}
          message={playbackError.message}
        />
      )}

      {!primaryAsset && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 text-sm text-zinc-400">
          No media asset is attached to this title yet. Upload one in{' '}
          <Link href="/studio" className="text-indigo-400 hover:underline">
            Studio
          </Link>
          .
        </div>
      )}
    </div>
  );
}
