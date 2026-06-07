'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import PublicTopbar from '@/components/PublicTopbar';
import HeroSection from './components/HeroSection';
import StatsBar from './components/StatsBar';
import SchoolsGrid from './components/SchoolsGrid';
import FeaturedHostels from './components/FeaturedHostels';
import AgentCTABanner from './components/AgentCTABanner';
import HomepageFooter from './components/HomepageFooter';

const FEATURED_SECTION_ID = 'featured-hostels';
const ALL_UNIVERSITIES_OPTION = 'All Universities';
const ALL_SCHOOLS_FILTER = 'All';
const SCHOOLS_AUTO_REFRESH_MS = 60000;

type SchoolApiItem = {
  id: string;
  name: string;
  shortName: string;
  heroLabel: string;
  location: string;
  hostelCount: number;
  startingPrice: string;
  color: string;
  accent: string;
  emoji: string;
  popular: boolean;
  stats?: {
    listingCount: number;
    availableRooms: number;
    lowestListingPrice: number | null;
  };
};

type SchoolsApiResponse = {
  data?: SchoolApiItem[];
};

export default function HomepagePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedSchool, setSelectedSchool] = useState(ALL_UNIVERSITIES_OPTION);
  const [searchQuery, setSearchQuery] = useState('');
  const [schoolFilter, setSchoolFilter] = useState(ALL_SCHOOLS_FILTER);
  const [schools, setSchools] = useState<SchoolApiItem[]>([]);
  const [schoolsLoading, setSchoolsLoading] = useState(true);
  const [schoolsError, setSchoolsError] = useState<string | null>(null);
  const [schoolsRefreshToken, setSchoolsRefreshToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSchools() {
      try {
        setSchoolsLoading(true);
        setSchoolsError(null);

        const response = await fetch('/api/schools', {
          signal: controller.signal,
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch schools: ${response.status}`);
        }

        const payload = (await response.json()) as SchoolsApiResponse;
        const nextSchools = Array.isArray(payload.data) ? payload.data : [];
        setSchools(nextSchools);
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') {
          return;
        }
        setSchoolsError('Unable to load schools right now.');
      } finally {
        setSchoolsLoading(false);
      }
    }

    loadSchools();

    return () => {
      controller.abort();
    };
  }, [schoolsRefreshToken]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      setSchoolsRefreshToken((prev) => prev + 1);
    }, SCHOOLS_AUTO_REFRESH_MS);

    const onFocus = () => {
      setSchoolsRefreshToken((prev) => prev + 1);
    };

    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    router.prefetch('/agent-onboarding');
    router.prefetch('/admin-login');
    router.prefetch('/admin-panel');
  }, [router]);

  const heroSchoolOptions = useMemo(
    () => [ALL_UNIVERSITIES_OPTION, ...schools.map((school) => school.heroLabel)],
    [schools]
  );

  const schoolFilters = useMemo(
    () => [ALL_SCHOOLS_FILTER, ...schools.map((school) => school.shortName)],
    [schools]
  );

  const heroToFilterSchoolMap = useMemo(() => {
    const map: Record<string, string> = {
      [ALL_UNIVERSITIES_OPTION]: ALL_SCHOOLS_FILTER,
    };

    for (const school of schools) {
      map[school.heroLabel] = school.shortName;
    }

    return map;
  }, [schools]);

  const filterToHeroSchoolMap = useMemo(() => {
    const map: Record<string, string> = {
      [ALL_SCHOOLS_FILTER]: ALL_UNIVERSITIES_OPTION,
    };

    for (const school of schools) {
      map[school.shortName] = school.heroLabel;
    }

    return map;
  }, [schools]);

  const searchParamsKey = searchParams.toString();

  const resolvedSchoolFilter = useMemo(
    () => heroToFilterSchoolMap[selectedSchool] ?? ALL_SCHOOLS_FILTER,
    [heroToFilterSchoolMap, selectedSchool]
  );

  useEffect(() => {
    if (!heroSchoolOptions.includes(selectedSchool)) {
      setSelectedSchool(ALL_UNIVERSITIES_OPTION);
    }
  }, [heroSchoolOptions, selectedSchool]);

  useEffect(() => {
    if (!schoolFilters.includes(schoolFilter)) {
      setSchoolFilter(ALL_SCHOOLS_FILTER);
    }
  }, [schoolFilters, schoolFilter]);

  useEffect(() => {
    if (schools.length === 0) {
      return;
    }

    const requestedSchool = searchParams.get('school')?.trim() || '';
    if (requestedSchool) {
      const normalizedSchool = requestedSchool.toLowerCase();
      const matchedSchool = schools.find((school) =>
        [school.shortName, school.heroLabel, school.name].some(
          (value) => value.toLowerCase() === normalizedSchool
        )
      );

      if (matchedSchool) {
        setSchoolFilter(matchedSchool.shortName);
        setSelectedSchool(matchedSchool.heroLabel);
      }
    }

    const requestedQuery = searchParams.get('q');
    if (requestedQuery !== null) {
      setSearchQuery(requestedQuery);
    }
  }, [searchParamsKey, schools]);

  const scrollToFeatured = () => {
    if (typeof window === 'undefined') {
      return;
    }

    const section = document.getElementById(FEATURED_SECTION_ID);
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const syncSchoolQuery = (nextSchool: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextSchool) {
      params.set('school', nextSchool);
    } else {
      params.delete('school');
    }
    const nextQuery = params.toString();
    router.replace(nextQuery ? `${window.location.pathname}?${nextQuery}` : window.location.pathname, {
      scroll: false,
    });
  };

  const handleSearch = () => {
    setSchoolFilter(resolvedSchoolFilter);
    syncSchoolQuery(resolvedSchoolFilter);
    scrollToFeatured();
  };

  const handleSchoolCardSelect = (schoolShortName: string) => {
    setSchoolFilter(schoolShortName);
    setSelectedSchool(filterToHeroSchoolMap[schoolShortName] ?? ALL_UNIVERSITIES_OPTION);
    syncSchoolQuery(schoolShortName);
    scrollToFeatured();
  };

  const handleFeaturedFilterChange = (nextFilter: string) => {
    setSchoolFilter(nextFilter);
    setSelectedSchool(filterToHeroSchoolMap[nextFilter] ?? ALL_UNIVERSITIES_OPTION);
    syncSchoolQuery(nextFilter);
  };

  const handleResetToAllSchools = () => {
    setSchoolFilter(ALL_SCHOOLS_FILTER);
    setSelectedSchool(ALL_UNIVERSITIES_OPTION);
    syncSchoolQuery(ALL_SCHOOLS_FILTER);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicTopbar />
      <main>
        <HeroSection
          selectedSchool={selectedSchool}
          schoolOptions={heroSchoolOptions}
          searchQuery={searchQuery}
          onSchoolChange={setSelectedSchool}
          onSearchQueryChange={setSearchQuery}
          onSearch={handleSearch}
        />
        <StatsBar schoolFilter={schoolFilter} searchQuery={searchQuery} />
        <SchoolsGrid
          schools={schools}
          loading={schoolsLoading}
          error={schoolsError}
          activeSchool={schoolFilter}
          onSchoolSelect={handleSchoolCardSelect}
        />
        <FeaturedHostels
          sectionId={FEATURED_SECTION_ID}
          schoolFilter={schoolFilter}
          schoolFilters={schoolFilters}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onSchoolFilterChange={handleFeaturedFilterChange}
          onResetToAllSchools={handleResetToAllSchools}
        />
        <AgentCTABanner />
      </main>
      <HomepageFooter />
    </div>
  );
}
