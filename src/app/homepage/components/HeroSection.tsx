'use client';

import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, GraduationCap, MapPin, Search, Star } from 'lucide-react';

interface HeroSectionProps {
  selectedSchool: string;
  schoolOptions: string[];
  searchQuery: string;
  onSchoolChange: (school: string) => void;
  onSearchQueryChange: (query: string) => void;
  onSearch: () => void;
}

export default function HeroSection({
  selectedSchool,
  schoolOptions,
  searchQuery,
  onSchoolChange,
  onSearchQueryChange,
  onSearch,
}: HeroSectionProps) {
  const [schoolOpen, setSchoolOpen] = useState(false);

  return (
    <section id="about-ajix" className="gradient-hero relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-20 -right-20 w-80 h-80 bg-violet-400/15 rounded-full blur-2xl" />
        <div className="absolute bottom-0 -left-20 w-72 h-72 bg-amber-400/10 rounded-full blur-2xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full bg-gradient-to-b from-transparent to-purple-900/20" />
      </div>

      <div className="relative max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 pt-16 pb-20 lg:pt-24 lg:pb-28">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-white/15 border border-white/20 rounded-full px-4 py-1.5 mb-6">
            <span className="w-2 h-2 bg-amber-400 rounded-full animate-pulse" />
            <span className="text-white/90 text-sm font-semibold">
              Ghana&apos;s #1 Student Hostel Platform
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-black text-white leading-tight mb-4">
            Find Your Perfect <span className="text-gradient">Student Hostel</span>
            <br />
            Near Campus
          </h1>

          <p className="text-white/80 text-lg sm:text-xl max-w-2xl mx-auto mb-10 font-body leading-relaxed">
            Browse verified hostels near UDS, Legon, KNUST, UHAS, UPSA and more. Connect directly
            with agents via WhatsApp - no middleman, no stress.
          </p>

          <div className="bg-white rounded-2xl shadow-2xl p-3 sm:p-4 max-w-3xl mx-auto">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                onSearch();
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <div className="relative flex-1">
                <button
                  type="button"
                  onClick={() => setSchoolOpen((prev) => !prev)}
                  className="w-full flex items-center gap-2 px-4 py-3.5 rounded-xl border-2 border-slate-100 hover:border-violet-300 bg-slate-50 text-left transition-all duration-150"
                >
                  <MapPin size={18} className="text-violet-600 flex-shrink-0" />
                  <span className="flex-1 text-sm font-semibold text-slate-800 truncate">
                    {selectedSchool}
                  </span>
                  <ChevronDown
                    size={16}
                    className={`text-slate-400 transition-transform ${schoolOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {schoolOpen && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl border border-slate-100 shadow-xl z-50 overflow-hidden animate-fade-in">
                    {schoolOptions.map((school) => (
                      <button
                        type="button"
                        key={`school-opt-${school}`}
                        onClick={() => {
                          onSchoolChange(school);
                          setSchoolOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 text-sm font-medium hover:bg-violet-50 hover:text-violet-700 transition-colors ${
                          selectedSchool === school
                            ? 'bg-violet-50 text-violet-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {school}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative flex-[2]">
                <Search
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  placeholder="Search hostel name, area, price range..."
                  value={searchQuery}
                  onChange={(event) => onSearchQueryChange(event.target.value)}
                  className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-slate-100 focus:border-violet-400 focus:outline-none text-sm font-body text-slate-800 placeholder:text-slate-400 bg-slate-50 transition-all duration-150"
                />
              </div>

              <button
                type="submit"
                className="btn-primary whitespace-nowrap px-8 py-3.5 text-base rounded-xl"
              >
                Search
              </button>
            </form>

            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100">
              {['Under GHS 500/sem', 'Self-contained', 'Free WiFi', 'Generator', 'Near Campus'].map(
                (tag) => (
                  <button
                    type="button"
                    key={`tag-${tag}`}
                    onClick={() => {
                      onSearchQueryChange(tag);
                      onSearch();
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold bg-violet-50 text-violet-700 border border-violet-100 hover:bg-violet-100 transition-colors"
                  >
                    {tag}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-6 mt-8">
            <div className="flex items-center gap-2 text-white/80">
              <CheckCircle2 size={16} className="text-emerald-300" />
              <span className="text-sm font-semibold">2,400+ Verified Listings</span>
            </div>
            <div className="flex items-center gap-2 text-white/80">
              <Star size={16} className="text-amber-300" />
              <span className="text-sm font-semibold">4.7 Avg. Rating</span>
            </div>
            <div className="flex items-center gap-2 text-white/80">
              <GraduationCap size={16} className="text-blue-300" />
              <span className="text-sm font-semibold">12 Universities Covered</span>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0">
        <svg
          viewBox="0 0 1440 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full"
        >
          <path
            d="M0 40L1440 40L1440 20C1200 0 960 40 720 20C480 0 240 40 0 20L0 40Z"
            fill="rgb(248 250 252)"
          />
        </svg>
      </div>
    </section>
  );
}
