import React from 'react';
import type { Metadata } from 'next';
import PlatformPageShell from '@/components/PlatformPageShell';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Basic usage terms for students, agents, and visitors using the AJIX platform.',
};

export default function TermsOfServicePage() {
  return (
    <PlatformPageShell
      title="Terms of Service"
      subtitle="By using AJIX, you agree to these basic platform terms."
    >
      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">Use Of Platform</h2>
        <p>
          AJIX provides listing discovery and agent contact tools. Users are responsible for
          verifying details before making accommodation decisions.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">Listing Responsibility</h2>
        <p>
          Agents are responsible for the accuracy of listing content, availability, pricing, and
          updates. Misleading or abusive listings may be moderated or removed.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">Acceptable Conduct</h2>
        <p>
          Users must avoid harassment, fraud, spam, or misuse of platform data. Continued misuse
          can lead to suspension from AJIX services.
        </p>
      </section>
    </PlatformPageShell>
  );
}
