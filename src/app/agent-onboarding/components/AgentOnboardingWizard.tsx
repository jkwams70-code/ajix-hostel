'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import AppLogo from '@/components/ui/AppLogo';
import BrandWordmark from '@/components/ui/BrandWordmark';
import StepAccessForm from './StepAccessForm';
import StepHostelListing from './StepHostelListing';
import StepReview from './StepReview';
import { DEFAULT_PRICE_PERIOD } from '@/lib/listingOptions';

export type OnboardingData = {
  account: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
    avatar: string;
    agreeTerms: boolean;
  };
  agency: {
    agencyName: string;
    phone: string;
    whatsapp: string;
    bio: string;
    schools: string[];
    city: string;
    idType: string;
    idNumber: string;
    idImage?: string;
  };
  listing: {
    hostelName: string;
    school: string;
    address: string;
    description: string;
    nearestLandmark: string;
    distanceToCampus: string;
    period: string;
    rules: string[];
    photos: string[];
  };
  rooms: {
    id: string;
    type: string;
    price: string;
    period: string;
    capacity: number;
    totalRooms: number;
    amenities: string[];
    photos: string[];
  }[];
};

export type AgentOnboardingWizardProps = {
  initialStep?: number;
  minStep?: number;
  initialData?: Partial<OnboardingData>;
  flow: 'full' | 'listing';
  onOpenDashboard?: () => void;
};

export function createDefaultOnboardingData(): OnboardingData {
  return {
    account: { fullName: '', email: '', password: '', confirmPassword: '', avatar: '', agreeTerms: false },
    agency: { agencyName: '', phone: '', whatsapp: '', bio: '', schools: [], city: '', idType: '', idNumber: '', idImage: '' },
    listing: {
      hostelName: '',
      school: '',
      address: '',
      description: '',
      nearestLandmark: '',
      distanceToCampus: '',
      period: DEFAULT_PRICE_PERIOD,
      rules: [],
      photos: [],
    },
    rooms: [],
  };
}

function buildInitialData(initialData?: Partial<OnboardingData>): OnboardingData {
  const defaults = createDefaultOnboardingData();
  if (!initialData) {
    return defaults;
  }

  return {
    account: { ...defaults.account, ...(initialData.account ?? {}) },
    agency: { ...defaults.agency, ...(initialData.agency ?? {}) },
    listing: { ...defaults.listing, ...(initialData.listing ?? {}) },
    rooms: initialData.rooms ? [...initialData.rooms] : [],
  };
}

export default function AgentOnboardingWizard({
  initialStep = 1,
  minStep = 1,
  initialData,
  flow,
  onOpenDashboard,
}: AgentOnboardingWizardProps) {
  const maxStep = flow === 'full' ? 2 : 2;
  const normalizedMinStep = Math.min(maxStep, Math.max(1, minStep));
  const [currentStep, setCurrentStep] = useState(() =>
    Math.min(maxStep, Math.max(normalizedMinStep, initialStep))
  );
  const [data, setData] = useState<OnboardingData>(() => buildInitialData(initialData));

  const updateData = <K extends keyof OnboardingData>(
    section: K,
    values: Partial<OnboardingData[K]> | OnboardingData[K]
  ) => {
    setData((prev) => ({
      ...prev,
      [section]: Array.isArray(prev[section])
        ? (values as OnboardingData[K])
        : { ...(prev[section] as object), ...(values as object) },
    }));
  };

  const goNext = () => setCurrentStep((step) => Math.min(maxStep, step + 1));
  const goBack = () => setCurrentStep((step) => Math.max(normalizedMinStep, step - 1));

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white/90 backdrop-blur-sm border-b border-slate-100 sticky top-0 z-40">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <Link href="/homepage" className="flex items-center gap-2">
            <AppLogo size={30} />
            <BrandWordmark
              titleClassName="text-slate-900"
              xClassName="text-gradient"
              subtitleClassName="text-slate-500"
            />
          </Link>
          {onOpenDashboard ? (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="text-xs font-semibold text-slate-500 hover:text-slate-700 border border-slate-200 rounded-lg px-3 py-2 bg-white transition-colors"
            >
              Close
            </button>
          ) : (
            <Link
              href="/homepage"
              className="text-xs font-semibold text-slate-500 hover:text-slate-700 border border-slate-200 rounded-lg px-3 py-2 bg-white transition-colors"
            >
              Homepage
            </Link>
          )}
        </div>
      </header>

      <div className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        <div className="min-w-0">
          {currentStep === 1 && flow === 'full' && (
            <StepAccessForm
              account={data.account}
              agency={data.agency}
              mode="signup"
              onUpdateAccount={(vals) => updateData('account', vals)}
              onUpdateAgency={(vals) => updateData('agency', vals)}
              onNext={goNext}
            />
          )}
          {currentStep === 2 && flow === 'full' && (
            <SignupComplete onOpenDashboard={onOpenDashboard} />
          )}
          {currentStep === 1 && flow === 'listing' && (
            <StepHostelListing
              data={data.listing}
              rooms={data.rooms}
              onUpdateListing={(vals) => updateData('listing', vals)}
              onUpdateRooms={(vals) => updateData('rooms', vals)}
              onNext={goNext}
              onBack={undefined}
            />
          )}
          {currentStep === 2 && flow === 'listing' && (
            <StepReview
              data={data}
              flow={flow}
              onBack={goBack}
              onOpenDashboard={onOpenDashboard}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function SignupComplete({ onOpenDashboard }: { onOpenDashboard?: () => void }) {
  useEffect(() => {
    if (!onOpenDashboard) {
      return;
    }
    const timer = window.setTimeout(() => {
      onOpenDashboard();
    }, 800);
    return () => window.clearTimeout(timer);
  }, [onOpenDashboard]);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="gradient-hero px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
            <AppLogo size={22} />
          </div>
          <div>
            <h2 className="font-display text-xl font-black text-white">Account Ready</h2>
            <p className="text-white/75 text-sm">Your agent account and agency profile have been saved.</p>
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
          <h3 className="font-display text-lg font-bold text-emerald-900">You are all set</h3>
          <p className="mt-2 text-sm text-emerald-800 leading-relaxed">
            Your verification details are stored, and you can now continue inside the dashboard.
            When you are ready to publish a hostel, use Add Listing from the dashboard.
          </p>
        </div>

        <div className="mt-6 flex justify-end">
          {onOpenDashboard ? (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="btn-primary flex items-center gap-2 min-w-[180px] justify-center"
            >
              Open Dashboard
            </button>
          ) : (
            <Link
              href="/agent-onboarding"
              className="btn-primary flex items-center gap-2 min-w-[180px] justify-center"
            >
              Open Dashboard
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
