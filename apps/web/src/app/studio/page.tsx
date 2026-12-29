'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, UploadCloud } from 'lucide-react';
import { ErrorState } from '@/components/ui/StateViews';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { ContentListResponse } from '@/types/api';

export default function StudioPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [selectedContentId, setSelectedContentId] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const allowed =
    user?.role === 'content_editor' || user?.role === 'administrator';

  const contentQuery = useQuery({
    queryKey: ['studio-content'],
    queryFn: () => apiFetch<ContentListResponse>('/api/v1/content?limit=50'),
    enabled: Boolean(allowed),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/content', {
        method: 'POST',
        body: JSON.stringify({
          title,
          slug,
          description,
          categoryId:
            categoryId || contentQuery.data?.items[0]?.category_id || '',
          status: 'draft',
          maturityRating: 'PG',
          durationSeconds: 1800,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setSlug('');
      setDescription('');
      setStatusMsg('Content item created as draft.');
      void queryClient.invalidateQueries({ queryKey: ['studio-content'] });
    },
    onError: (err) => {
      setStatusMsg(err instanceof ApiError ? err.message : 'Failed to create');
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/v1/content/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['studio-content'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/content/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['studio-content'] });
    },
  });

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContentId || !uploadFile) return;
    setStatusMsg('Requesting presigned upload URL...');
    try {
      const presign = await apiFetch<{
        storageKey: string;
        uploadUrl: string;
      }>(`/api/v1/content/${selectedContentId}/assets/presign-upload`, {
        method: 'POST',
        body: JSON.stringify({
          filename: uploadFile.name,
          mimeType: uploadFile.type || 'video/mp4',
        }),
      });

      setStatusMsg('Uploading media to MinIO...');
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': uploadFile.type || 'video/mp4' },
        body: uploadFile,
      });
      if (!putRes.ok) {
        throw new Error(`MinIO PUT failed (${putRes.status})`);
      }

      setStatusMsg('Completing upload & enqueueing processing job...');
      await apiFetch(`/api/v1/content/${selectedContentId}/assets/complete`, {
        method: 'POST',
        body: JSON.stringify({
          storageKey: presign.storageKey,
          mimeType: uploadFile.type || 'video/mp4',
          fileSizeBytes: uploadFile.size,
          checksumSha256: `sha256-web-${Date.now()}`,
          idempotencyKey: `web-upload-${selectedContentId}-${Date.now()}`,
        }),
      });

      setStatusMsg('Upload complete and processing job queued!');
      setUploadFile(null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  if (!allowed) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorState message="Access denied. Studio requires content_editor or administrator role." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Creator Studio</h1>
        <p className="text-sm text-zinc-400">
          Manage catalog titles and upload media assets to MinIO.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-950/30 p-3 text-sm text-indigo-200">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Create Content Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6"
        >
          <h2 className="text-lg font-semibold text-white">New Content Item</h2>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!slug) {
                setSlug(
                  e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/(^-|-$)/g, '')
                );
              }
            }}
            placeholder="Title"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="url-slug"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            placeholder="Category UUID (optional; defaults to first category)"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description"
            rows={3}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Create Draft
          </button>
        </form>

        {/* Presigned Upload Form */}
        <form
          onSubmit={handleUpload}
          className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6"
        >
          <h2 className="text-lg font-semibold text-white">Upload Media Asset (MinIO)</h2>
          <select
            value={selectedContentId}
            onChange={(e) => setSelectedContentId(e.target.value)}
            required
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
          >
            <option value="">Select target content item...</option>
            {(contentQuery.data?.items ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} ({item.status})
              </option>
            ))}
          </select>
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
            required
            className="block w-full text-sm text-zinc-300 file:mr-4 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
          />
          <button
            type="submit"
            disabled={!selectedContentId || !uploadFile}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
          >
            <UploadCloud className="h-4 w-4" />
            Presign & Upload
          </button>
        </form>
      </div>

      {/* Catalog Table */}
      <div className="overflow-x-auto rounded-xl border border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-900 text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800 bg-zinc-950">
            {(contentQuery.data?.items ?? []).map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-medium text-white">{item.title}</td>
                <td className="px-4 py-3 text-zinc-400">{item.category_name}</td>
                <td className="px-4 py-3">
                  <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-200">
                    {item.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  {item.status !== 'published' && (
                    <button
                      type="button"
                      onClick={() =>
                        statusMutation.mutate({ id: item.id, status: 'published' })
                      }
                      className="text-xs text-emerald-400 hover:underline"
                    >
                      Publish
                    </button>
                  )}
                  {item.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() =>
                        statusMutation.mutate({ id: item.id, status: 'archived' })
                      }
                      className="text-xs text-amber-400 hover:underline"
                    >
                      Archive
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="inline-flex text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
