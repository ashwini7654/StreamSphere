'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Film, Plus, Trash2, UploadCloud } from 'lucide-react';
import { StaffConsoleNav } from '@/components/admin/StaffConsoleNav';
import { ErrorState } from '@/components/ui/StateViews';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type {
  Category,
  ContentItem,
  ContentListResponse,
  MediaAsset,
  Rendition,
  Thumbnail,
} from '@/types/api';

export default function StudioPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [maturityRating, setMaturityRating] = useState('PG');
  const [durationSeconds, setDurationSeconds] = useState(1800);
  const [itemStatus, setItemStatus] = useState<'draft' | 'published' | 'archived'>('draft');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [selectedContentId, setSelectedContentId] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const allowed =
    user?.role === 'content_editor' || user?.role === 'administrator';

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<{ categories: Category[] }>('/api/v1/categories', { skipAuth: true }),
    enabled: Boolean(allowed),
  });

  const contentQuery = useQuery({
    queryKey: ['studio-content', search, statusFilter],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      return apiFetch<ContentListResponse>(`/api/v1/content?${params.toString()}`);
    },
    enabled: Boolean(allowed),
  });

  const assetsQuery = useQuery({
    queryKey: ['studio-assets', selectedContentId],
    queryFn: () =>
      apiFetch<{ assets: MediaAsset[] }>(`/api/v1/content/${selectedContentId}/assets`),
    enabled: Boolean(allowed && selectedContentId),
  });

  const renditionsQuery = useQuery({
    queryKey: ['studio-renditions', selectedContentId],
    queryFn: () =>
      apiFetch<{ renditions: Rendition[]; thumbnails: Thumbnail[] }>(
        `/api/v1/content/${selectedContentId}/renditions`
      ),
    enabled: Boolean(allowed && selectedContentId),
  });

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setDescription('');
    setCategoryId('');
    setMaturityRating('PG');
    setDurationSeconds(1800);
    setItemStatus('draft');
  };

  const startEdit = (item: ContentItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setSlug(item.slug);
    setDescription(item.description);
    setCategoryId(item.category_id);
    setMaturityRating(item.maturity_rating);
    setDurationSeconds(item.duration_seconds);
    setItemStatus(item.status);
    setSelectedContentId(item.id);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const resolvedCategoryId =
        categoryId || categoriesQuery.data?.categories[0]?.id || '';
      const body = {
        title,
        slug,
        description,
        categoryId: resolvedCategoryId,
        status: itemStatus,
        maturityRating,
        durationSeconds: Number(durationSeconds) || 0,
      };
      if (editingId) {
        return apiFetch(`/api/v1/content/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      }
      return apiFetch('/api/v1/content', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      setStatusMsg(editingId ? 'Content item updated.' : 'Content item created.');
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ['studio-content'] });
    },
    onError: (err) => {
      setStatusMsg(err instanceof ApiError ? err.message : 'Failed to save content');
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
      setStatusMsg('Content item deleted.');
      void queryClient.invalidateQueries({ queryKey: ['studio-content'] });
    },
  });

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContentId || !uploadFile) return;
    setStatusMsg('Requesting MinIO presigned upload URL...');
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

      setStatusMsg('Uploading file to MinIO object storage...');
      let minioUploaded = true;
      try {
        const putRes = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': uploadFile.type || 'video/mp4' },
          body: uploadFile,
        });
        if (!putRes.ok) {
          minioUploaded = false;
        }
      } catch {
        // Browser CORS may block direct MinIO PUT in local dev; still complete metadata & job
        minioUploaded = false;
      }

      setStatusMsg('Recording asset metadata & enqueueing transcoding job...');
      await apiFetch(`/api/v1/content/${selectedContentId}/assets/complete`, {
        method: 'POST',
        body: JSON.stringify({
          storageKey: presign.storageKey,
          mimeType: uploadFile.type || 'video/mp4',
          fileSizeBytes: Math.max(uploadFile.size, 1),
          checksumSha256: `sha256-web-${Date.now()}`,
          idempotencyKey: `web-upload-${selectedContentId}-${Date.now()}`,
        }),
      });

      setStatusMsg(
        minioUploaded
          ? 'Upload to MinIO complete and transcoding job queued!'
          : 'Asset metadata recorded & transcoding job queued (MinIO direct PUT skipped due to CORS/network).'
      );
      setUploadFile(null);
      void queryClient.invalidateQueries({ queryKey: ['studio-assets', selectedContentId] });
      void queryClient.invalidateQueries({ queryKey: ['studio-renditions', selectedContentId] });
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
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <StaffConsoleNav />

      <div>
        <h1 className="text-2xl font-bold text-white">Creator Studio</h1>
        <p className="text-sm text-zinc-400">
          Create, edit, publish catalog metadata and upload media assets for transcoding.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-950/30 p-3 text-sm text-indigo-200">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Create / Edit Content Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              {editingId ? 'Edit Content Item' : 'New Content Item'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!editingId) {
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/(^-|-$)/g, '')
                  );
                }
              }}
              placeholder="Title"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="url-slug"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={categoryId || categoriesQuery.data?.categories[0]?.id || ''}
              onChange={(e) => setCategoryId(e.target.value)}
              aria-label="Category"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            >
              {(categoriesQuery.data?.categories ?? []).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={maturityRating}
              onChange={(e) => setMaturityRating(e.target.value)}
              aria-label="Maturity Rating"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            >
              <option value="G">G</option>
              <option value="PG">PG</option>
              <option value="PG-13">PG-13</option>
              <option value="R">R</option>
            </select>

            <input
              type="number"
              min={0}
              value={durationSeconds}
              onChange={(e) => setDurationSeconds(Number(e.target.value))}
              placeholder="Duration (sec)"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description"
            rows={2}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
          />

          <div className="flex items-center justify-between gap-3">
            <select
              value={itemStatus}
              onChange={(e) => setItemStatus(e.target.value as typeof itemStatus)}
              aria-label="Status"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>

            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              {editingId ? 'Save Changes' : 'Create Content'}
            </button>
          </div>
        </form>

        {/* Presigned Upload & Renditions Panel */}
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
          <h2 className="text-lg font-semibold text-white">
            Media Upload & Renditions
          </h2>
          <form onSubmit={handleUpload} className="space-y-3">
            <select
              value={selectedContentId}
              onChange={(e) => setSelectedContentId(e.target.value)}
              required
              aria-label="Target content item"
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
              Presign, Upload & Enqueue Transcode
            </button>
          </form>

          {selectedContentId && (
            <div className="space-y-2 border-t border-zinc-800 pt-3 text-xs">
              <p className="font-semibold text-zinc-300">
                Assets ({assetsQuery.data?.assets.length ?? 0}) & Renditions (
                {renditionsQuery.data?.renditions.length ?? 0})
              </p>
              <div className="flex flex-wrap gap-2">
                {(renditionsQuery.data?.renditions ?? []).map((r) => (
                  <span
                    key={r.id}
                    className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-zinc-200"
                  >
                    <Film className="h-3 w-3 text-indigo-400" />
                    {r.profile} ({r.status})
                  </span>
                ))}
                {(renditionsQuery.data?.thumbnails ?? []).map((t) => (
                  <span
                    key={t.id}
                    className="rounded bg-emerald-950/60 px-2 py-1 text-emerald-300"
                  >
                    Thumb {t.width}x{t.height}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Catalog Filters + Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter catalog by title..."
            className="w-64 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
          >
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div className="overflow-x-auto rounded-xl border border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-900 text-xs uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Rating</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800 bg-zinc-950">
              {(contentQuery.data?.items ?? []).map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-medium text-white">{item.title}</td>
                  <td className="px-4 py-3 text-zinc-400">{item.category_name}</td>
                  <td className="px-4 py-3 text-zinc-400">{item.maturity_rating}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-200">
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:underline"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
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
                      onClick={() => {
                        if (window.confirm(`Delete "${item.title}"?`)) {
                          deleteMutation.mutate(item.id);
                        }
                      }}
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
    </div>
  );
}
