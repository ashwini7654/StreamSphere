'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListVideo, Plus, Trash2 } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/ui/StateViews';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { Playlist, PlaylistWithItems } from '@/types/api';

export default function PlaylistsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ['playlists'],
    queryFn: () => apiFetch<{ playlists: Playlist[] }>('/api/v1/playlists'),
    enabled: Boolean(user),
  });

  const detailQuery = useQuery({
    queryKey: ['playlist', selectedId],
    queryFn: () =>
      apiFetch<{ playlist: PlaylistWithItems }>(`/api/v1/playlists/${selectedId}`),
    enabled: Boolean(user && selectedId),
  });

  const createMutation = useMutation({
    mutationFn: (playlistName: string) =>
      apiFetch('/api/v1/playlists', {
        method: 'POST',
        body: JSON.stringify({ name: playlistName, isPublic: false }),
      }),
    onSuccess: () => {
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/playlists/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      if (selectedId === id) setSelectedId(null);
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
    },
  });

  const removeItemMutation = useMutation({
    mutationFn: ({ playlistId, contentId }: { playlistId: string; contentId: string }) =>
      apiFetch(`/api/v1/playlists/${playlistId}/items/${contentId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['playlist', selectedId] });
    },
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <EmptyState
          title="Sign in to manage playlists"
          description="Create custom watchlists and organize your favorite titles."
        />
        <div className="mt-4 text-center">
          <Link
            href="/login"
            className="inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">My Playlists</h1>
          <p className="text-sm text-zinc-400">Organize your personal streaming queues.</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) createMutation.mutate(name.trim());
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New playlist name..."
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!name.trim() || createMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Create
          </button>
        </form>
      </div>

      {listQuery.isError && <ErrorState message="Unable to load playlists." />}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="space-y-3">
          {(listQuery.data?.playlists ?? []).map((pl) => (
            <div
              key={pl.id}
              className={`flex items-center justify-between rounded-xl border p-4 transition ${
                selectedId === pl.id
                  ? 'border-indigo-500 bg-indigo-950/20'
                  : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedId(pl.id)}
                className="flex flex-1 items-center gap-2 text-left text-sm font-medium text-white"
              >
                <ListVideo className="h-4 w-4 text-indigo-400" />
                {pl.name}
              </button>
              <button
                type="button"
                aria-label={`Delete ${pl.name}`}
                onClick={() => deleteMutation.mutate(pl.id)}
                className="text-zinc-500 hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          {listQuery.data?.playlists.length === 0 && (
            <EmptyState title="No playlists" description="Create your first playlist above." />
          )}
        </div>

        <div className="md:col-span-2">
          {selectedId && detailQuery.data?.playlist ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-white">
                {detailQuery.data.playlist.name}
              </h2>
              {detailQuery.data.playlist.items.length === 0 ? (
                <p className="text-sm text-zinc-400">
                  No titles yet. Open any title in Browse to add it here.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-800">
                  {detailQuery.data.playlist.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between py-3 text-sm"
                    >
                      <Link
                        href={`/content/${item.slug}`}
                        className="font-medium text-zinc-200 hover:text-indigo-300"
                      >
                        {item.title}
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          removeItemMutation.mutate({
                            playlistId: selectedId,
                            contentId: item.content_id,
                          })
                        }
                        className="text-xs text-rose-400 hover:text-rose-300"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <EmptyState
              title="Select a playlist"
              description="Choose a playlist on the left to view or remove items."
            />
          )}
        </div>
      </div>
    </div>
  );
}
