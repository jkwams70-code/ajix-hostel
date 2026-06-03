import React from 'react';
import type { Metadata } from 'next';
import PlatformPageShell from '@/components/PlatformPageShell';

export const metadata: Metadata = {
  title: 'About AJIX',
  description:
    'Learn what AJIX is, why it exists, and how we help students and hostel agents connect safely and quickly.',
};

export default function AboutAjixPage() {
  return (
    <PlatformPageShell
      title="About AJIX"
      subtitle="AJIX is a student-first hostel discovery platform designed to make finding accommodation around campus faster, safer, and less stressful."
    >
      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">Our Mission</h2>
        <p>
          We help students in Ghana discover verified hostels near their universities and contact
          agents directly without unnecessary middle steps.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">What We Offer</h2>
        <p>
          AJIX brings schools, agents, and listings into one place so students can compare options
          by location, pricing, room type, and amenities before making a decision.
        </p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">For Agents</h2>
        <p>
          Agents can create a profile, submit listings, and manage visibility while reaching
          students actively searching for hostels each semester.
        </p>
      </section>
    </PlatformPageShell>
  );
}
