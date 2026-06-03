'use client';
import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import type { AdminAgent, AdminListing } from './types';

type Props = {
  listings: AdminListing[];
  agents: AdminAgent[];
};

function monthLabel(date: Date): string {
  return date.toLocaleString('en-US', { month: 'short' });
}

function buildLastMonths(count: number): Date[] {
  const months: Date[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    months.push(new Date(now.getFullYear(), now.getMonth() - i, 1));
  }
  return months;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border border-slate-100 rounded-xl shadow-lg p-3 text-xs font-body">
        <p className="font-bold text-slate-700 mb-1.5">{label}</p>
        {payload.map((point: any, index: number) => (
          <div key={`tt-${index}`} className="flex items-center gap-2 mb-0.5">
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: point.color }} />
            <span className="text-slate-600">{point.name}:</span>
            <span className="font-bold text-slate-900">{Number(point.value || 0).toLocaleString()}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export default function AdminCharts({ listings, agents }: Props) {
  const listingsBySchool = useMemo(() => {
    const bySchool = new Map<string, { school: string; listings: number; pending: number }>();
    for (const listing of listings) {
      const current = bySchool.get(listing.school) ?? {
        school: listing.school,
        listings: 0,
        pending: 0,
      };
      if (listing.status === 'active' || listing.status === 'booked') {
        current.listings += 1;
      }
      if (listing.status === 'pending') {
        current.pending += 1;
      }
      bySchool.set(listing.school, current);
    }

    return Array.from(bySchool.values())
      .sort((a, b) => b.listings - a.listings)
      .slice(0, 8);
  }, [listings]);

  const growth = useMemo(() => {
    const months = buildLastMonths(6);
    return months.map((monthStart) => {
      const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0, 23, 59, 59);
      const cumulativeAgents = agents.filter(
        (agent) => new Date(agent.joinDate).getTime() <= monthEnd.getTime()
      ).length;
      const cumulativeListings = listings.filter(
        (listing) => new Date(listing.submittedAt).getTime() <= monthEnd.getTime()
      ).length;

      return {
        month: monthLabel(monthStart),
        agents: cumulativeAgents,
        listings: cumulativeListings,
      };
    });
  }, [agents, listings]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-2 gap-6">
      <div className="bg-white rounded-2xl border border-slate-100 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Listings by School</h3>
            <p className="text-xs text-slate-500 mt-0.5">Active vs pending approval</p>
          </div>
          <span className="text-xs font-semibold bg-violet-50 text-violet-700 px-2.5 py-1 rounded-full">Live</span>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={listingsBySchool} barGap={2}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="school" tick={{ fontSize: 11, fontFamily: 'DM Sans', fill: '#64748b' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fontFamily: 'DM Sans', fill: '#94a3b8' }} axisLine={false} tickLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="listings" name="Active" fill="#6C22B4" radius={[4, 4, 0, 0]} />
            <Bar dataKey="pending" name="Pending" fill="#F59E0B" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Platform Growth</h3>
            <p className="text-xs text-slate-500 mt-0.5">Cumulative agents and listings</p>
          </div>
          <span className="text-xs font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full">6 months</span>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={growth}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 11, fontFamily: 'DM Sans', fill: '#64748b' }} axisLine={false} tickLine={false} />
            <YAxis yAxisId="left" tick={{ fontSize: 11, fontFamily: 'DM Sans', fill: '#94a3b8' }} axisLine={false} tickLine={false} />
            <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fontFamily: 'DM Sans', fill: '#94a3b8' }} axisLine={false} tickLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'DM Sans' }} />
            <Line yAxisId="left" type="monotone" dataKey="agents" name="Agents" stroke="#6C22B4" strokeWidth={2.5} dot={{ r: 4, fill: '#6C22B4' }} activeDot={{ r: 6 }} />
            <Line yAxisId="right" type="monotone" dataKey="listings" name="Listings" stroke="#F59E0B" strokeWidth={2.5} dot={{ r: 4, fill: '#F59E0B' }} activeDot={{ r: 6 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
