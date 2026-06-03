import { NextRequest, NextResponse } from 'next/server';
import { getPublicHostelsSnapshot } from '@/server/adminStore';
import { schoolCatalog, hostelListings } from '@/data/hostels';

function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase();
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = normalizeSearchText(searchParams.get('q') ?? '');

  const hostels = await (async () => {
    try {
      return await getPublicHostelsSnapshot();
    } catch {
      return hostelListings.map((hostel) => ({
        ...hostel,
        rules: Array.isArray(hostel.rules) ? hostel.rules : [],
      }));
    }
  })();

  const catalogByShortName = new Map(schoolCatalog.map((school) => [school.shortName, school]));
  const schoolNames = Array.from(
    new Set([...schoolCatalog.map((school) => school.shortName), ...hostels.map((hostel) => hostel.school)])
  );

  const schools = schoolNames.map((shortName, index) => {
    const relatedListings = hostels.filter((hostel) => hostel.school === shortName);
    const availableRooms = relatedListings.reduce((sum, listing) => sum + Math.max(0, listing.available || 0), 0);
    const prices = relatedListings
      .map((listing) => Number.parseInt(String(listing.price).replace(/[^\d]/g, ''), 10))
      .filter((value) => Number.isFinite(value) && value > 0);
    const lowestListingPrice = prices.length > 0 ? Math.min(...prices) : null;
    const catalogItem = catalogByShortName.get(shortName);

    if (catalogItem) {
      return {
        ...catalogItem,
        hostelCount: relatedListings.length,
        startingPrice: lowestListingPrice !== null ? `GHS ${lowestListingPrice}` : catalogItem.startingPrice,
        stats: {
          listingCount: relatedListings.length,
          availableRooms,
          lowestListingPrice,
        },
      };
    }

    return {
      id: `school-custom-${index + 1}`,
      name: shortName,
      shortName,
      heroLabel: shortName,
      location: 'Ghana',
      hostelCount: relatedListings.length,
      startingPrice: lowestListingPrice !== null ? `GHS ${lowestListingPrice}` : 'GHS 0',
      color: 'from-slate-600 to-slate-800',
      accent: 'bg-slate-100 text-slate-700',
      emoji: shortName.slice(0, 2).toUpperCase(),
      popular: false,
      stats: {
        listingCount: relatedListings.length,
        availableRooms,
        lowestListingPrice,
      },
    };
  });

  const data = query
    ? schools.filter((school) => {
        const searchableText = [school.name, school.shortName, school.heroLabel, school.location]
          .join(' ')
          .toLowerCase();

        return searchableText.includes(query);
      })
    : schools;

  return NextResponse.json(
    {
      data,
      meta: {
        total: schools.length,
        returned: data.length,
        filters: {
          q: query,
        },
      },
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}
