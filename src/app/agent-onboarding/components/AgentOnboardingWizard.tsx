'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import AppLogo from '@/components/ui/AppLogo';
import BrandWordmark from '@/components/ui/BrandWordmark';
import StepAccount from './StepAccount';
import StepAgencyProfile from './StepAgencyProfile';
import StepFirstListing from './StepFirstListing';
import StepRoomTypes from './StepRoomTypes';
import StepReview from './StepReview';
import { CheckCircle2, ChevronRight, User, Building2, Home, BedDouble, Rocket } from 'lucide-react';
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

const steps = [
  { id: 'step-account', number: 1, label: 'Account', icon: User },
  { id: 'step-agency', number: 2, label: 'Agency Profile', icon: Building2 },
  { id: 'step-listing', number: 3, label: 'First Listing', icon: Home },
  { id: 'step-rooms', number: 4, label: 'Room Types', icon: BedDouble },
  { id: 'step-review', number: 5, label: 'Review & Launch', icon: Rocket },
];

export type AgentOnboardingWizardProps = {
  initialStep?: number;
  minStep?: number;
  initialData?: Partial<OnboardingData>;
  onOpenDashboard?: () => void;
};

export function createDefaultOnboardingData(): OnboardingData {
  return {
    account: { fullName: '', email: '', password: '', confirmPassword: '', avatar: '', agreeTerms: false },
    agency: { agencyName: '', phone: '', whatsapp: '', bio: '', schools: [], city: '', idType: '', idNumber: '' },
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
  onOpenDashboard,
}: AgentOnboardingWizardProps) {
  const normalizedMinStep = Math.min(5, Math.max(1, minStep));
  const [currentStep, setCurrentStep] = useState(() =>
    Math.min(5, Math.max(normalizedMinStep, initialStep))
  );
  const [data, setData] = useState<OnboardingData>(() => buildInitialData(initialData));

  const updateData = (section: keyof OnboardingData, values: Partial<OnboardingData[keyof OnboardingData]>) => {
    setData((prev) => ({
      ...prev,
      [section]: Array.isArray(prev[section])
        ? values
        : { ...(prev[section] as object), ...(values as object) },
    }));
  };

  const goNext = () => setCurrentStep((step) => Math.min(5, step + 1));
  const goBack = () => setCurrentStep((step) => Math.max(normalizedMinStep, step - 1));

  const visibleSteps = useMemo(
    () => steps.filter((step) => step.number >= normalizedMinStep),
    [normalizedMinStep]
  );
  const currentVisibleIndex = Math.max(
    0,
    visibleSteps.findIndex((step) => step.number === currentStep)
  );
  const progressPct =
    visibleSteps.length <= 1
      ? 100
      : (currentVisibleIndex / (visibleSteps.length - 1)) * 100;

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
          <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
            <span>Step {currentVisibleIndex + 1} of {visibleSteps.length}</span>
            <span className="hidden sm:inline">&middot;</span>
            <span className="hidden sm:inline text-violet-700">{visibleSteps[currentVisibleIndex]?.label}</span>
          </div>
          <Link
            href="/homepage"
            className="text-xs font-semibold text-slate-500 hover:text-slate-700 border border-slate-200 rounded-lg px-3 py-2 bg-white transition-colors"
          >
            Homepage
          </Link>
        </div>
      </header>

      <div className="flex-1 max-w-screen-2xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          <div className="lg:w-64 xl:w-72 flex-shrink-0">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 sticky top-24">
              <h2 className="font-display text-base font-bold text-slate-900 mb-1">Agent Setup</h2>
              <p className="text-xs text-slate-500 mb-5">
                {normalizedMinStep >= 3
                  ? 'Add and launch a new hostel listing'
                  : 'Complete all steps to publish your first listing'}
              </p>

              <div className="relative mb-6">
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full gradient-primary rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-xs text-slate-400">0%</span>
                  <span className="text-xs font-bold text-violet-700">{Math.round(progressPct)}%</span>
                  <span className="text-xs text-slate-400">100%</span>
                </div>
              </div>

              <div className="space-y-1">
                {visibleSteps.map((step) => {
                  const isCompleted = step.number < currentStep;
                  const isCurrent = step.number === currentStep;
                  const isUpcoming = step.number > currentStep;
                  return (
                    <button
                      key={step.id}
                      onClick={() => isCompleted && setCurrentStep(step.number)}
                      disabled={isUpcoming}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-150"
                    >
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 transition-all ${
                        isCompleted ? 'gradient-primary' : isCurrent ? 'bg-violet-100 border-2 border-violet-600' : 'bg-slate-100'
                      }`}>
                        {isCompleted ? (
                          <CheckCircle2 size={16} className="text-white" />
                        ) : (
                          <step.icon size={15} className={isCurrent ? 'text-violet-700' : 'text-slate-400'} />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className={`text-xs font-bold ${
                          isCurrent ? 'text-violet-700' : isCompleted ? 'text-slate-700' : 'text-slate-400'
                        }`}>
                          Step {step.number - normalizedMinStep + 1}
                        </div>
                        <div className={`text-xs font-semibold truncate ${
                          isCurrent ? 'text-violet-900' : isCompleted ? 'text-slate-600' : 'text-slate-400'
                        }`}>
                          {step.label}
                        </div>
                      </div>
                      {isCompleted && <ChevronRight size={14} className="text-slate-300 flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 p-3 bg-amber-50 border border-amber-100 rounded-xl">
                <p className="text-xs font-bold text-amber-800 mb-1">Need Help?</p>
                <p className="text-xs text-amber-700 leading-relaxed">
                  Message our agent support team on{' '}
                  <a
                    href="https://wa.me/233595597218"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline"
                  >
                    +233595597218
                  </a>
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-0">
            {currentStep === 1 && (
              <StepAccount
                data={data.account}
                onUpdate={(vals) => updateData('account', vals)}
                onNext={goNext}
              />
            )}
            {currentStep === 2 && (
              <StepAgencyProfile
                data={data.agency}
                onUpdate={(vals) => updateData('agency', vals)}
                onNext={goNext}
                onBack={goBack}
              />
            )}
            {currentStep === 3 && (
              <StepFirstListing
                data={data.listing}
                onUpdate={(vals) => updateData('listing', vals)}
                onNext={goNext}
                onBack={goBack}
              />
            )}
            {currentStep === 4 && (
              <StepRoomTypes
                data={data.rooms}
                onUpdate={(vals) => updateData('rooms', vals as any)}
                onNext={goNext}
                onBack={goBack}
              />
            )}
            {currentStep === 5 && (
              <StepReview
                data={data}
                onBack={goBack}
                onOpenDashboard={onOpenDashboard}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
