import React from 'react';
import Link from 'next/link';
import { AlertTriangle, Lock, MonitorOff } from 'lucide-react';

interface PlaybackErrorBannerProps {
  status: number;
  code?: string;
  message?: string;
}

export function PlaybackErrorBanner({
  status,
  code,
  message,
}: PlaybackErrorBannerProps) {
  if (status === 401) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-sm text-amber-200"
      >
        <div className="flex items-start gap-3">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div className="space-y-2">
            <p className="font-semibold">Sign in required to stream</p>
            <p className="text-amber-200/80">
              {message || 'Please sign in with an active subscription to start playback.'}
            </p>
            <Link
              href="/login"
              className="inline-block rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (status === 403 || code === 'ENTITLEMENT_REQUIRED') {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div className="space-y-2">
            <p className="font-semibold">Active subscription required</p>
            <p className="text-rose-200/80">
              {message || 'Your subscription has expired or is inactive. Renew to resume streaming.'}
            </p>
            <Link
              href="/subscriptions"
              className="inline-block rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
            >
              View Subscription Plans
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (status === 409 || code === 'MAX_CONCURRENT_STREAMS_REACHED') {
    return (
      <div
        role="alert"
        className="rounded-xl border border-orange-500/40 bg-orange-950/30 p-4 text-sm text-orange-200"
      >
        <div className="flex items-start gap-3">
          <MonitorOff className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
          <div className="space-y-1">
            <p className="font-semibold">Concurrent stream limit reached</p>
            <p className="text-orange-200/80">
              {message ||
                'Your plan has reached its maximum concurrent streams. Stop playback on another device or upgrade your plan.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="rounded-xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200"
    >
      <p className="font-semibold">Playback Error</p>
      <p className="mt-1 text-red-200/80">{message || 'Unable to start playback session.'}</p>
    </div>
  );
}
