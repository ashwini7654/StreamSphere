'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Clock, ShieldCheck } from 'lucide-react';
import { EmptyState } from '@/components/ui/StateViews';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { Subscription, WatchHistoryItem } from '@/types/api';

export default function AccountPage() {
  const { user } = useAuth();

  const subQuery = useQuery({
    queryKey: ['my-subscription'],
    queryFn: () =>
      apiFetch<{ active: Subscription | null; history: Subscription[] }>(
        '/api/v1/subscriptions/me'
      ),
    enabled: Boolean(user),
  });

  const historyQuery = useQuery({
    queryKey: ['watch-history'],
    queryFn: () => apiFetch<{ history: WatchHistoryItem[] }>('/api/v1/watch-history'),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <EmptyState
          title="Not signed in"
          description="Sign in to view your profile, subscription status, and watch history."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
        <h1 className="text-2xl font-bold text-white">Account Profile</h1>
        <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div>
            <span className="text-zinc-400">Email</span>
            <p className="font-medium text-white">{user.email}</p>
          </div>
          <div>
            <span className="text-zinc-400">Role</span>
            <p className="flex items-center gap-1 font-medium text-indigo-300">
              <ShieldCheck className="h-4 w-4" />
              {user.role}
            </p>
          </div>
          <div>
            <span className="text-zinc-400">Subscription</span>
            <p className="font-medium text-white">
              {subQuery.data?.active ? (
                <span className="text-emerald-400">
                  {subQuery.data.active.plan_name} (Active)
                </span>
              ) : (
                <Link href="/subscriptions" className="text-indigo-400 hover:underline">
                  No active plan — Subscribe
                </Link>
              )}
            </p>
          </div>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-white">Watch History</h2>
        {(historyQuery.data?.history ?? []).length === 0 ? (
          <EmptyState
            title="No watch history yet"
            description="Titles you stream will appear here so you can resume anytime."
          />
        ) : (
          <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-900/40">
            {historyQuery.data!.history.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-4 text-sm"
              >
                <div>
                  <Link
                    href={`/content/${item.slug}`}
                    className="font-semibold text-white hover:text-indigo-300"
                  >
                    {item.title}
                  </Link>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400">
                    <Clock className="h-3.5 w-3.5" />
                    {item.completed
                      ? 'Completed'
                      : `Stopped at ${Math.floor(item.position_seconds / 60)}m ${
                          item.position_seconds % 60
                        }s`}
                  </p>
                </div>
                <Link
                  href={`/content/${item.slug}`}
                  className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  Resume
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
