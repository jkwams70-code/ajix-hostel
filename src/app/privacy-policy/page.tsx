import React from 'react';
import type { Metadata } from 'next';
import PlatformPageShell from '@/components/PlatformPageShell';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'How AJIX collects, uses, and protects basic account and listing data on the platform.',
};

export default function PrivacyPolicyPage() {
  return (
    <PlatformPageShell
      title="Privacy Policy"
      subtitle="This page explains how AJIX handles data used to operate the platform."
    >
      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">Information We Collect</h2>
        <p>
          We collect basic account and listing information such as names, phone numbers, emails,
          school targets, and listing details submitted by agents.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">How We Use Data</h2>
        <p>
          Data is used to display listings, connect students with agents, support moderation, and
          improve service quality across the platform.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">Security And Access</h2>
        <p>
          We apply reasonable safeguards and limit access to operational needs. If you need data
          updates or removal support, contact the AJIX support channel.
        </p>
      </section>
    </PlatformPageShell>
  );
}
