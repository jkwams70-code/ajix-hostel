'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AppLogo from '@/components/ui/AppLogo';
import BrandWordmark from '@/components/ui/BrandWordmark';

function getSafePath(value: string | null): string {
  if (!value || !value.startsWith('/')) {
    return '/admin-panel';
  }

  return value;
}

export default function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const nextPath = useMemo(
    () => getSafePath(searchParams.get('next')),
    [searchParams]
  );

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const payload = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? 'Login failed. Please try again.');
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-50 via-slate-50 to-amber-50 flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-white border border-slate-100 shadow-sm rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-5">
          <AppLogo size={34} />
          <div>
            <BrandWordmark
              titleClassName="text-slate-900"
              xClassName="text-gradient"
              subtitleClassName="text-slate-500"
            />
            <h1 className="font-display text-sm font-black text-violet-700 mt-1">ADMIN</h1>
            <p className="text-xs text-slate-500">Restricted access</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-password" className="label-text">Admin Password</label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="input-field"
              placeholder="Enter admin password"
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full justify-center"
          >
            {submitting ? 'Signing in...' : 'Sign In as Admin'}
          </button>
        </form>

        <div className="mt-4 text-center">
          <Link href="/homepage" className="text-xs font-semibold text-slate-500 hover:text-slate-700">
            Back to homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
