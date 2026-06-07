'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  BedDouble,
  CheckCircle2,
  ChevronLeft,
  Droplets,
  Edit2,
  ExternalLink,
  GraduationCap,
  Home,
  MapPin,
  MessageCircle,
  Phone,
  Rocket,
  Shield,
  Star,
  Tv,
  User,
  Wifi,
  Wind,
  Zap,
} from 'lucide-react';
import type { OnboardingData } from './AgentOnboardingWizard';
import { addAgentListingForEmail, readAgentSession } from '../lib/agentStorage';
import { uploadImageIfNeeded, uploadImageListIfNeeded } from '../lib/imageUploadClient';

const amenityIconMap: Record<string, React.ElementType> = {
  WiFi: Wifi,
  Generator: Zap,
  'Air Condition': Wind,
  Security: Shield,
  TV: Tv,
  'Running Water': Droplets,
};

type Props = {
  data: OnboardingData;
  flow: 'full' | 'listing';
  onBack: () => void;
  onOpenDashboard?: () => void;
};

export default function StepReview({ data, flow, onBack, onOpenDashboard }: Props) {
  const [launching, setLaunching] = useState(false);
  const [launched, setLaunched] = useState(false);
  const isFullFlow = flow === 'full';
  const totalSteps = isFullFlow ? 3 : 2;
  const listingStepNumber = isFullFlow ? 2 : 1;
  const roomsStepNumber = isFullFlow ? 3 : 2;

  const handleLaunch = async () => {
    const session = readAgentSession();
    if (!session) {
      toast.error('Please sign in again before launching your listing.');
      return;
    }

    setLaunching(true);

    try {
      const uploadedAccountAvatar = await uploadImageIfNeeded(data.account.avatar || '', 'agent-avatar');
      const uploadedRooms = await Promise.all(
        data.rooms.map(async (room) => ({
          ...room,
          photos: await uploadImageListIfNeeded(room.photos || [], 'hostel-room'),
        }))
      );
      const roomPhotos = uploadedRooms.flatMap((room) =>
        Array.isArray(room.photos) ? room.photos : []
      );
      const uploadedListingPhotos = await uploadImageListIfNeeded(data.listing.photos || [], 'hostel-listing');
      const listingForSubmit = {
        ...data.listing,
        photos: Array.from(new Set([...(uploadedListingPhotos || []), ...roomPhotos.filter(Boolean)])),
      };

      await new Promise((resolve) => setTimeout(resolve, 1200));
      const submitResponse = await fetch('/api/listings/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientReference: `agent:${session.email}:${data.listing.hostelName}:${data.listing.school}:${data.listing.address}`,
          account: {
            fullName: session.fullName || data.account.fullName,
            email: session.email,
            avatar: uploadedAccountAvatar || '',
          },
          agency: data.agency,
          listing: listingForSubmit,
          rooms: uploadedRooms,
        }),
      });

      if (!submitResponse.ok) {
        throw new Error('Submission failed');
      }

      addAgentListingForEmail({
        email: session.email,
        fullName: session.fullName || data.account.fullName,
        avatar: uploadedAccountAvatar || '',
        agency: data.agency,
        listing: listingForSubmit,
        rooms: uploadedRooms,
      });

      // Also sync profile to server for cross-device access
      const { getAgentProfileByEmail } = await import('../lib/agentStorage');
      const updatedProfile = getAgentProfileByEmail(session.email);
      if (updatedProfile) {
        try {
          await fetch('/api/agents/profile-sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedProfile),
          });
        } catch {
          // Sync error, but listing still created locally
        }
      }

      setLaunched(true);
      toast.success('Your hostel listing has been submitted for review.');
    } catch {
      toast.error('Unable to launch your listing right now. Please try again.');
    } finally {
      setLaunching(false);
    }
  };

  if (launched) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-12 flex flex-col items-center text-center">
          <div className="w-20 h-20 gradient-primary rounded-3xl flex items-center justify-center mb-6 shadow-glow">
            <CheckCircle2 size={40} className="text-white" />
          </div>
          <h2 className="font-display text-3xl font-black text-slate-900 mb-3">Listing Submitted</h2>
          <p className="text-slate-500 text-base max-w-md mb-2 leading-relaxed">
            Your listing for <span className="font-bold text-slate-800">{data.listing.hostelName}</span> has been
            sent for admin review. It should go live within 24 hours.
          </p>
          <p className="text-sm text-violet-700 font-semibold mb-8">You can now manage this listing from your dashboard.</p>

          <div className="flex flex-wrap gap-4 justify-center">
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3">
              <CheckCircle2 size={16} className="text-emerald-600" />
              <span className="text-sm font-semibold text-emerald-700">Profile saved</span>
            </div>
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3">
              <CheckCircle2 size={16} className="text-emerald-600" />
              <span className="text-sm font-semibold text-emerald-700">Listing submitted</span>
            </div>
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
              <Star size={16} className="text-amber-600" />
              <span className="text-sm font-semibold text-amber-700">Pending review (&lt;=24h)</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mt-8">
            {onOpenDashboard ? (
              <button type="button" onClick={onOpenDashboard} className="btn-primary flex items-center gap-2 text-sm">
                <ExternalLink size={15} /> Open Agent Dashboard
              </button>
            ) : (
              <Link href="/agent-onboarding" className="btn-primary flex items-center gap-2 text-sm">
                <ExternalLink size={15} /> Open Agent Dashboard
              </Link>
            )}
            <Link
              href="/homepage"
              className="flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
            >
              Go to Homepage
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="gradient-hero px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
            <Rocket size={20} className="text-white" />
          </div>
          <div>
            <h2 className="font-display text-xl font-black text-white">Review and Launch</h2>
            <p className="text-white/75 text-sm">Step {totalSteps} of {totalSteps} - Confirm your details before going live</p>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-5">
        {isFullFlow ? (
          <ReviewSection icon={User} title="Account & Agency" stepNumber={1} onEdit={() => {}}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 flex items-center gap-3">
                {data.account.avatar ? (
                  <img
                    src={data.account.avatar}
                    alt={`${data.account.fullName || 'Agent'} avatar`}
                    className="w-12 h-12 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-slate-400">
                    <User size={16} />
                  </div>
                )}
                <p className="text-xs text-slate-500">Profile photo shown on your public profile.</p>
              </div>
              <ReviewField label="Full Name" value={data.account.fullName || '-'} />
              <ReviewField label="Email" value={data.account.email || '-'} />
              <ReviewField label="Agency Name" value={data.agency.agencyName || '-'} />
              <ReviewField label="City" value={data.agency.city || '-'} />
              <div className="flex items-center gap-2">
                <Phone size={13} className="text-slate-400" />
                <span className="text-sm text-slate-700">{data.agency.phone || '-'}</span>
              </div>
              <div className="flex items-center gap-2">
                <MessageCircle size={13} className="text-emerald-500" />
                <span className="text-sm text-slate-700">{data.agency.whatsapp || '-'}</span>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs font-bold text-slate-500 mb-1.5">Verification ID</p>
                {data.agency.idImage ? (
                  <img
                    src={data.agency.idImage}
                    alt="Verification ID"
                    className="w-full max-w-sm h-40 rounded-xl object-cover border border-slate-200"
                  />
                ) : (
                  <p className="text-xs text-slate-400 italic">No ID image uploaded yet.</p>
                )}
              </div>
              {data.agency.schools.length > 0 && (
                <div className="sm:col-span-2">
                  <p className="text-xs font-bold text-slate-500 mb-1.5 flex items-center gap-1">
                    <GraduationCap size={12} /> Schools Covered
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {data.agency.schools.map((school) => (
                      <span
                        key={`review-school-${school}`}
                        className="text-xs font-semibold bg-violet-100 text-violet-700 px-2 py-0.5 rounded-md"
                      >
                        {school}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ReviewSection>
        ) : (
          <div className="rounded-2xl border border-violet-100 bg-violet-50/80 p-4">
            <p className="text-sm font-semibold text-violet-900">Publishing under your agent account</p>
            <p className="text-xs text-violet-700 mt-1">
              This listing will go live on the profile attached to {data.agency.agencyName || data.account.fullName || 'your account'}.
            </p>
          </div>
        )}

        <ReviewSection icon={Home} title="Hostel Listing" stepNumber={listingStepNumber} onEdit={() => {}}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <ReviewField label="Hostel Name" value={data.listing.hostelName || '-'} />
            <ReviewField label="Nearest University" value={data.listing.school || '-'} />
            <div className="sm:col-span-2 flex items-start gap-2">
              <MapPin size={13} className="text-slate-400 mt-0.5 flex-shrink-0" />
              <span className="text-sm text-slate-700">{data.listing.address || '-'}</span>
            </div>
            <ReviewField label="Distance to Campus" value={data.listing.distanceToCampus || '-'} />
            <ReviewField label="Landmark" value={data.listing.nearestLandmark || '-'} />
            {data.listing.photos.length > 0 && (
              <div className="sm:col-span-2">
                <p className="text-xs font-bold text-slate-500 mb-1.5">Photos ({data.listing.photos.length})</p>
                <div className="flex gap-2 overflow-x-auto">
                  {data.listing.photos.map((photo, index) => (
                    <img
                      key={`review-photo-${index}`}
                      src={photo}
                      alt={`Hostel photo ${index + 1}`}
                      className="w-16 h-16 object-cover rounded-lg flex-shrink-0"
                    />
                  ))}
                </div>
              </div>
            )}
            <div className="sm:col-span-2">
              <p className="text-xs font-bold text-slate-500 mb-1.5">Hostel Rules</p>
              {Array.isArray(data.listing.rules) && data.listing.rules.length > 0 ? (
                <ul className="text-xs text-slate-700 space-y-1">
                  {data.listing.rules.map((rule, index) => (
                    <li key={`review-rule-${index}`}>- {rule}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400 italic">No rules added.</p>
              )}
            </div>
          </div>
        </ReviewSection>

        <ReviewSection icon={BedDouble} title="Room Details" stepNumber={roomsStepNumber} onEdit={() => {}}>
          {data.rooms.length === 0 ? (
            <p className="text-sm text-slate-400 italic">No room details added yet.</p>
          ) : (
            <div className="space-y-3">
              {data.rooms.map((room) => (
                <div
                  key={`review-room-${room.id}`}
                  className="flex items-start justify-between p-3 bg-slate-50 rounded-xl border border-slate-100"
                >
                    <div>
                  <div className="font-semibold text-sm text-slate-800">{room.type || 'Unnamed type'}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{room.totalRooms} rooms</div>
                    {room.amenities.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {room.amenities.map((amenity) => {
                          const AmenityIcon = amenityIconMap[amenity];
                          return (
                            <span
                              key={`review-am-${room.id}-${amenity}`}
                              className="inline-flex items-center gap-1 text-xs text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded"
                            >
                              {AmenityIcon ? <AmenityIcon size={10} /> : null}
                              {amenity}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {Array.isArray(room.photos) && room.photos.length > 0 && (
                      <div className="mt-2 flex gap-1.5 overflow-x-auto">
                        {room.photos.map((photo, photoIndex) => (
                          <img
                            key={`review-room-photo-${room.id}-${photoIndex}`}
                            src={photo}
                            alt={`${room.type || 'Room'} photo ${photoIndex + 1}`}
                            className="w-14 h-14 object-cover rounded-lg flex-shrink-0"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="font-display text-lg font-black text-slate-900 tabular-nums">GHS {room.price || '-'}</div>
                    <div className="text-xs text-slate-400">{room.period || data.listing.period || '-'}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ReviewSection>

        <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl">
          <p className="text-xs font-bold text-blue-800 mb-1">What happens next?</p>
          <ul className="text-xs text-blue-700 space-y-1 leading-relaxed">
            <li>- AJIX reviews your listing within 24 hours.</li>
            <li>- You receive a notification when it is approved and live.</li>
            <li>- Students can contact you directly via phone and WhatsApp.</li>
            <li>- You can edit listing details from your dashboard.</li>
          </ul>
        </div>

        <div className="flex justify-between pt-2">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
          >
            <ChevronLeft size={16} /> Back
          </button>
          <button
            type="button"
            onClick={handleLaunch}
            disabled={launching}
            className="btn-amber flex items-center gap-2 min-w-[200px] justify-center text-base py-3.5"
          >
            {launching ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Launching your listing...
              </>
            ) : (
              <>
                <Rocket size={18} /> Launch My Listing
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function ReviewSection({
  icon: Icon,
  title,
  stepNumber,
  onEdit,
  children,
}: {
  icon: React.ElementType;
  title: string;
  stepNumber: number;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-slate-100 rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 gradient-primary rounded-lg flex items-center justify-center">
            <Icon size={14} className="text-white" />
          </div>
          <span className="font-display text-sm font-bold text-slate-800">
            Step {stepNumber}: {title}
          </span>
          <CheckCircle2 size={14} className="text-emerald-500" />
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="flex items-center gap-1 text-xs font-semibold text-violet-600 hover:text-violet-800 transition-colors"
        >
          <Edit2 size={12} /> Edit
        </button>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function ReviewField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-0.5">{label}</p>
      <p className="text-sm font-semibold text-slate-800">{value}</p>
    </div>
  );
}
