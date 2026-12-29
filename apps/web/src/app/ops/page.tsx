'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { ErrorState } from '@/components/ui/StateViews';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { ProcessingJob } from '@/types/api';

export default function MediaOpsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const allowed = user?.role === 'media_ops' || user?.role === 'administrator';

  const jobsQuery = useQuery({
    queryKey: ['processing-jobs'],
    queryFn: () => apiFetch<{ jobs: ProcessingJob[] }>('/api/v1/processing-jobs'),
    enabled: Boolean(allowed),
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

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Media Operations</h1>
        <p className="text-sm text-zinc-400">
          Monitor transcoding jobs and retry failed or dead-lettered items.
        </p>
      </div>

      {jobsQuery.isError && <ErrorState message="Failed to load processing jobs." />}

      <div className="overflow-x-auto rounded-xl border border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-900 text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Storage Key</th>
              <th className="px-4 py-3">Job Type</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Attempts</th>
              <th className="px-4 py-3">Last Error</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800 bg-zinc-950">
            {(jobsQuery.data?.jobs ?? []).map((job) => (
              <tr key={job.id}>
                <td className="px-4 py-3 font-mono text-xs text-zinc-300">
                  {job.storage_key}
                </td>
                <td className="px-4 py-3 text-zinc-300">{job.job_type}</td>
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
