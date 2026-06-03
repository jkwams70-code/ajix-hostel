import React from 'react';
import type { Metadata } from 'next';
import PlatformPageShell from '@/components/PlatformPageShell';

export const metadata: Metadata = {
  title: 'Student Blog',
  description:
    'Practical hostel and campus-living tips for students searching for accommodation in Ghana.',
};

export default function StudentBlogPage() {
  return (
    <PlatformPageShell
      title="Student Blog"
      subtitle="Helpful guidance to make your hostel search and student living experience easier."
    >
      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
          How To Choose The Right Hostel
        </h2>
        <p>
          Start with commute distance, security, water and power reliability, and overall cost for
          the semester. Always request recent photos and confirm what is included in your rent.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
          Questions To Ask Before Paying
        </h2>
        <p>
          Ask about payment terms, refund policy, utility costs, visitor rules, and maintenance
          response times. Keep chats and receipts for your records.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">Moving-In Checklist</h2>
        <p>
          Bring your student ID, proof of payment, bedding, basic first aid supplies, extension
          cables, and a lock for personal storage. Share your move-in location with someone you
          trust.
        </p>
      </section>
    </PlatformPageShell>
  );
}
