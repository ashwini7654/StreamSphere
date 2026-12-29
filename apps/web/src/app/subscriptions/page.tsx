'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard } from 'lucide-react';
import { ErrorState } from '@/components/ui/StateViews';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { Plan, Subscription } from '@/types/api';

export default function SubscriptionsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);

  const plansQuery = useQuery({
    queryKey: ['plans'],
    queryFn: () => apiFetch<{ plans: Plan[] }>('/api/v1/plans', { skipAuth: true }),
  });

  const subQuery = useQuery({
    queryKey: ['my-subscription'],
    queryFn: () =>
      apiFetch<{ active: Subscription | null; history: Subscription[] }>(
        '/api/v1/subscriptions/me'
      ),
    enabled: Boolean(user),
  });

  const checkoutMutation = useMutation({
    mutationFn: (planCode: string) =>
      apiFetch('/api/v1/subscriptions/checkout', {
        method: 'POST',
        body: JSON.stringify({ planCode }),
      }),
    onSuccess: () => {
      setMessage('Subscription activated via sandbox checkout.');
      void queryClient.invalidateQueries({ queryKey: ['my-subscription'] });
    },
    onError: (err) => {
      setMessage(err instanceof ApiError ? err.message : 'Checkout failed');
    },
  });

  const active = subQuery.data?.active;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Subscription Plans</h1>
        <p className="text-sm text-zinc-400">
          Choose a plan to unlock streaming and concurrent device slots.
        </p>
      </div>

      {user && active && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-5 text-sm">
          <div className="flex items-center gap-2 font-semibold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            Active Plan: {active.plan_name} ({active.max_concurrent_streams} concurrent streams)
          </div>
          <p className="mt-1 text-emerald-200/70">
            Current period ends: {new Date(active.current_period_end).toLocaleDateString()}
          </p>
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-950/30 p-4 text-sm text-indigo-200">
          {message}
        </div>
      )}

      {plansQuery.isError && <ErrorState message="Failed to load subscription plans." />}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {(plansQuery.data?.plans ?? []).map((plan) => {
          const isCurrent = active?.plan_code === plan.code;
          return (
            <div
              key={plan.id}
              className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6"
            >
              <div>
                <h2 className="text-lg font-bold text-white">{plan.name}</h2>
                <p className="mt-2 text-3xl font-extrabold text-indigo-400">
                  ${(plan.price_cents / 100).toFixed(2)}
                  <span className="text-sm font-normal text-zinc-400">
                    /{plan.billing_interval}
                  </span>
                </p>
                <p className="mt-3 text-sm text-zinc-300">
                  Up to <strong>{plan.max_concurrent_streams}</strong> concurrent stream
                  {plan.max_concurrent_streams > 1 ? 's' : ''}
                </p>
              </div>

              <div className="mt-6">
                {user ? (
                  <button
                    type="button"
                    disabled={isCurrent || checkoutMutation.isPending}
                    onClick={() => checkoutMutation.mutate(plan.code)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-400"
                  >
                    <CreditCard className="h-4 w-4" />
                    {isCurrent ? 'Current Plan' : `Select ${plan.name}`}
                  </button>
                ) : (
                  <Link
                    href="/login"
                    className="block w-full rounded-lg border border-zinc-700 py-2.5 text-center text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    Sign in to Subscribe
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
