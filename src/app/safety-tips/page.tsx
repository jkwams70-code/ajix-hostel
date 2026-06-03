import React from 'react';
import type { Metadata } from 'next';
import PlatformPageShell from '@/components/PlatformPageShell';

export const metadata: Metadata = {
  title: 'Safety Tips',
  description:
    'Safety recommendations for hostel search, inspections, payments, and move-in preparation.',
};

export default function SafetyTipsPage() {
  return (
    <PlatformPageShell
      title="Safety Tips"
      subtitle="Simple habits that help you avoid common accommodation scams and risks."
    >
      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
          Verify Before Payment
        </h2>
        <p>
          Confirm listing details with the agent, request a live walk-through when possible, and
          avoid paying full rent before documentation is clear.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
          Meet In Safe Places
        </h2>
        <p>
          For first meetings, use public locations and go with a friend or family member. Share
          your location with someone you trust.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
          Keep Transaction Records
        </h2>
        <p>
          Save receipts, screenshots, and agreement messages. Written records help resolve disputes
          faster if issues come up.
        </p>
      </section>
    </PlatformPageShell>
  );
}
