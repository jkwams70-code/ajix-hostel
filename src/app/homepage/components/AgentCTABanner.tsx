import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, TrendingUp, Users } from 'lucide-react';

const benefits = [
  { id: 'benefit-free', icon: CheckCircle2, text: 'Free to list your hostel' },
  { id: 'benefit-reach', icon: Users, text: 'Reach 50,000+ students monthly' },
  { id: 'benefit-fast', icon: TrendingUp, text: 'Fill rooms faster every semester' },
];

export default function AgentCTABanner() {
  return (
    <section id="for-agents" className="py-16 bg-slate-50">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <div className="relative overflow-hidden rounded-3xl gradient-hero p-8 lg:p-12">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-20 translate-x-20" />
          <div className="absolute bottom-0 left-1/3 w-48 h-48 bg-amber-400/10 rounded-full translate-y-16" />

          <div className="relative flex flex-col lg:flex-row items-center justify-between gap-8">
            <div className="text-center lg:text-left max-w-xl">
              <div className="inline-flex items-center gap-2 bg-amber-400/20 border border-amber-400/30 rounded-full px-4 py-1.5 mb-4">
                <span className="text-amber-300 text-sm font-bold">
                  For Hostel Agents and Managers
                </span>
              </div>
              <h2 className="font-display text-3xl lg:text-4xl font-black text-white mb-3">
                List Your Hostel on AJIX -
                <br />
                <span className="text-gradient">Fill Rooms Faster</span>
              </h2>
              <p className="text-white/75 text-base font-body leading-relaxed">
                Join 340+ verified agents reaching thousands of students every semester. Set up
                your profile and first listing in under 10 minutes.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 mt-6">
                {benefits.map((benefit) => (
                  <div key={benefit.id} className="flex items-center gap-2 text-white/80">
                    <benefit.icon size={16} className="text-emerald-400 flex-shrink-0" />
                    <span className="text-sm font-semibold">{benefit.text}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 flex-shrink-0">
              <Link
                href="/agent-onboarding"
                className="btn-amber flex items-center gap-2 text-base px-8 py-4 rounded-2xl"
              >
                List Your Hostel <ArrowRight size={18} />
              </Link>
              <p className="text-white/50 text-xs text-center">
                No credit card required - Setup in 10 minutes
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
