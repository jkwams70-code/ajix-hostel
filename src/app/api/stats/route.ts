import { NextRequest, NextResponse } from 'next/server';
import { getPublicHostelsSnapshot } from '@/server/adminStore';
import { hostelListings } from '@/data/hostels';

const ALL_SCHOOLS_FILTER = 'All';

function uniqueCount(values: string[]): number {
  return new Set(values).size;
}

function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase();
}

export async function GET(request: NextRequest) {
  const hostels = await (async () => {
    try {
      return await getPublicHostelsSnapshot();
    } catch {
      return hostelListings.map((hostel) => ({
        ...hostel,
        agentId: `agent-${hostel.id}`,
        rules: Array.isArray(hostel.rules) ? hostel.rules : [],
      }));
    }
  })();
  const availableSchoolFilters = [
    ALL_SCHOOLS_FILTER,
    ...Array.from(new Set(hostels.map((hostel) => hostel.school))),
  ];

  const searchParams = request.nextUrl.searchParams;
  const requestedSchool = searchParams.get('school') ?? ALL_SCHOOLS_FILTER;
  const schoolFilter = availableSchoolFilters.includes(requestedSchool)
    ? requestedSchool
    : ALL_SCHOOLS_FILTER;
  const query = normalizeSearchText(searchParams.get('q') ?? '');

  const filteredHostels = hostels.filter((hostel) => {
    const schoolMatches = schoolFilter === ALL_SCHOOLS_FILTER || hostel.school === schoolFilter;
    if (!schoolMatches) {
      return false;
    }

    if (!query) {
      return true;
    }

    const searchableText = [
      hostel.name,
      hostel.school,
      hostel.location,
      hostel.distance,
      hostel.price,
      hostel.roomTypes.join(' '),
      hostel.amenities.join(' '),
      hostel.agentName,
    ]
      .join(' ')
      .toLowerCase();

    return searchableText.includes(query);
  });

  const totalCatalogListings = filteredHostels.length;
  const verifiedAgents = uniqueCount(
    filteredHostels.filter((listing) => listing.verified).map((listing) => listing.agentPhone)
  );
  const universitiesCovered = uniqueCount(filteredHostels.map((listing) => listing.school));
  const studentReviews = filteredHostels.reduce((sum, listing) => sum + listing.reviewCount, 0);

  return NextResponse.json(
    {
      data: {
        totalCatalogListings,
        verifiedAgents,
        universitiesCovered,
        studentReviews,
      },
      meta: {
        filteredListings: filteredHostels.length,
        filters: {
          school: schoolFilter,
          q: query,
        },
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
