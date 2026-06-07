'use client';

import React, { useMemo, useState } from 'react';
import type {
  AdminArchivedAgent,
  AdminArchivedBooking,
  AdminArchivedListing,
} from './types';

type Props = {
  archivedAgents: AdminArchivedAgent[];
  archivedListings: AdminArchivedListing[];
  archivedBookings: AdminArchivedBooking[];
  loading: boolean;
};

type ArchiveTab = 'agents' | 'hostels' | 'bookings';

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return '-';
  }
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statePillClass(value: string): string {
  const lower = value.toLowerCase();
  if (lower.includes('delete')) {
    return 'bg-rose-100 text-rose-700 border border-rose-200';
  }
  if (lower.includes('halt')) {
    return 'bg-amber-100 text-amber-700 border border-amber-200';
  }
  return 'bg-slate-100 text-slate-700 border border-slate-200';
}

export default function AdminArchivePanel({
  archivedAgents,
  archivedListings,
  archivedBookings,
  loading,
}: Props) {
  const [tab, setTab] = useState<ArchiveTab>('agents');
  const counts = useMemo(
    () => ({
      agents: archivedAgents.length,
      hostels: archivedListings.length,
      bookings: archivedBookings.length,
    }),
    [archivedAgents.length, archivedListings.length, archivedBookings.length]
  );

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Archive Center</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Deleted records stay here permanently for admin review and recovery history.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
            Agents: {counts.agents}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
            Hostels: {counts.hostels}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
            Bookings: {counts.bookings}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'agents', label: 'Agents' },
          { id: 'hostels', label: 'Hostels' },
          { id: 'bookings', label: 'Bookings' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as ArchiveTab)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
              tab === item.id
                ? 'bg-violet-600 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-6 text-sm text-slate-500">
          Loading archive...
        </div>
      ) : (
        <>
          {tab === 'agents' ? (
            <div className="rounded-2xl border border-slate-100 bg-white overflow-hidden">
              {archivedAgents.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No archived agents yet.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {archivedAgents.map((agent) => (
                    <div key={agent.id} className="p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{agent.name}</p>
                          <p className="text-xs text-slate-500">{agent.email}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statePillClass(agent.accountState || 'deleted')}`}>
                          {agent.accountState || 'deleted'}
                        </span>
                      </div>
                      <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
                        <p><span className="font-semibold">Phone:</span> {agent.phone || '-'}</p>
                        <p><span className="font-semibold">Listings:</span> {agent.listings}</p>
                        <p><span className="font-semibold">Archived:</span> {formatDateTime(agent.archivedAt)}</p>
                        <p><span className="font-semibold">Deleted:</span> {formatDateTime(agent.deletedAt || agent.deleteDueAt || agent.joinDate)}</p>
                      </div>
                      {agent.deleteReason ? (
                        <p className="mt-2 text-xs text-rose-700 font-medium">Reason: {agent.deleteReason}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {tab === 'hostels' ? (
            <div className="rounded-2xl border border-slate-100 bg-white overflow-hidden">
              {archivedListings.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No archived hostels yet.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {archivedListings.map((listing) => (
                    <div key={listing.id} className="p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{listing.name}</p>
                          <p className="text-xs text-slate-500">{listing.school} • {listing.location}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statePillClass(listing.deletionReason || 'archived')}`}>
                          Archived
                        </span>
                      </div>
                      <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
                        <p><span className="font-semibold">Agent:</span> {listing.deletedAgentName}</p>
                        <p><span className="font-semibold">Email:</span> {listing.deletedAgentEmail}</p>
                        <p><span className="font-semibold">Archived:</span> {formatDateTime(listing.archivedAt)}</p>
                      </div>
                      {listing.deletionReason ? (
                        <p className="mt-2 text-xs text-rose-700 font-medium">Reason: {listing.deletionReason}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {tab === 'bookings' ? (
            <div className="rounded-2xl border border-slate-100 bg-white overflow-hidden">
              {archivedBookings.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No archived bookings yet.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {archivedBookings.map((booking) => (
                    <div key={booking.id} className="p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{booking.listingName}</p>
                          <p className="text-xs text-slate-500">{booking.studentName} • {booking.roomType}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statePillClass(booking.deletionReason || 'archived')}`}>
                          Archived
                        </span>
                      </div>
                      <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
                        <p><span className="font-semibold">Agent:</span> {booking.deletedAgentName}</p>
                        <p><span className="font-semibold">Amount:</span> {booking.totalAmount === null ? '-' : `GHS ${booking.totalAmount.toLocaleString()}`}</p>
                        <p><span className="font-semibold">Archived:</span> {formatDateTime(booking.archivedAt)}</p>
                      </div>
                      {booking.deletionReason ? (
                        <p className="mt-2 text-xs text-rose-700 font-medium">Reason: {booking.deletionReason}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
