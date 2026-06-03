import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck, MessageCircle, Phone } from 'lucide-react';
import PublicTopbar from '@/components/PublicTopbar';
import HomepageFooter from '@/app/homepage/components/HomepageFooter';
import { getPublicAgentProfile } from '@/server/adminStore';
import { getReviewSummaryForAgents, listReviewsForTarget } from '@/server/reviewStore';
import { hostelListings } from '@/data/hostels';
import AgentListingsPanel from './AgentListingsPanel';
import AgentReviewCard from './AgentReviewCard';
import AgentStatsBlocks from './AgentStatsBlocks';

function toWhatsAppHref(value: string): string {
  const digitsOnly = value.replace(/[^\d]/g, '');
  return digitsOnly ? `https://wa.me/${digitsOnly}` : '#';
}

function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'N/A';
  }

  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function normalizePhoneDigits(value: string): string {
  return value.replace(/[^\d]/g, '');
}

function deriveFallbackAgentId(phone: string, fallbackName: string): string {
  const digits = normalizePhoneDigits(phone);
  if (digits) {
    return `agent-${digits.slice(-10)}`;
  }
  return `agent-${slugify(fallbackName || 'agent')}`;
}

function buildFallbackProfile(agentId: string) {
  const related = hostelListings.filter(
    (hostel) => deriveFallbackAgentId(hostel.agentPhone || '', hostel.agentName || 'Agent') === agentId
  );
  if (related.length === 0) {
    return null;
  }

  const first = related[0];
  const schools = Array.from(new Set(related.map((item) => item.school))).sort((a, b) => a.localeCompare(b));
  const totalReviews = related.reduce((sum, item) => sum + item.reviewCount, 0);
  const avgRating = related.length > 0
    ? Number((related.reduce((sum, item) => sum + item.rating, 0) / related.length).toFixed(1))
    : null;
  const now = new Date().toISOString();

  return {
    id: agentId,
    name: first.agentName,
    avatar: first.agentAvatar || undefined,
    phone: first.agentPhone || '',
    whatsapp: first.agentWhatsApp || first.agentPhone || '',
    verified: true,
    status: 'active' as const,
    schools,
    totalListings: related.length,
    avgRating,
    totalReviews,
    joinDate: now,
    lastActivityAt: now,
    listings: related.map((item) => ({
      id: item.id,
      name: item.name,
      school: item.school,
      location: item.location,
      distance: item.distance,
      price: item.price,
      period: item.period,
      rating: item.rating,
      reviewCount: item.reviewCount,
      roomTypes: [...item.roomTypes],
      amenities: [...item.amenities],
      rules: Array.isArray(item.rules) ? [...item.rules] : [],
      roomDetails: (Array.isArray(item.roomDetails) && item.roomDetails.length > 0
        ? item.roomDetails
        : item.roomTypes.map((roomType, index) => ({
            id: `fallback-${item.id}-${index + 1}`,
            type: roomType,
            price: item.price.replace(/^GHS\s*/i, '').trim(),
            period: item.period,
            totalRooms:
              index === 0 ? Math.max(0, item.totalRooms - Math.max(0, item.roomTypes.length - 1)) : 1,
            amenities: [...item.amenities],
            photos: Array.isArray(item.photos) && item.photos.length > 0 ? [...item.photos] : [item.image],
          }))).map((room) => ({
        ...room,
        period: room.period || item.period,
      })),
      available: item.available,
      totalRooms: item.totalRooms,
      image: item.image,
      photos: Array.isArray(item.photos) ? [...item.photos] : [item.image],
      imageAlt: item.imageAlt,
      verified: item.verified,
    })),
  };
}

