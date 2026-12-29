'use client';

import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BarChart3, Search } from 'lucide-react';
import { ErrorState } from '@/components/ui/StateViews';
import { apiFetch, mediaFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { AnalyticsOverview, Subscription } from '@/types/api';

export default function AdminPage() {
  const { user } = useAuth();
  const [lookupUserId, setLookupUserId] = useState('');
  const [queriedUserId, setQueriedUserId] = useState('');

  const allowed =
    user?.role === 'subscription_support' || user?.role === 'administrator';

  const analyticsQuery = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () => mediaFetch<AnalyticsOverview>('/api/v1/analytics/overview'),
    enabled: Boolean(allowed),
  });

  const userSubsQuery = useQuery({
    queryKey: ['admin-user-subs', queriedUserId],
    queryFn: () =>
      apiFetch<{ subscriptions: Subscription[] }>(
        `/api/v1/admin/users/${queriedUserId}/subscriptions`
      ),
    enabled: Boolean(allowed && queriedUserId),
  });

  const updateSubMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/v1/admin/subscriptions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      void userSubsQuery.refetch();
    },
  });

  if (!allowed) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorState message="Access denied. Admin requires subscription_support or administrator role." />
      </div>
    );
  }

  const stats = analyticsQuery.data;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex items-center gap-3">
        <BarChart3 className="h-6 w-6 text-emerald-400" />
        <div>
          <h1 className="text-2xl font-bold text-white">Admin & Support Console</h1>
          <p className="text-sm text-zinc-400">
            Platform viewing analytics and subscription support tools.
          </p>
        </div>
      </div>

      {/* Analytics Cards */}
      {stats && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
            <p className="text-xs text-zinc-400">Total Views</p>
            <p className="mt-1 text-2xl font-bold text-white">{stats.total_views}</p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
            <p className="text-xs text-zinc-400">Avg Completion</p>
            <p className="mt-1 text-2xl font-bold text-indigo-400">
              {Math.round(stats.avg_completion_rate * 100)}%
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
            <p className="text-xs text-zinc-400">Active Subscriptions</p>
            <p className="mt-1 text-2xl font-bold text-emerald-400">
              {stats.subscriptions.active}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
            <p className="text-xs text-zinc-400">Expired Subscriptions</p>
            <p className="mt-1 text-2xl font-bold text-rose-400">
              {stats.subscriptions.expired}
            </p>
          </div>
        </div>
      )}

      {/* User Subscription Lookup */}
      <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/40 p-6">
        <h2 className="text-lg font-semibold text-white">User Subscription Lookup</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQueriedUserId(lookupUserId.trim());
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={lookupUserId}
            onChange={(e) => setLookupUserId(e.target.value)}
            placeholder="Enter User UUID..."
            className="w-full max-w-md rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <Search className="h-4 w-4" />
            Lookup
          </button>
        </form>

        {userSubsQuery.data && (
          <div className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-950">
            {userSubsQuery.data.subscriptions.length === 0 ? (
              <p className="p-4 text-sm text-zinc-400">No subscriptions found.</p>
            ) : (
              userSubsQuery.data.subscriptions.map((sub) => (
                <div
                  key={sub.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 text-sm"
                >
                  <div>
                    <p className="font-semibold text-white">
                      {sub.plan_name || sub.plan_code} —{' '}
                      <span className="uppercase text-indigo-300">{sub.status}</span>
                    </p>
                    <p className="text-xs text-zinc-400">
                      Ends {new Date(sub.current_period_end).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateSubMutation.mutate({ id: sub.id, status: 'active' })
                      }
                      className="rounded border border-emerald-700 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-950"
                    >
                      Activate
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSubMutation.mutate({ id: sub.id, status: 'expired' })
                      }
                      className="rounded border border-rose-700 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950"
                    >
                      Expire
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
