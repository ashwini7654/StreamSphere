'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Plus, Search, Trash2 } from 'lucide-react';
import { StaffConsoleNav } from '@/components/admin/StaffConsoleNav';
import { ErrorState } from '@/components/ui/StateViews';
import { apiFetch, mediaFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type {
  AdminEntitlement,
  AdminUserSummary,
  AnalyticsOverview,
  AuditLogEntry,
  ContentListResponse,
  Plan,
  Subscription,
} from '@/types/api';

export default function AdminPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [userSearch, setUserSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<AdminUserSummary | null>(null);
  const [grantContentId, setGrantContentId] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const allowed =
    user?.role === 'subscription_support' || user?.role === 'administrator';

  const analyticsQuery = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () => mediaFetch<AnalyticsOverview>('/api/v1/analytics/overview'),
    enabled: Boolean(allowed),
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users', userSearch],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '25' });
      if (userSearch.trim()) params.set('search', userSearch.trim());
      return apiFetch<{ users: AdminUserSummary[] }>(
        `/api/v1/admin/users?${params.toString()}`
      );
    },
    enabled: Boolean(allowed),
  });

  const plansQuery = useQuery({
    queryKey: ['plans'],
    queryFn: () => apiFetch<{ plans: Plan[] }>('/api/v1/plans', { skipAuth: true }),
    enabled: Boolean(allowed),
  });

  const contentQuery = useQuery({
    queryKey: ['admin-content-list'],
    queryFn: () => apiFetch<ContentListResponse>('/api/v1/content?limit=50'),
    enabled: Boolean(allowed),
  });

  const userSubsQuery = useQuery({
    queryKey: ['admin-user-subs', selectedUser?.id],
    queryFn: () =>
      apiFetch<{ subscriptions: Subscription[] }>(
        `/api/v1/admin/users/${selectedUser!.id}/subscriptions`
      ),
    enabled: Boolean(allowed && selectedUser),
  });

  const userEntsQuery = useQuery({
    queryKey: ['admin-user-ents', selectedUser?.id],
    queryFn: () =>
      apiFetch<{ entitlements: AdminEntitlement[] }>(
        `/api/v1/admin/users/${selectedUser!.id}/entitlements`
      ),
    enabled: Boolean(allowed && selectedUser),
  });

  const auditLogsQuery = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => apiFetch<{ logs: AuditLogEntry[] }>('/api/v1/admin/audit-logs'),
    enabled: Boolean(allowed),
  });

  const updateSubMutation = useMutation({
    mutationFn: ({
      id,
      status,
      planCode,
      currentPeriodEnd,
    }: {
      id: string;
      status: string;
      planCode?: string;
      currentPeriodEnd?: string;
    }) =>
      apiFetch(`/api/v1/admin/subscriptions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, planCode, currentPeriodEnd }),
      }),
    onSuccess: () => {
      setFeedback('Subscription updated and logged to audit_logs.');
      void queryClient.invalidateQueries({ queryKey: ['admin-user-subs', selectedUser?.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    },
  });

  const grantEntitlementMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/admin/users/${selectedUser!.id}/entitlements`, {
        method: 'POST',
        body: JSON.stringify({
          contentId: grantContentId,
          source: 'manual',
        }),
      }),
    onSuccess: () => {
      setFeedback('Content entitlement granted.');
      setGrantContentId('');
      void queryClient.invalidateQueries({ queryKey: ['admin-user-ents', selectedUser?.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    },
  });

  const revokeEntitlementMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/admin/entitlements/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setFeedback('Entitlement revoked.');
      void queryClient.invalidateQueries({ queryKey: ['admin-user-ents', selectedUser?.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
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
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <StaffConsoleNav />

      <div className="flex items-center gap-3">
        <BarChart3 className="h-6 w-6 text-emerald-400" />
        <div>
          <h1 className="text-2xl font-bold text-white">Admin & Support Console</h1>
          <p className="text-sm text-zinc-400">
            Viewing analytics, user subscriptions, entitlements, and immutable audit logs.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 text-sm text-emerald-200">
          {feedback}
        </div>
      )}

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

      {/* Users Table & Selected User Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/40 p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-white">Users</h2>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search email..."
                className="w-52 rounded-lg border border-zinc-700 bg-zinc-950 py-1.5 pl-8 pr-3 text-sm text-white"
              />
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-950">
            {(usersQuery.data?.users ?? []).map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setSelectedUser(u)}
                className={`flex w-full items-center justify-between p-3 text-left text-sm transition ${
                  selectedUser?.id === u.id
                    ? 'bg-indigo-950/40'
                    : 'hover:bg-zinc-900'
                }`}
              >
                <div>
                  <p className="font-medium text-white">{u.email}</p>
                  <p className="text-xs text-zinc-400">Role: {u.role}</p>
                </div>
                <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                  {u.plan_name ? `${u.plan_name} (${u.subscription_status})` : 'No plan'}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Selected User Subscription & Entitlements */}
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/40 p-6">
          <h2 className="text-lg font-semibold text-white">
            {selectedUser
              ? `Manage: ${selectedUser.email}`
              : 'Select a user to manage'}
          </h2>

          {selectedUser && (
            <>
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase text-zinc-400">
                  Subscriptions
                </h3>
                {(userSubsQuery.data?.subscriptions ?? []).map((sub) => (
                  <div
                    key={sub.id}
                    className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">
                        {sub.plan_name || sub.plan_code} —{' '}
                        <span className="uppercase text-indigo-300">{sub.status}</span>
                      </span>
                      <span className="text-xs text-zinc-400">
                        Ends {new Date(sub.current_period_end).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(plansQuery.data?.plans ?? []).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            updateSubMutation.mutate({
                              id: sub.id,
                              status: 'active',
                              planCode: p.code,
                              currentPeriodEnd: new Date(
                                Date.now() + 30 * 86400_000
                              ).toISOString(),
                            })
                          }
                          className="rounded border border-indigo-700 px-2 py-1 text-xs text-indigo-300 hover:bg-indigo-950"
                        >
                          Set {p.name} (Active 30d)
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateSubMutation.mutate({ id: sub.id, status: 'expired' })
                        }
                        className="rounded border border-rose-700 px-2 py-1 text-xs text-rose-300 hover:bg-rose-950"
                      >
                        Expire
                      </button>
                    </div>
                  </div>
                ))}
                {userSubsQuery.data?.subscriptions.length === 0 && (
                  <p className="text-xs text-zinc-500">No subscription history.</p>
                )}
              </div>

              <div className="space-y-2 border-t border-zinc-800 pt-4">
                <h3 className="text-xs font-semibold uppercase text-zinc-400">
                  Direct Content Entitlements
                </h3>
                <div className="flex gap-2">
                  <select
                    value={grantContentId}
                    onChange={(e) => setGrantContentId(e.target.value)}
                    className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                  >
                    <option value="">Select title to grant...</option>
                    {(contentQuery.data?.items ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!grantContentId || grantEntitlementMutation.isPending}
                    onClick={() => grantEntitlementMutation.mutate()}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Grant
                  </button>
                </div>

                <div className="space-y-1.5">
                  {(userEntsQuery.data?.entitlements ?? []).map((ent) => (
                    <div
                      key={ent.id}
                      className="flex items-center justify-between rounded bg-zinc-950 px-3 py-2 text-xs"
                    >
                      <span className="text-zinc-200">
                        {ent.content_title || ent.plan_code || ent.id} ({ent.source})
                      </span>
                      <button
                        type="button"
                        onClick={() => revokeEntitlementMutation.mutate(ent.id)}
                        className="text-rose-400 hover:text-rose-300"
                        aria-label="Revoke entitlement"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Audit Logs */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-white">Recent Immutable Audit Logs</h2>
        <div className="overflow-x-auto rounded-xl border border-zinc-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-900 uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Entity</th>
                <th className="px-4 py-2.5">Request ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800 bg-zinc-950">
              {(auditLogsQuery.data?.logs ?? []).map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 text-zinc-400">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 text-zinc-300">
                    {log.actor_email || 'system'}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-indigo-300">{log.action}</td>
                  <td className="px-4 py-2.5 text-zinc-400">
                    {log.entity_type}:{log.entity_id.slice(0, 8)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-zinc-500">
                    {log.request_id.slice(0, 12)}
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
