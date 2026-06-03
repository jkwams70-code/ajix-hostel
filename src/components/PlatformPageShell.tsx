import React from 'react';
import Link from 'next/link';
import PublicTopbar from '@/components/PublicTopbar';
import HomepageFooter from '@/app/homepage/components/HomepageFooter';

type PlatformPageShellProps = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
};

export default function PlatformPageShell({
  title,
  subtitle,
  children,
}: PlatformPageShellProps) {
  return (
    <div className="min-h-screen bg-slate-50">
      <PublicTopbar />
      <main className="max-w-screen-lg mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="mb-6">
          <Link href="/homepage" className="text-sm font-semibold text-violet-700 hover:text-violet-900">
            Back to Homepage
          </Link>
        </div>

        <article className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 sm:p-8">
          <header className="mb-8">
            <h1 className="font-display text-3xl sm:text-4xl font-black text-slate-900">{title}</h1>
            <p className="mt-3 text-slate-600 leading-relaxed">{subtitle}</p>
          </header>
          <div className="space-y-6 text-slate-700 leading-relaxed">{children}</div>
        </article>
      </main>
      <HomepageFooter />
    </div>
  );
}
