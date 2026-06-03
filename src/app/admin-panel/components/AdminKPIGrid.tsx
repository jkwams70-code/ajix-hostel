import React from 'react';
import {
  Building2,
  Clock,
  Flag,
  GraduationCap,
  PauseCircle,
  Star,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react';
import type { AdminAgent, AdminListing } from './types';

type Props = {
  listings: AdminListing[];
  agents: AdminAgent[];
  schools: string[];
  studentOverview?: {
    totalAccounts: number;
    totalSavedHostels: number;
    activeStudents: number;
  };
};

function countReviews(listings: AdminListing[]): number {
  return listings.reduce((sum, listing) => sum + listing.reviewCount, 0);
}

export default function AdminKPIGrid({ listings, agents, schools, studentOverview }: Props) {
  const activeListings = listings.filter(
    (listing) => listing.status === 'active' || listing.status === 'booked'
  ).length;
  const pendingListings = listings.filter((listing) => listing.status === 'pending').length;
  const haltedListings = listings.filter((listing) => listing.status === 'halted').length;
  const flaggedListings = listings.filter((listing) => listing.flagged).length;
  const verifiedAgents = agents.filter((agent) => agent.verified).length;
  const reviewCount = countReviews(listings);

  const kpis = [
    {
      id: 'kpi-active',
      label: 'Active Listings',
      value: activeListings.toLocaleString(),
      change: `${pendingListings} pending review`,
      trend: 'up',
      icon: Building2,
      iconBg: 'bg-violet-100',
      iconColor: 'text-violet-700',
      cardBg: 'bg-white',
    },
    {
      id: 'kpi-pending',
      label: 'Pending Approval',
      value: pendingListings.toLocaleString(),
      change: pendingListings > 0 ? 'Needs action' : 'All caught up',
      trend: pendingListings > 0 ? 'alert' : 'neutral',
      icon: Clock,
      iconBg: 'bg-amber-100',
      iconColor: 'text-amber-600',
      cardBg: pendingListings > 0 ? 'bg-amber-50 border-amber-200' : 'bg-white',
    },
    {
      id: 'kpi-agents',
      label: 'Registered Agents',
      value: agents.length.toLocaleString(),
      change: `${verifiedAgents} verified`,
      trend: 'up',
      icon: Users,
      iconBg: 'bg-blue-100',
      iconColor: 'text-blue-700',
      cardBg: 'bg-white',
    },
    {
      id: 'kpi-schools',
      label: 'Schools Covered',
      value: schools.length.toLocaleString(),
      change: 'Live on homepage',
      trend: 'neutral',
      icon: GraduationCap,
      iconBg: 'bg-emerald-100',
      iconColor: 'text-emerald-700',
      cardBg: 'bg-white',
    },
    {
      id: 'kpi-students',
      label: 'Student Accounts',
      value: (studentOverview?.totalAccounts || 0).toLocaleString(),
      change: `${(studentOverview?.activeStudents || 0).toLocaleString()} active in 30d`,
      trend: 'up',
      icon: UserRound,
      iconBg: 'bg-cyan-100',
      iconColor: 'text-cyan-700',
      cardBg: 'bg-white',
    },
    {
      id: 'kpi-reviews',
      label: 'Total Reviews',
      value: reviewCount.toLocaleString(),
      change: 'Public listing reviews',
      trend: 'up',
      icon: Star,
      iconBg: 'bg-yellow-100',
      iconColor: 'text-yellow-600',
      cardBg: 'bg-white',
    },
    {
      id: 'kpi-halted',
      label: 'Halted Listings',
      value: haltedListings.toLocaleString(),
      change: haltedListings > 0 ? 'Hidden from homepage' : 'No halted listings',
      trend: haltedListings > 0 ? 'halt' : 'neutral',
      icon: PauseCircle,
      iconBg: 'bg-rose-100',
      iconColor: 'text-rose-700',
      cardBg: haltedListings > 0 ? 'bg-rose-50 border-rose-200' : 'bg-white',
    },
    {
      id: 'kpi-flagged',
      label: 'Flagged Content',
      value: flaggedListings.toLocaleString(),
      change: flaggedListings > 0 ? 'Moderation required' : 'No current flags',
      trend: flaggedListings > 0 ? 'danger' : 'neutral',
      icon: Flag,
      iconBg: 'bg-red-100',
      iconColor: 'text-red-600',
      cardBg: flaggedListings > 0 ? 'bg-red-50 border-red-200' : 'bg-white',
    },
  ] as const;

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-8 2xl:grid-cols-8 gap-4">
      {kpis.map((kpi) => (
        <div key={kpi.id} className={`${kpi.cardBg} rounded-2xl border border-slate-100 p-4`}>
          <div className="flex items-start justify-between mb-3">
            <div className={`${kpi.iconBg} ${kpi.iconColor} p-2 rounded-xl`}>
              <kpi.icon size={18} />
            </div>
            {kpi.trend === 'up' && <TrendingUp size={14} className="text-emerald-500 mt-0.5" />}
            {kpi.trend === 'danger' && <Flag size={14} className="text-red-500 mt-0.5" />}
            {kpi.trend === 'halt' && <PauseCircle size={14} className="text-rose-600 mt-0.5" />}
            {kpi.trend === 'alert' && <Clock size={14} className="text-amber-500 mt-0.5" />}
          </div>
          <div className="font-display text-2xl font-black text-slate-900 tabular-nums">{kpi.value}</div>
          <div className="text-xs font-semibold text-slate-500 mt-0.5 leading-tight">{kpi.label}</div>
          <div
            className={`text-xs font-medium mt-1.5 ${
              kpi.trend === 'up'
                ? 'text-emerald-600'
                : kpi.trend === 'danger'
                  ? 'text-red-600'
                  : kpi.trend === 'halt'
                    ? 'text-rose-600'
                  : kpi.trend === 'alert'
                    ? 'text-amber-600'
                    : 'text-slate-400'
            }`}
          >
            {kpi.change}
          </div>
        </div>
      ))}
    </div>
  );
}
