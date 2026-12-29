'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Clapperboard, Cpu, Shield } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

export function StaffConsoleNav() {
  const { user } = useAuth();
  const pathname = usePathname();

  const tabs = [
    {
      href: '/studio',
      label: 'Studio (Catalog & Upload)',
      icon: Clapperboard,
      allowed: user?.role === 'content_editor' || user?.role === 'administrator',
    },
    {
      href: '/ops',
      label: 'Media Ops (Jobs & Retries)',
      icon: Cpu,
      allowed: user?.role === 'media_ops' || user?.role === 'administrator',
    },
    {
      href: '/admin',
      label: 'Admin (Users & Billing)',
      icon: Shield,
      allowed: user?.role === 'subscription_support' || user?.role === 'administrator',
    },
  ].filter((t) => t.allowed);

  if (tabs.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-4">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              active
                ? 'bg-indigo-600 text-white'
                : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
