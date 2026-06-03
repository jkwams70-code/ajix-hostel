'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Users, GraduationCap, Star } from 'lucide-react';

const ALL_SCHOOLS_FILTER = 'All';
const SEARCH_DEBOUNCE_MS = 300;
const STATS_CACHE_KEY = 'ajix_home_stats_cache_v1';

type StatsPayload = {
  totalCatalogListings: number;
  verifiedAgents: number;
  universitiesCovered: number;
  studentReviews: number;
};

type StatsApiResponse = { data?: Partial<StatsPayload> };

const FALLBACK_STATS: StatsPayload = {
  totalCatalogListings: 0,
  verifiedAgents: 0,
  universitiesCovered: 0,
  studentReviews: 0,
};

const formatter = new Intl.NumberFormat('en-US');

function formatValue(value: number, withPlus: boolean): string {
  const formatted = formatter.format(value);
  return withPlus ? `${formatted}+` : formatted;
}

interface StatsBarProps {
  schoolFilter: string;
  searchQuery: string;
}

export default function StatsBar({ schoolFilter, searchQuery }: StatsBarProps) {
  const [statsData, setStatsData] = useState<StatsPayload>(FALLBACK_STATS);
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const raw = window.localStorage.getItem(STATS_CACHE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as StatsPayload;
      if (
        typeof parsed?.totalCatalogListings === 'number' &&
        typeof parsed?.verifiedAgents === 'number' &&
        typeof parsed?.universitiesCovered === 'number' &&
        typeof parsed?.studentReviews === 'number'
      ) {
        setStatsData(parsed);
      }
    } catch {
      // Ignore cache parse failures.
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [searchQuery]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadFilteredStats() {
      try {
        const params = new URLSearchParams();
        params.set('school', schoolFilter || ALL_SCHOOLS_FILTER);
        if (debouncedQuery) {
          params.set('q', debouncedQuery);
        }

        const response = await fetch(`/api/stats?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });

        if (!response.ok) {
          return;
        }

        const payload = (await response.json()) as StatsApiResponse;
        if (!payload.data) {
          return;
        }

        setStatsData({
          totalCatalogListings:
            payload.data.totalCatalogListings ?? FALLBACK_STATS.totalCatalogListings,
          verifiedAgents: payload.data.verifiedAgents ?? FALLBACK_STATS.verifiedAgents,
          universitiesCovered:
            payload.data.universitiesCovered ?? FALLBACK_STATS.universitiesCovered,
          studentReviews: payload.data.studentReviews ?? FALLBACK_STATS.studentReviews,
        });
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(
            STATS_CACHE_KEY,
            JSON.stringify({
              totalCatalogListings:
                payload.data.totalCatalogListings ?? FALLBACK_STATS.totalCatalogListings,
              verifiedAgents: payload.data.verifiedAgents ?? FALLBACK_STATS.verifiedAgents,
              universitiesCovered:
                payload.data.universitiesCovered ?? FALLBACK_STATS.universitiesCovered,
              studentReviews: payload.data.studentReviews ?? FALLBACK_STATS.studentReviews,
            })
          );
        }
      } catch {
        // Keep fallback values in the UI on failure.
      }
    }

    loadFilteredStats();

    return () => {
      controller.abort();
    };
  }, [schoolFilter, debouncedQuery]);

  const stats = useMemo(
    () => [
      {
        id: 'stat-listings',
        icon: Building2,
        value: formatValue(statsData.totalCatalogListings, true),
        label: 'Active Hostel Listings',
        color: 'text-violet-600',
        bg: 'bg-violet-50',
      },
      {
        id: 'stat-agents',
        icon: Users,
        value: formatValue(statsData.verifiedAgents, false),
        label: 'Verified Agents',
        color: 'text-amber-600',
        bg: 'bg-amber-50',
      },
      {
        id: 'stat-schools',
        icon: GraduationCap,
        value: formatValue(statsData.universitiesCovered, false),
        label: 'Universities Covered',
        color: 'text-emerald-600',
        bg: 'bg-emerald-50',
      },
      {
        id: 'stat-reviews',
        icon: Star,
        value: formatValue(statsData.studentReviews, true),
        label: 'Student Reviews',
        color: 'text-blue-600',
        bg: 'bg-blue-50',
      },
    ],
    [statsData]
  );

  return (
    <section className="bg-slate-50 py-8 border-b border-slate-100">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
          {stats.map((stat) => (
            <div
              key={stat.id}
              className="flex items-center gap-4 bg-white rounded-2xl p-4 lg:p-5 border border-slate-100 shadow-sm"
            >
              <div className={`${stat.bg} ${stat.color} p-3 rounded-xl flex-shrink-0`}>
                <stat.icon size={22} />
              </div>
              <div>
                <div
                  className={`font-display text-2xl lg:text-3xl font-black tabular-nums ${stat.color}`}
                >
                  {stat.value}
                </div>
                <div className="text-xs font-semibold text-slate-500 mt-0.5 leading-tight">
                  {stat.label}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
