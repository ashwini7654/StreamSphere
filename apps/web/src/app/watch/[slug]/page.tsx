'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { PlaybackErrorBanner } from '@/components/player/PlaybackErrorBanner';
import { API_BASE_URL, ApiError, apiFetch } from '@/lib/api';
import type { ContentItem, PlaybackSessionStartResponse } from '@/types/api';

export default function WatchPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [session, setSession] = useState<PlaybackSessionStartResponse | null>(null);
  const [content, setContent] = useState<ContentItem | null>(null);
  const [midSessionError, setMidSessionError] = useState<{
    status: number;
    code?: string;
    message?: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const raw = window.sessionStorage.getItem(`streamsphere_session_${slug}`);
      if (raw) {
        try {
          setSession(JSON.parse(raw) as PlaybackSessionStartResponse);
        } catch {
          // ignore
        }
      }
    }
    void apiFetch<{ item: ContentItem }>(`/api/v1/content/${slug}`)
      .then((res) => setContent(res.item))
      .catch(() => {});
  }, [slug]);

  // Periodic heartbeat every 15s + StrictMode-safe DELETE on real unmount
  useEffect(() => {
    if (!session) return;
    const sessionId = session.sessionId;

    if (cleanupTimerRef.current) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    const interval = setInterval(async () => {
      try {
        const positionSeconds = Math.floor(videoRef.current?.currentTime || 0);
        const durationSeconds = Math.floor(
          videoRef.current?.duration || content?.duration_seconds || 0
        );
        await apiFetch(`/api/v1/playback/sessions/${sessionId}/heartbeat`, {
          method: 'POST',
          body: JSON.stringify({ positionSeconds, durationSeconds }),
        });
      } catch (err) {
        if (err instanceof ApiError) {
          setMidSessionError({
            status: err.status,
            code: err.code,
            message: err.message,
          });
        }
      }
    }, 15_000);

    return () => {
      clearInterval(interval);
      cleanupTimerRef.current = setTimeout(() => {
        void apiFetch(`/api/v1/playback/sessions/${sessionId}`, {
          method: 'DELETE',
        }).catch(() => {});
      }, 150);
    };
  }, [session, content?.duration_seconds]);

  if (!session) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-12">
        <PlaybackErrorBanner
          status={401}
          message="No active playback session found. Start playback from the title page."
        />
        <Link
          href={`/content/${slug}`}
          className="inline-flex items-center gap-2 text-sm text-indigo-400 hover:text-indigo-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Title
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between">
        <Link
          href={`/content/${slug}`}
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {content?.title || slug}
        </Link>
        <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
          HD Adaptive Stream
        </span>
      </div>

      {midSessionError ? (
        <div className="space-y-4">
          <PlaybackErrorBanner
            status={midSessionError.status}
            code={midSessionError.code}
            message={midSessionError.message}
          />
          <Link
            href={`/content/${slug}`}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-800 px-4 py-2 text-sm text-white hover:bg-zinc-700"
          >
            <RefreshCw className="h-4 w-4" />
            Resume Playback
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl">
          <video
            ref={videoRef}
            controls
            autoPlay
            playsInline
            className="w-full aspect-video object-contain bg-black"
            src={`${API_BASE_URL}${session.playbackUrl}`}
          >
            Your browser does not support HTML5 video playback.
          </video>
        </div>
      )}

      <div className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3 text-xs text-zinc-400">
        <span>{content?.title || slug}</span>
        <span>Watch progress saved automatically</span>
      </div>
    </div>
  );
}
