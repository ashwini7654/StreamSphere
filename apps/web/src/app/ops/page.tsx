'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { StaffConsoleNav } from '@/components/admin/StaffConsoleNav';
import { ErrorState } from '@/components/ui/StateViews';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { ProcessingJobsResponse } from '@/types/api';

const STATUS_FILTERS = ['', 'queued', 'running', 'completed', 'failed', 'dead_letter'] as const;

export default function MediaOpsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const allowed = user?.role === 'media_ops' || user?.role === 'administrator';

  const jobsQuery = useQuery({
    queryKey: ['processing-jobs', statusFilter],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      return apiFetch<ProcessingJobsResponse>(`/api/v1/processing-jobs?${params.toString()}`);
    },
    enabled: Boolean(allowed),
    refetchInterval: autoRefresh ? 10_000 : false,
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/processing-jobs/${id}/retry`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['processing-jobs'] });
    },
  });

  if (!allowed) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorState message="Access denied. Media Ops requires media_ops or administrator role." />
      </div>
    );
  }

  const summary = jobsQuery.data?.summary ?? {
    queued: 0,
    running: 0,
    completed: 0,
    failed: 0,
    dead_letter: 0,
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <StaffConsoleNav />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Media Operations</h1>
          <p className="text-sm text-zinc-400">
            Monitor transcoding jobs and retry failed or dead-lettered items.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded border-zinc-700"
            />
            Auto-refresh (10s)
          </label>
          <button
            type="button"
            onClick={() => void jobsQuery.refetch()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(['queued', 'running', 'completed', 'failed', 'dead_letter'] as const).map((st) => (
          <div
            key={st}
            className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4"
          >
            <p className="text-xs uppercase text-zinc-400">{st.replace('_', ' ')}</p>
            <p className="mt-1 text-2xl font-bold text-white">{summary[st] ?? 0}</p>
          </div>
        ))}
      </div>

      {/* Filter Chips */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((st) => (
          <button
            key={st || 'all'}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              statusFilter === st
                ? 'bg-indigo-600 text-white'
                : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            {st ? st.replace('_', ' ') : 'All Jobs'}
          </button>
        ))}
      </div>

      {jobsQuery.isError && <ErrorState message="Failed to load processing jobs." />}

      <div className="overflow-x-auto rounded-xl border border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-900 text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Content</th>
              <th className="px-4 py-3">Idempotency Key</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Attempts</th>
              <th className="px-4 py-3">Last Error</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800 bg-zinc-950">
            {(jobsQuery.data?.jobs ?? []).map((job) => (
              <tr key={job.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-white">
                    {job.content_title || 'Untitled'}
                  </p>
                  <p className="font-mono text-xs text-zinc-500">{job.storage_key}</p>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-zinc-400">
                  {job.idempotency_key}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${
                      job.status === 'completed'
                        ? 'bg-emerald-950 text-emerald-300'
                        : job.status === 'dead_letter' || job.status === 'failed'
                        ? 'bg-rose-950 text-rose-300'
                        : 'bg-zinc-800 text-zinc-200'
                    }`}
                  >
                    {job.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-zinc-400">
                  {job.attempt_count}/{job.max_attempts}
                </td>
                <td className="max-w-xs truncate px-4 py-3 text-xs text-rose-300">
                  {job.last_error || '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  {(job.status === 'failed' || job.status === 'dead_letter') && (
                    <button
                      type="button"
                      disabled={retryMutation.isPending}
                      onClick={() => retryMutation.mutate(job.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-500"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Retry
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
