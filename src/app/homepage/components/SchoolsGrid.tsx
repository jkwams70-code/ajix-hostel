'use client';

import React from 'react';
import { ArrowRight, Building2, MapPin } from 'lucide-react';
import AppImage from '@/components/ui/AppImage';

const ALL_SCHOOLS_FILTER = 'All';

type SchoolGridItem = {
  id: string;
  name: string;
  shortName: string;
  location: string;
  hostelCount: number;
  startingPrice: string;
  color: string;
  accent: string;
  emoji: string;
  logoSrc?: string;
  popular: boolean;
  stats?: {
    listingCount: number;
    availableRooms: number;
    lowestListingPrice: number | null;
  };
};

interface SchoolsGridProps {
  schools: SchoolGridItem[];
  loading?: boolean;
  error?: string | null;
  activeSchool?: string;
  onSchoolSelect?: (schoolShortName: string) => void;
}

export default function SchoolsGrid({
  schools,
  loading = false,
  error = null,
  activeSchool,
  onSchoolSelect,
}: SchoolsGridProps) {
  return (
    <section id="schools" className="py-16 bg-slate-50">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <div className="flex items-end justify-between mb-10">
          <div>
            <div className="inline-flex items-center gap-2 bg-violet-100 text-violet-700 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider mb-3">
              Browse by School
            </div>
            <h2 className="font-display text-3xl lg:text-4xl font-black text-slate-900">
              Find Hostels Near Your University
            </h2>
            <p className="text-slate-500 mt-2 text-base font-body">
              Select your school to see all available hostels in the area
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSchoolSelect?.(ALL_SCHOOLS_FILTER)}
            className="hidden sm:flex items-center gap-2 text-sm font-semibold text-violet-700 hover:text-violet-900 transition-colors"
          >
            View all schools <ArrowRight size={16} />
          </button>
        </div>

        {loading && schools.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, index) => (
              <div
                key={`school-skeleton-${index}`}
                className="h-60 rounded-2xl border border-slate-100 bg-white animate-pulse"
              />
            ))}
          </div>
        ) : schools.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <h3 className="font-display text-xl font-black text-slate-900">
              Schools are unavailable
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              {error ?? 'We could not load schools right now. Please refresh shortly.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-4 gap-5">
            {schools.map((school, idx) => (
              <SchoolCard
                key={school.id}
                school={school}
                delay={idx * 0.05}
                isActive={activeSchool === school.shortName}
                onBrowse={() => onSchoolSelect?.(school.shortName)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function SchoolCard({
  school,
  delay,
  isActive,
  onBrowse,
}: {
  school: SchoolGridItem;
  delay: number;
  isActive: boolean;
  onBrowse: () => void;
}) {
  const listingCount = school.stats?.listingCount ?? school.hostelCount;

  return (
    <div
      className={`bg-white rounded-2xl border overflow-hidden card-hover group ${
        isActive ? 'border-violet-300 ring-2 ring-violet-100' : 'border-slate-100'
      }`}
      style={{ animationDelay: `${delay}s` }}
    >
      <div className={`bg-gradient-to-br ${school.color} p-6 relative overflow-hidden`}>
        <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -translate-y-6 translate-x-6" />
        <div className="absolute bottom-0 left-0 w-14 h-14 bg-white/10 rounded-full translate-y-4 -translate-x-4" />
        <div className="relative flex items-start justify-between">
          {school.logoSrc ? (
            <div className="w-10 h-10 rounded-xl overflow-hidden bg-white/15 flex items-center justify-center">
              <AppImage
                src={school.logoSrc}
                alt={`${school.shortName} logo`}
                width={40}
                height={40}
                className="w-10 h-10 object-contain"
                fallbackSrc="/assets/images/no_image.png"
              />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center text-xs font-black text-white tracking-wide">
              {school.emoji}
            </div>
          )}
          {school.popular && (
            <span className="bg-amber-400 text-white text-xs font-bold px-2 py-0.5 rounded-full">
              Popular
            </span>
          )}
        </div>
        <div className="relative mt-3">
          <div className="font-display text-xl font-black text-white leading-tight">
            {school.shortName}
          </div>
        </div>
      </div>

      <div className="p-4">
        <div className="font-display text-sm font-bold text-slate-800 leading-tight mb-2 line-clamp-1">
          {school.name}
        </div>
        <div className="flex items-center gap-1 text-slate-500 text-xs mb-3">
          <MapPin size={12} className="flex-shrink-0" />
          <span className="truncate">{school.location}</span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Building2 size={14} className="text-slate-400" />
            <span className="text-xs font-bold text-slate-700">{listingCount} hostels</span>
          </div>
          <span className={`text-xs font-bold px-2 py-1 rounded-lg ${school.accent}`}>
            From {school.startingPrice}
          </span>
        </div>

        <button
          type="button"
          onClick={onBrowse}
          className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-50 text-slate-700 text-sm font-semibold hover:bg-violet-50 hover:text-violet-700 transition-all duration-150 group-hover:bg-violet-50 group-hover:text-violet-700 border border-slate-100"
        >
          Browse Hostels{' '}
          <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
        </button>
      </div>
    </div>
  );
}
