'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Search, Shield, User as UserIcon } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

export function Navbar() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [search, setSearch] = useState('');

  const canAccessStudio =
    user?.role === 'content_editor' || user?.role === 'administrator';
  const canAccessOps =
    user?.role === 'media_ops' || user?.role === 'administrator';
  const canAccessAdmin =
    user?.role === 'subscription_support' || user?.role === 'administrator';

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/browse?search=${encodeURIComponent(q)}` : '/browse');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#090b10]/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white"
          >
            <img
              src="/logo.jpg"
              alt="StreamSphere Logo"
              className="h-8 w-8 rounded-lg object-cover ring-1 ring-indigo-500/40"
            />
            <span>StreamSphere</span>
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-5 text-sm font-medium text-zinc-300">
            <Link href="/" className="hover:text-white transition-colors">
              Discover
            </Link>
            <Link href="/browse" className="hover:text-white transition-colors">
              Browse
            </Link>
            <Link href="/playlists" className="hover:text-white transition-colors">
              My Playlists
            </Link>
            <Link href="/subscriptions" className="hover:text-white transition-colors">
              Subscriptions
            </Link>
            {canAccessStudio && (
              <Link
                href="/studio"
                className="text-indigo-300 hover:text-indigo-200 transition-colors"
              >
                Studio
              </Link>
            )}
            {canAccessOps && (
              <Link
                href="/ops"
                className="text-amber-300 hover:text-amber-200 transition-colors"
              >
                Media Ops
              </Link>
            )}
            {canAccessAdmin && (
              <Link
                href="/admin"
                className="flex items-center gap-1 text-emerald-300 hover:text-emerald-200 transition-colors"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <form onSubmit={handleSearch} className="relative hidden sm:block">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search titles..."
              aria-label="Search titles"
              className="w-48 rounded-lg border border-zinc-800 bg-zinc-900/80 py-1.5 pl-8 pr-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none lg:w-64"
            />
          </form>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/account"
                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 hover:border-zinc-700"
              >
                <UserIcon className="h-4 w-4 text-indigo-400" />
                <span className="max-w-[120px] truncate">{user.email}</span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-300 hover:text-white"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
              >
                Sign Up
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
