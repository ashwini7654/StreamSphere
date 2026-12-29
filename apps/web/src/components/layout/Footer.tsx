import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-zinc-800/80 bg-[#07090d] py-8 text-sm text-zinc-400">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
        <p>© {new Date().getFullYear()} StreamSphere. Video Content & Entitlements Platform.</p>
        <div className="flex items-center gap-6">
          <Link href="/browse" className="hover:text-zinc-200">
            Catalog
          </Link>
          <Link href="/subscriptions" className="hover:text-zinc-200">
            Plans
          </Link>
          <Link href="/account" className="hover:text-zinc-200">
            Account
          </Link>
        </div>
      </div>
    </footer>
  );
}
