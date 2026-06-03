'use client';
import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Flag,
  GraduationCap,
  PauseCircle,
  LogIn,
  Shield,
  Users,
  XCircle,
} from 'lucide-react';
import type { AdminActivity } from './types';

type Props = {
  activities: AdminActivity[];
  loading: boolean;
};

const activityStyle = {
  approval: { icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50' },
  rejection: { icon: XCircle, color: 'text-red-500 bg-red-50' },
  'new-listing': { icon: Building2, color: 'text-violet-600 bg-violet-50' },
  'new-agent': { icon: Users, color: 'text-blue-600 bg-blue-50' },
  'agent-update': { icon: Shield, color: 'text-cyan-600 bg-cyan-50' },
  halt: { icon: PauseCircle, color: 'text-rose-600 bg-rose-50' },
  flag: { icon: Flag, color: 'text-red-600 bg-red-50' },
  school: { icon: GraduationCap, color: 'text-amber-600 bg-amber-50' },
  booking: { icon: CalendarCheck2, color: 'text-indigo-600 bg-indigo-50' },
  session: { icon: LogIn, color: 'text-slate-700 bg-slate-100' },
} as const;

function formatRelativeTime(createdAt: string): string {
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) {
    return '-';
  }

  const seconds = Math.max(0, Math.floor((Date.now() - created) / 1000));
  if (seconds < 60) {
    return `${seconds}s ago`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function AdminActivityFeed({ activities, loading }: Props) {
  const [expanded, setExpanded] = useState(false);

  const visibleActivities = useMemo(() => {
    if (expanded) {
      return activities;
    }
    return activities.slice(0, 10);
  }, [activities, expanded]);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 h-full">
      <div className="p-4 border-b border-slate-100">
        <h3 className="font-display text-base font-bold text-slate-900">Recent Activity</h3>
        <p className="text-xs text-slate-500 mt-0.5">Real-time moderation and listing updates</p>
      </div>
      <div className="p-4 space-y-3 overflow-y-auto max-h-[520px]">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Clock size={14} /> Loading activity feed...
          </div>
        ) : visibleActivities.length === 0 ? (
          <p className="text-xs text-slate-500">No activity yet.</p>
        ) : (
          visibleActivities.map((activity) => {
            const style = activityStyle[activity.type] ?? activityStyle['new-listing'];
            const Icon = style.icon;

            return (
              <div key={activity.id} className="flex gap-3 items-start group hover:bg-slate-50 -mx-2 px-2 py-1.5 rounded-xl transition-colors">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${style.color}`}>
                  <Icon size={15} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800 leading-snug">{activity.message}</p>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">{activity.sub}</p>
                </div>
                <span className="text-xs text-slate-400 whitespace-nowrap flex-shrink-0 mt-0.5">
                  {formatRelativeTime(activity.createdAt)}
                </span>
              </div>
            );
          })
        )}
      </div>
      <div className="p-3 border-t border-slate-100 text-center">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="text-xs font-semibold text-violet-600 hover:text-violet-800 transition-colors"
        >
          {expanded ? 'Collapse activity log' : 'View full audit log'}
        </button>
      </div>
    </div>
  );
}
