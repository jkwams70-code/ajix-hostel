'use client';

import { useEffect, useMemo, useState } from 'react';
import AppImage from '@/components/ui/AppImage';
import { distributeAvailabilityByRoomType, getRoomAvailability } from '@/lib/roomAvailability';
import { BadgeCheck, BedDouble, ChevronLeft, ChevronRight, MapPin, MessageCircle, Phone, Star, X } from 'lucide-react';

type AgentListingItem = {
  id: string;
  name: string;
  school: string;
  location: string;
  price: string;
  period: string;
  rating: number | null;
  reviewCount: number;
  available: number;
  totalRooms: number;
  image: string;
  imageAlt: string;
  verified: boolean;
  photos?: string[];
  roomTypes?: string[];
  amenities?: string[];
  rules?: string[];
  roomDetails?: {
    id: string;
    type: string;
    price: string;
    period?: string;
    totalRooms: number;
    amenities: string[];
    photos: string[];
  }[];
  distance?: string;
};

function toWhatsAppHref(value: string): string {
  const digitsOnly = value.replace(/[^\d]/g, '');
  return digitsOnly ? `https://wa.me/${digitsOnly}` : '#';
}

export default function AgentListingsPanel({
  listings,
  agentName,
  agentAvatar,
  agentPhone,
  agentWhatsApp,
}: {
  listings: AgentListingItem[];
  agentName: string;
  agentAvatar?: string;
  agentPhone: string;
  agentWhatsApp: string;
}) {
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [selectedRoomType, setSelectedRoomType] = useState<string>('all');

  const selectedListing = useMemo(
    () => listings.find((listing) => listing.id === selectedListingId) ?? null,
    [listings, selectedListingId]
  );

  const roomDetails = useMemo(() => {
    if (!selectedListing || !Array.isArray(selectedListing.roomDetails)) {
      return [] as NonNullable<AgentListingItem['roomDetails']>;
    }
    return selectedListing.roomDetails.filter((room) => room.type);
  }, [selectedListing]);

  const selectedRoomDetail = useMemo(() => {
    if (selectedRoomType === 'all') {
      return null;
    }
    return roomDetails.find((room) => room.type === selectedRoomType) || null;
  }, [roomDetails, selectedRoomType]);

  const galleryImages = useMemo(() => {
    if (!selectedListing) {
      return [] as string[];
    }

    if (selectedRoomDetail && Array.isArray(selectedRoomDetail.photos) && selectedRoomDetail.photos.length > 0) {
      return selectedRoomDetail.photos;
    }

    const images = Array.isArray(selectedListing.photos)
      ? selectedListing.photos.filter(Boolean)
      : [];
    if (images.length > 0) {
      return images;
    }
    return selectedListing.image ? [selectedListing.image] : [];
  }, [selectedListing, selectedRoomDetail]);

  useEffect(() => {
    if (!selectedListing) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedListing]);

  useEffect(() => {
    setGalleryIndex(0);
    setSelectedRoomType('all');
  }, [selectedListingId]);

  const whatsappHref = toWhatsAppHref(agentWhatsApp || agentPhone);
  const activeImage = galleryImages[galleryIndex] || selectedListing?.image || '';
  const hasMultipleImages = galleryImages.length > 1;
  const displayPrice = selectedRoomDetail?.price
    ? selectedRoomDetail.price.trim().toUpperCase().startsWith('GHS')
      ? selectedRoomDetail.price
      : `GHS ${selectedRoomDetail.price}`
    : selectedListing?.price || '';
  const displayPeriod = selectedRoomDetail?.period || selectedListing?.period || '';
  const displayAmenities =
    selectedRoomDetail && selectedRoomDetail.amenities.length > 0
      ? selectedRoomDetail.amenities
      : selectedListing?.amenities || [];
  const listingAvailability = getRoomAvailability(
    selectedListing?.available ?? 0,
    selectedListing?.totalRooms ?? 0
  );
  const roomAvailabilityByType = useMemo(() => {
    if (!selectedListing) {
      return new Map<string, { totalRooms: number; availableRooms: number; bookedRooms: number }>();
    }
    const distribution = distributeAvailabilityByRoomType(
      roomDetails.map((room) => ({ id: room.id, totalRooms: room.totalRooms })),
      listingAvailability.availableRooms,
      listingAvailability.totalRooms
    );
    return new Map(distribution.map((item) => [item.id, item]));
  }, [roomDetails, selectedListing, listingAvailability.availableRooms, listingAvailability.totalRooms]);

  return (
    <>
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {listings.map((listing) => {
          const counts = getRoomAvailability(listing.available, listing.totalRooms);
          return (
            <button
              type="button"
              key={listing.id}
              onClick={() => setSelectedListingId(listing.id)}
              className="text-left rounded-xl border border-slate-100 overflow-hidden bg-white hover:shadow-md transition-shadow"
            >
              <div className="relative h-40 bg-slate-100">
                <AppImage
                  src={listing.image}
                  alt={listing.imageAlt}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 33vw"
                />
              </div>
              <div className="p-3">
                <p className="font-semibold text-slate-900">{listing.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {listing.school} - {listing.location}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-slate-900">{listing.price}</span>
                  <span className="text-xs text-slate-500">{listing.period}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                  <span>Rating: {listing.rating ?? 'N/A'} ({listing.reviewCount})</span>
                  <span>Left: {counts.availableRooms} | Booked: {counts.bookedRooms}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {selectedListing && (
        <div
          className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm px-4 py-6 sm:py-10 overflow-y-auto"
          onClick={() => setSelectedListingId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Hostel details"
        >
          <div
            className="mx-auto w-full max-w-4xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative h-56 sm:h-72 bg-slate-100">
              <AppImage
                src={activeImage}
                alt={selectedListing.imageAlt}
                fill
                priority
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 1024px"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />

              {hasMultipleImages && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIndex((index) => (index === 0 ? galleryImages.length - 1 : index - 1))
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                    aria-label="Previous hostel image"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIndex((index) =>
                        index === galleryImages.length - 1 ? 0 : index + 1
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                    aria-label="Next hostel image"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setSelectedListingId(null)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 text-slate-700 hover:bg-white flex items-center justify-center shadow-sm"
                aria-label="Close hostel details"
              >
                <X size={16} />
              </button>

              <div className="absolute left-4 bottom-4 text-white">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-display text-2xl sm:text-3xl font-black">{selectedListing.name}</h3>
                  {selectedListing.verified && <BadgeCheck size={20} className="text-violet-300" />}
                </div>
                <p className="text-sm text-white/90">
                  {selectedListing.location} - {selectedListing.school}
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                {selectedListing.distance && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-full px-2.5 py-1 bg-slate-100 text-slate-700">
                    <MapPin size={12} />
                    {selectedListing.distance}
                  </div>
                )}

                {Array.isArray(selectedListing.roomTypes) && selectedListing.roomTypes.length > 0 && (
                  <div>
                    <h4 className="text-sm font-bold text-slate-800 mb-2">Room Type Gallery</h4>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRoomType('all');
                          setGalleryIndex(0);
                        }}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border transition-colors ${
                          selectedRoomType === 'all'
                            ? 'bg-violet-100 text-violet-700 border-violet-200'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        All Photos
                      </button>
                      {selectedListing.roomTypes.map((roomType) => (
                        <button
                          type="button"
                          key={`${selectedListing.id}-room-${roomType}`}
                          onClick={() => {
                            setSelectedRoomType(roomType);
                            setGalleryIndex(0);
                          }}
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border transition-colors ${
                            selectedRoomType === roomType
                              ? 'bg-violet-100 text-violet-700 border-violet-200'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <BedDouble size={12} /> {roomType}
                        </button>
                      ))}
                    </div>
                    {selectedRoomDetail && (
                      <p className="text-xs text-slate-500 mt-2">
                        Showing only photos for <span className="font-semibold text-slate-700">{selectedRoomDetail.type}</span>
                      </p>
                    )}
                  </div>
                )}

                {roomDetails.length > 0 && (
                  <div>
                    <h4 className="text-sm font-bold text-slate-800 mb-2">Room Occupancy by Type</h4>
                    <div className="space-y-2">
                      {roomDetails.map((room) => {
                        const counts = roomAvailabilityByType.get(room.id);
                        return (
                          <div
                            key={`${selectedListing.id}-room-occupancy-${room.id}`}
                            className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                          >
                            <div className="text-sm font-semibold text-slate-800">{room.type}</div>
                            <div className="mt-1 text-xs text-slate-600">
                              Total: {counts?.totalRooms ?? room.totalRooms} | Left: {counts?.availableRooms ?? 0} | Booked: {counts?.bookedRooms ?? room.totalRooms}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {Array.isArray(selectedListing.amenities) && selectedListing.amenities.length > 0 && (
                  <div>
                    <h4 className="text-sm font-bold text-slate-800 mb-2">Amenities</h4>
                    <div className="flex flex-wrap gap-2">
                      {displayAmenities.map((amenity) => (
                        <span
                          key={`${selectedListing.id}-amenity-${amenity}`}
                          className="text-xs font-semibold bg-violet-50 text-violet-700 px-2.5 py-1 rounded-md"
                        >
                          {amenity}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-sm font-bold text-slate-800 mb-2">Hostel Rules</h4>
                  {Array.isArray(selectedListing.rules) && selectedListing.rules.length > 0 ? (
                    <ul className="text-sm text-slate-600 space-y-1">
                      {selectedListing.rules.map((rule, index) => (
                        <li key={`${selectedListing.id}-rule-${index}`}>- {rule}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-500 italic">No rules provided by agent.</p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-1">
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 mb-1">Starting Price</p>
                  <p className="font-display text-3xl font-black text-slate-900">{displayPrice}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{displayPeriod}</p>

                  <div className="mt-4 text-xs text-slate-600">
                    Availability: Left {listingAvailability.availableRooms} | Booked {listingAvailability.bookedRooms} | Total {listingAvailability.totalRooms}
                  </div>

                  <div className="mt-3 flex items-center gap-1">
                    <Star size={14} className="fill-amber-400 text-amber-400" />
                    <span className="text-sm font-semibold text-slate-800">
                      {selectedListing.rating ?? 'N/A'} ({selectedListing.reviewCount} reviews)
                    </span>
                  </div>

                  <div className="space-y-2 mt-4 pt-4 border-t border-slate-200">
                    <div className="flex items-center gap-2 mb-1">
                      {agentAvatar ? (
                        <img
                          src={agentAvatar}
                          alt={`${agentName} avatar`}
                          className="w-8 h-8 rounded-full object-cover border border-slate-200"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full gradient-primary text-white text-xs font-bold flex items-center justify-center">
                          {agentName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <p className="text-xs font-semibold text-slate-700">{agentName}</p>
                    </div>
                    <a
                      href={`tel:${agentPhone}`}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 transition-colors"
                    >
                      <Phone size={14} /> {agentPhone}
                    </a>
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-semibold hover:bg-emerald-600 transition-colors"
                    >
                      <MessageCircle size={14} /> WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