export default async function AgentProfilePage({
  params,
}: {
  params: Promise<{ agentId: string }>;
}) {
  const { agentId } = await params;
  const profile =
    (await getPublicAgentProfile(agentId)) ?? buildFallbackProfile(agentId);

  if (!profile || profile.totalListings <= 0) {
    notFound();
  }

  const whatsappHref = toWhatsAppHref(profile.whatsapp || profile.phone);
  const agentReviewSummary = (await getReviewSummaryForAgents([profile.id])).get(profile.id);
  const agentReviews = await listReviewsForTarget('agent', profile.id);
  const topAgentReview = agentReviews[0] || null;
  const effectiveAvgRating =
    agentReviewSummary && agentReviewSummary.reviewCount > 0
      ? agentReviewSummary.avgRating
      : profile.avgRating;
  const effectiveTotalReviews =
    agentReviewSummary && agentReviewSummary.reviewCount > 0
      ? agentReviewSummary.reviewCount
      : profile.totalReviews;
  return (
    <>
      <PublicTopbar />
      <main className="bg-slate-50 min-h-screen">
        <section className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/homepage"
              className="inline-flex items-center rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-100 transition-colors"
            >
              Homepage
            </Link>
          </div>

          <div className="mt-4 rounded-2xl border border-slate-100 bg-white p-5 sm:p-6 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                {profile.avatar ? (
                  <img
                    src={profile.avatar}
                    alt={`${profile.name} avatar`}
                    className="w-14 h-14 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full gradient-primary text-white text-lg font-bold flex items-center justify-center">
                    {profile.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <h1 className="truncate font-display text-2xl sm:text-3xl font-black text-slate-900">
                        {profile.name}
                      </h1>
                      {profile.verified && <BadgeCheck size={20} className="shrink-0 text-violet-600" />}
                    </div>
                    <div className="shrink-0">
                      <AgentReviewCard
                        agentId={profile.id}
                        agentName={profile.name}
                        fallbackRating={effectiveAvgRating}
                        fallbackReviewCount={effectiveTotalReviews}
                        variant="inline"
                      />
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">Verified AJIX hostel agent profile</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                <a
                  href={`tel:${profile.phone}`}
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 transition-colors"
                >
                  <Phone size={14} /> {profile.phone}
                </a>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 bg-emerald-500 text-white text-sm font-semibold hover:bg-emerald-600 transition-colors"
                >
                  <MessageCircle size={14} /> WhatsApp
                </a>
              </div>
            </div>

            <AgentStatsBlocks
              avgRating={effectiveAvgRating}
              totalReviews={effectiveTotalReviews}
              reviews={agentReviews.map((review) => ({
                id: review.id,
                rating: review.rating,
                comment: review.comment,
                authorName: review.authorName,
              }))}
              totalListings={profile.totalListings}
              listings={profile.listings.map((listing) => ({ id: listing.id, name: listing.name }))}
              schools={profile.schools}
            />

            {topAgentReview ? (
              <div className="mt-4 rounded-xl border border-violet-100 bg-violet-50 px-4 py-3">
                <p className="text-xs font-semibold text-violet-700">Top Agent Review</p>
                <p className="text-sm text-slate-700 mt-1">&quot;{topAgentReview.comment}&quot;</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {topAgentReview.authorName} | {topAgentReview.likeCount} likes
                </p>
              </div>
            ) : null}

            <div className="mt-4 text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
              <span>Joined: {formatDate(profile.joinDate)}</span>
              <span>Last activity: {formatDate(profile.lastActivityAt)}</span>
              <span>Status: {profile.status}</span>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-slate-100 bg-white p-5 sm:p-6 shadow-sm">
            <h2 className="font-display text-xl font-black text-slate-900">Listed Hostels</h2>
            <p className="text-sm text-slate-500 mt-1">
              {profile.schools.join(', ')}
            </p>

            <AgentListingsPanel
              listings={profile.listings}
              agentName={profile.name}
              agentAvatar={profile.avatar}
              agentPhone={profile.phone}
              agentWhatsApp={profile.whatsapp || profile.phone}
            />
          </div>
        </section>
      </main>
      <HomepageFooter />
    </>
  );
}
