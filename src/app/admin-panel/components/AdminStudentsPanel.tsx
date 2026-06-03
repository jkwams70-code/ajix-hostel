'use client';

import React from 'react';
import type { AdminDashboardData } from './types';

type Props = {
  studentOverview: NonNullable<AdminDashboardData['studentOverview']>;
  bookings: NonNullable<AdminDashboardData['bookings']>;
  loading: boolean;
};

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Unknown';
  }
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminStudentsPanel({ studentOverview, bookings, loading }: Props) {
  const recentStudentBookings = bookings
    .filter((booking) => Boolean(booking.studentName || booking.studentPhone))
    .slice(0, 40);

  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">Student Activity</h3>
          <p className="text-xs text-slate-500 mt-1">
            Student sign-ins, saved hostels, and booking requests.
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Total Students</p>
          <p className="font-display text-2xl font-black text-slate-900">
            {studentOverview.totalAccounts.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Active (30 Days)</p>
          <p className="font-display text-2xl font-black text-slate-900">
            {studentOverview.activeStudents.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Saved Hostels</p>
          <p className="font-display text-2xl font-black text-slate-900">
            {studentOverview.totalSavedHostels.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="rounded-xl border border-slate-100 bg-slate-50 p-3 h-[22rem] flex flex-col">
          <h4 className="text-sm font-semibold text-slate-800 mb-2">Recent Student Accounts</h4>
          <div className="flex-1 overflow-y-auto pr-1">
            {loading ? (
              <p className="text-xs text-slate-500">Loading students...</p>
            ) : studentOverview.recentAccounts.length === 0 ? (
              <p className="text-xs text-slate-500">No student accounts yet.</p>
            ) : (
              <div className="space-y-2">
                {studentOverview.recentAccounts.map((account) => (
                  <div
                    key={`student-${account.email}`}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                  >
                    <p className="text-sm font-semibold text-slate-900">{account.fullName}</p>
                    <p className="text-xs text-slate-500">{account.email}</p>
                    <p className="text-xs text-slate-500">{account.phone}</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Saved: {account.savedHostels} | Updated: {formatDateTime(account.updatedAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-100 bg-slate-50 p-3 h-[22rem] flex flex-col">
          <h4 className="text-sm font-semibold text-slate-800 mb-2">Recent Student Bookings</h4>
          <div className="flex-1 overflow-y-auto pr-1">
            {loading ? (
              <p className="text-xs text-slate-500">Loading bookings...</p>
            ) : recentStudentBookings.length === 0 ? (
              <p className="text-xs text-slate-500">No student bookings yet.</p>
            ) : (
              <div className="space-y-2">
                {recentStudentBookings.map((booking) => (
                  <div
                    key={`student-booking-${booking.id}`}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                  >
                    <p className="text-sm font-semibold text-slate-900">{booking.listingName}</p>
                    <p className="text-xs text-slate-500">
                      {booking.studentName} ({booking.studentPhone})
                    </p>
                    <p className="text-xs text-slate-500">
                      {booking.roomType} | Rooms: {booking.requestedRooms}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Status: {booking.status} | {formatDateTime(booking.updatedAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
