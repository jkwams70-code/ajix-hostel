'use client';

import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import {
  AlertCircle,
  BedDouble,
  Camera,
  ChevronRight,
  ChevronLeft,
  FileText,
  MapPin,
  Navigation,
  Plus,
  Trash2,
  X,
  Wifi,
  Zap,
  Wind,
  Shield,
  Tv,
  Droplets,
  Home,
} from 'lucide-react';
import {
  AMENITY_PRESET_OPTIONS,
  DEFAULT_PRICE_PERIOD,
  DISTANCE_OPTIONS,
  PRICE_PERIOD_OPTIONS,
  ROOM_TYPE_OPTIONS,
  SCHOOL_OPTIONS,
  normalizePricePeriod,
  normalizeSchoolName,
  splitRulesText,
} from '@/lib/listingOptions';
import type { OnboardingData } from './AgentOnboardingWizard';

const OTHER_SCHOOL_VALUE = '__other__';
const MIN_DESCRIPTION_LENGTH = 50;
const MIN_LISTING_PHOTOS = 3;
const MAX_LISTING_PHOTOS = 8;
const MAX_ROOM_PHOTOS = 6;

const amenityIconByName: Record<string, React.ElementType> = {
  WiFi: Wifi,
  Generator: Zap,
  'A/C': Wind,
  Security: Shield,
  TV: Tv,
  'Running Water': Droplets,
};

type ListingFormData = {
  hostelName: string;
  school: string;
  schoolCustom: string;
  address: string;
  nearestLandmark: string;
  distanceToCampus: string;
  description: string;
  rulesText: string;
};

type RoomType = {
  id: string;
  type: string;
  price: string;
  period: string;
  capacity: number;
  totalRooms: number;
  amenities: string[];
  photos: string[];
};

interface Props {
  data: OnboardingData['listing'];
  rooms: OnboardingData['rooms'];
  onUpdateListing: (vals: Partial<OnboardingData['listing']>) => void;
  onUpdateRooms: (vals: OnboardingData['rooms']) => void;
  onNext: () => void;
  onBack?: () => void;
}

function isKnownSchool(value: string): boolean {
  return SCHOOL_OPTIONS.includes(value as (typeof SCHOOL_OPTIONS)[number]);
}

function createRoom(index: number): RoomType {
  return {
    id: `room-${String(index + 1).padStart(3, '0')}`,
    type: '',
    price: '',
    period: DEFAULT_PRICE_PERIOD,
    capacity: 1,
    totalRooms: 0,
    amenities: [],
    photos: [],
  };
}

function isValidImage(file: File): boolean {
  return file.type.startsWith('image/') && file.size <= 6 * 1024 * 1024;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsDataURL(file);
  });
}

function PhotoGrid({
  photos,
  onAdd,
  onRemove,
  onSetCover,
  maxPhotos,
  emptyLabel,
}: {
  photos: string[];
  onAdd: (files: FileList | null) => void;
  onRemove: (index: number) => void;
  onSetCover: (index: number) => void;
  maxPhotos: number;
  emptyLabel: string;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {photos.map((photo, index) => (
        <div
          key={`photo-${index}`}
          role="button"
          tabIndex={0}
          onClick={() => onSetCover(index)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSetCover(index);
            }
          }}
          className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 group cursor-pointer focus:outline-none focus:ring-2 focus:ring-violet-500"
        >
          <img src={photo} alt={`Listing photo ${index + 1}`} className="w-full h-full object-cover" />
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onRemove(index);
            }}
            className="absolute top-1.5 right-1.5 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
          >
            <X size={12} />
          </button>
          <div className={`absolute bottom-1.5 left-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white ${index === 0 ? 'bg-violet-600' : 'bg-slate-700/80'}`}>
            {index === 0 ? 'Cover' : 'Tap to set cover'}
          </div>
        </div>
      ))}

      {photos.length < maxPhotos ? (
        <label className="aspect-square rounded-xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center gap-2 text-slate-400 hover:border-violet-400 hover:text-violet-600 hover:bg-violet-50 transition-all duration-150 cursor-pointer">
          <Camera size={20} />
          <span className="text-xs font-semibold">{emptyLabel}</span>
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(event) => onAdd(event.target.files)}
          />
        </label>
      ) : null}
    </div>
  );
}

function RoomEditorCard({
  room,
  index,
  availableRoomTypes,
  onUpdate,
  onRemove,
}: {
  room: RoomType;
  index: number;
  availableRoomTypes: string[];
  onUpdate: (room: RoomType) => void;
  onRemove: () => void;
}) {
  const [customAmenity, setCustomAmenity] = useState('');
  const amenityOptions = useMemo(() => {
    const selectedCustomAmenities = room.amenities.filter(
      (amenity) => !AMENITY_PRESET_OPTIONS.includes(amenity as (typeof AMENITY_PRESET_OPTIONS)[number])
    );
    return [...AMENITY_PRESET_OPTIONS, ...selectedCustomAmenities];
  }, [room.amenities]);

  const toggleAmenity = (label: string) => {
    const hasAmenity = room.amenities.includes(label);
    onUpdate({
      ...room,
      amenities: hasAmenity
        ? room.amenities.filter((item) => item !== label)
        : [...room.amenities, label],
    });
  };

  const addCustomAmenity = () => {
    const trimmed = customAmenity.trim();
    if (!trimmed) {
      return;
    }
    if (room.amenities.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setCustomAmenity('');
      return;
    }
    onUpdate({
      ...room,
      amenities: [...room.amenities, trimmed],
    });
    setCustomAmenity('');
  };

  const handleRoomPhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter(isValidImage);
    if (files.length === 0) {
      return;
    }
    const uploadedPhotos = await Promise.all(files.map((file) => readFileAsDataUrl(file)));
    onUpdate({
      ...room,
      photos: [...room.photos, ...uploadedPhotos.filter(Boolean)].slice(0, MAX_ROOM_PHOTOS),
    });
    event.target.value = '';
  };

  const removeRoomPhoto = (photoIndex: number) => {
    onUpdate({
      ...room,
      photos: room.photos.filter((_, idx) => idx !== photoIndex),
    });
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 gradient-primary rounded-lg flex items-center justify-center text-white text-sm font-bold">
            {index + 1}
          </div>
          <span className="font-display text-sm font-bold text-slate-800">Room Detail {index + 1}</span>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 transition-colors"
          title="Remove room detail"
        >
          <Trash2 size={15} />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div>
          <label className="label-text text-xs">Room Type</label>
          <select
            value={room.type}
            onChange={(event) => onUpdate({ ...room, type: event.target.value })}
            className="input-field text-sm"
          >
            <option value="">Select type...</option>
            {availableRoomTypes.map((roomType) => (
              <option key={`room-type-${room.id}-${roomType}`} value={roomType}>
                {roomType}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label-text text-xs">Pricing Period</label>
          <select
            value={room.period}
            onChange={(event) => onUpdate({ ...room, period: normalizePricePeriod(event.target.value) })}
            className="input-field text-sm"
          >
            {PRICE_PERIOD_OPTIONS.map((period) => (
              <option key={`${room.id}-period-${period}`} value={period}>
                {period}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label-text text-xs">Price (GHS)</label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">GHS</span>
            <input
              type="number"
              placeholder="e.g. 650"
              value={room.price}
              onChange={(event) => onUpdate({ ...room, price: event.target.value })}
              className="input-field pl-12 text-sm tabular-nums"
              min="0"
            />
          </div>
        </div>

        <div>
          <label className="label-text text-xs">Number of Rooms</label>
          <input
            type="number"
            placeholder="e.g. 12"
            value={room.totalRooms || ''}
            onChange={(event) => onUpdate({ ...room, totalRooms: parseInt(event.target.value, 10) || 0 })}
            className="input-field text-sm tabular-nums"
            min="0"
          />
        </div>
      </div>

      <div>
        <label className="label-text text-xs mb-2 block">Room Amenities</label>
        <div className="flex flex-wrap gap-2">
          {amenityOptions.map((amenity) => {
            const checked = room.amenities.includes(amenity);
            const AmenityIcon = amenityIconByName[amenity];
            return (
              <button
                key={`${room.id}-${amenity}`}
                type="button"
                onClick={() => toggleAmenity(amenity)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${
                  checked
                    ? 'gradient-primary text-white border-transparent'
                    : 'border-slate-200 text-slate-600 hover:border-violet-300 bg-white'
                }`}
              >
                {AmenityIcon ? <AmenityIcon size={12} /> : null}
                {amenity}
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex gap-2">
          <input
            type="text"
            value={customAmenity}
            onChange={(event) => setCustomAmenity(event.target.value)}
            placeholder="Other amenity"
            className="input-field text-sm"
          />
          <button
            type="button"
            onClick={addCustomAmenity}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Add
          </button>
        </div>

        <div className="mt-3">
          <label className="label-text text-xs mb-2 block">Room Type Photos</label>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {room.photos.map((photo, photoIndex) => (
              <div
                key={`room-photo-${room.id}-${photoIndex}`}
                className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
              >
                <img src={photo} alt={`${room.type || 'Room'} photo ${photoIndex + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeRoomPhoto(photoIndex)}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/90 text-slate-600 hover:text-red-600 flex items-center justify-center border border-slate-200"
                  aria-label="Remove room photo"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            {room.photos.length < MAX_ROOM_PHOTOS ? (
              <label className="aspect-square rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer">
                <Plus size={16} className="text-slate-500" />
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleRoomPhotoUpload}
                />
              </label>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StepHostelListing({
  data,
  rooms,
  onUpdateListing,
  onUpdateRooms,
  onNext,
  onBack,
}: Props) {
  const [listingPhotos, setListingPhotos] = useState<string[]>(Array.isArray(data.photos) ? data.photos : []);
  const [roomDrafts, setRoomDrafts] = useState<RoomType[]>(
    rooms.length > 0
      ? rooms.map((room) => ({
          ...room,
          period: normalizePricePeriod(room.period || DEFAULT_PRICE_PERIOD),
          photos: Array.isArray(room.photos) ? room.photos : [],
          amenities: Array.isArray(room.amenities) ? room.amenities : [],
        }))
      : [
          createRoom(0),
        ]
  );
  const [listingError, setListingError] = useState('');

  const normalizedSchool = normalizeSchoolName(data.school || '');
  const defaultSchoolValue =
    normalizedSchool && isKnownSchool(normalizedSchool) ? normalizedSchool : normalizedSchool ? OTHER_SCHOOL_VALUE : '';
  const defaultCustomSchool =
    normalizedSchool && !isKnownSchool(normalizedSchool) ? normalizedSchool : '';

  const defaultValues = useMemo<ListingFormData>(
    () => ({
      hostelName: data.hostelName || '',
      school: defaultSchoolValue,
      schoolCustom: defaultCustomSchool,
      address: data.address || '',
      nearestLandmark: data.nearestLandmark || '',
      distanceToCampus: data.distanceToCampus || '',
      description: data.description || '',
      rulesText: Array.isArray(data.rules) ? data.rules.join('\n') : '',
    }),
    [
      data.address,
      data.description,
      data.distanceToCampus,
      data.hostelName,
      data.nearestLandmark,
      data.rules,
      defaultCustomSchool,
      defaultSchoolValue,
    ]
  );

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ListingFormData>({ defaultValues });

  const descriptionValue = watch('description') || '';
  const selectedSchool = watch('school');

  const handleListingPhotoUpload = async (files: FileList | null) => {
    const nextFiles = Array.from(files ?? []).filter(isValidImage);
    if (nextFiles.length === 0) {
      return;
    }
    const uploaded = await Promise.all(nextFiles.map((file) => readFileAsDataUrl(file)));
    setListingPhotos((prev) => [...prev, ...uploaded.filter(Boolean)].slice(0, MAX_LISTING_PHOTOS));
  };

  const removeListingPhoto = (index: number) => {
    setListingPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const setCoverPhoto = (index: number) => {
    const selected = listingPhotos[index];
    if (!selected) {
      return;
    }
    setListingPhotos([selected, ...listingPhotos.filter((_, idx) => idx !== index)]);
  };

  const addRoomDraft = () => {
    const usedTypes = new Set(roomDrafts.map((room) => room.type).filter(Boolean));
    if (usedTypes.size >= ROOM_TYPE_OPTIONS.length) {
      toast.warning('All room detail types have been used');
      return;
    }
    setRoomDrafts((prev) => [...prev, createRoom(prev.length)]);
  };

  const updateRoomDraft = (index: number, updated: RoomType) => {
    setRoomDrafts((prev) => prev.map((room, idx) => (idx === index ? updated : room)));
  };

  const removeRoomDraft = (index: number) => {
    if (roomDrafts.length === 1) {
      toast.error('You need at least one room type');
      return;
    }
    setRoomDrafts((prev) => prev.filter((_, idx) => idx !== index));
  };

  const onSubmit = async (values: ListingFormData) => {
    const resolvedSchool =
      values.school === OTHER_SCHOOL_VALUE
        ? normalizeSchoolName(values.schoolCustom || '')
        : normalizeSchoolName(values.school || '');

    const nextRooms = roomDrafts.map((room) => ({
      ...room,
      period: normalizePricePeriod(room.period || DEFAULT_PRICE_PERIOD),
      amenities: Array.isArray(room.amenities) ? room.amenities : [],
      photos: Array.isArray(room.photos) ? room.photos : [],
    }));

    const invalidRoom = nextRooms.some((room) => !room.type || !room.price || room.totalRooms === 0);
    if (invalidRoom) {
      setListingError('Please complete all room detail fields before continuing');
      return;
    }

    if (listingPhotos.length < MIN_LISTING_PHOTOS) {
      setListingError(`Please upload at least ${MIN_LISTING_PHOTOS} hostel photos`);
      return;
    }

    setListingError('');
    onUpdateListing({
      hostelName: values.hostelName,
      school: resolvedSchool,
      address: values.address,
      nearestLandmark: values.nearestLandmark,
      distanceToCampus: values.distanceToCampus,
      description: values.description,
      rules: splitRulesText(values.rulesText),
      photos: listingPhotos,
    });
    onUpdateRooms(nextRooms);
    await new Promise((resolve) => setTimeout(resolve, 450));
    onNext();
  };

  const totalRooms = roomDrafts.reduce((sum, room) => sum + (room.totalRooms || 0), 0);
  const prices = roomDrafts
    .map((room) => Number.parseInt(room.price, 10))
    .filter((price) => Number.isFinite(price) && price > 0);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="gradient-hero px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
            <Home size={20} className="text-white" />
          </div>
          <div>
            <h2 className="font-display text-xl font-black text-white">Hostel Listing</h2>
            <p className="text-white/75 text-sm">Add the hostel details, photos, and room pricing.</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-100 bg-slate-50 px-5 py-4">
              <h3 className="text-sm font-black uppercase tracking-[0.18em] text-slate-700">Hostel Details</h3>
              <p className="mt-1 text-xs text-slate-500">The main details students see first.</p>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="label-text">Hostel Name</label>
                <div className="relative">
                  <Home size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="e.g. Prestige Court Hostel"
                    className={`input-field pl-10 ${errors.hostelName ? 'border-red-300' : ''}`}
                    {...register('hostelName', {
                      required: 'Hostel name is required',
                      minLength: { value: 5, message: 'Name must be at least 5 characters' },
                    })}
                  />
                </div>
                {errors.hostelName && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {errors.hostelName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="label-text">Nearest University</label>
                <p className="helper-text mb-2">Which school is this hostel closest to?</p>
                <select
                  className={`input-field ${errors.school ? 'border-red-300' : ''}`}
                  {...register('school', { required: 'Select the nearest university' })}
                >
                  <option value="">Select university...</option>
                  {SCHOOL_OPTIONS.map((school) => (
                    <option key={`school-${school}`} value={school}>
                      {school}
                    </option>
                  ))}
                  <option value={OTHER_SCHOOL_VALUE}>Other</option>
                </select>
                {errors.school && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {errors.school.message}
                  </p>
                )}
                {selectedSchool === OTHER_SCHOOL_VALUE ? (
                  <div className="mt-2">
                    <input
                      type="text"
                      placeholder="Type your school"
                      className={`input-field ${errors.schoolCustom ? 'border-red-300' : ''}`}
                      {...register('schoolCustom', {
                        validate: (value) =>
                          selectedSchool !== OTHER_SCHOOL_VALUE || value.trim().length > 1 || 'Enter your school name',
                      })}
                    />
                    {errors.schoolCustom && (
                      <p className="error-text">
                        <AlertCircle size={12} /> {errors.schoolCustom.message}
                      </p>
                    )}
                  </div>
                ) : null}
              </div>

              <div>
                <label className="label-text">Distance to Campus</label>
                <div className="relative">
                  <Navigation size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <select
                    className={`input-field pl-10 ${errors.distanceToCampus ? 'border-red-300' : ''}`}
                    {...register('distanceToCampus', { required: 'Select distance to campus' })}
                  >
                    <option value="">Select distance...</option>
                    {DISTANCE_OPTIONS.map((distance) => (
                      <option key={`distance-${distance}`} value={distance}>
                        {distance}
                      </option>
                    ))}
                  </select>
                </div>
                {errors.distanceToCampus && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {errors.distanceToCampus.message}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="label-text">Full Address</label>
                <p className="helper-text mb-2">Street name, area/community, and city</p>
                <div className="relative">
                  <MapPin size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="e.g. House No. 12, Ayeduase Road, Kumasi"
                    className={`input-field pl-10 ${errors.address ? 'border-red-300' : ''}`}
                    {...register('address', { required: 'Address is required' })}
                  />
                </div>
                {errors.address && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {errors.address.message}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="label-text">Nearest Landmark</label>
                <p className="helper-text mb-2">Help students find you easily.</p>
                <input
                  type="text"
                  placeholder="e.g. Opposite Unity Fuel Station"
                  className={`input-field ${errors.nearestLandmark ? 'border-red-300' : ''}`}
                  {...register('nearestLandmark', { required: 'Nearest landmark is required' })}
                />
                {errors.nearestLandmark && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {errors.nearestLandmark.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-100 bg-slate-50 px-5 py-4">
              <h3 className="text-sm font-black uppercase tracking-[0.18em] text-slate-700">Description & Photos</h3>
              <p className="mt-1 text-xs text-slate-500">Tell students what makes the hostel special.</p>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="label-text">Description</label>
                <p className="helper-text mb-2">
                  Describe the hostel - facilities, security, environment, what makes it stand out
                </p>
                <div className="relative">
                  <FileText size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
                  <textarea
                    rows={7}
                    placeholder="e.g. Prestige Court is a modern 4-storey hostel located 5 minutes walk from KNUST main gate..."
                    className={`input-field pl-10 resize-none ${errors.description ? 'border-red-300' : ''}`}
                    {...register('description', {
                      required: 'Description is required',
                      minLength: {
                        value: MIN_DESCRIPTION_LENGTH,
                        message: 'Description must be at least 50 characters',
                      },
                    })}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span
                    className={`text-xs font-semibold ${
                      descriptionValue.length >= MIN_DESCRIPTION_LENGTH ? 'text-emerald-600' : 'text-slate-500'
                    }`}
                  >
                    {descriptionValue.length}/{MIN_DESCRIPTION_LENGTH} characters
                  </span>
                  <span className="text-xs text-slate-400">Minimum required: {MIN_DESCRIPTION_LENGTH}</span>
                </div>
                {errors.description && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {errors.description.message}
                  </p>
                )}
              </div>

              <div>
                <label className="label-text">Hostel Rules (Optional)</label>
                <p className="helper-text mb-2">Write one rule per line, only what you want students to see</p>
                <textarea
                  rows={4}
                  placeholder={'No loud music after 10PM\nNo unauthorized subletting'}
                  className="input-field resize-none"
                  {...register('rulesText')}
                />
              </div>

              <div>
                <div className="flex items-end justify-between gap-3 mb-3">
                  <div>
                    <label className="label-text">Hostel Photos</label>
                    <p className="text-xs text-slate-500">
                      Upload {MIN_LISTING_PHOTOS}-{MAX_LISTING_PHOTOS} photos. The first image becomes the cover.
                    </p>
                  </div>
                  <div className="text-xs font-semibold text-violet-700">
                    {listingPhotos.length}/{MAX_LISTING_PHOTOS}
                  </div>
                </div>
                <PhotoGrid
                  photos={listingPhotos}
                  onAdd={handleListingPhotoUpload}
                  onRemove={removeListingPhoto}
                  onSetCover={setCoverPhoto}
                  maxPhotos={MAX_LISTING_PHOTOS}
                  emptyLabel="Add Photo"
                />
                {listingPhotos.length < MIN_LISTING_PHOTOS ? (
                  <div className="mt-3 flex items-center gap-2 p-3 bg-amber-50 border border-amber-100 rounded-xl">
                    <AlertCircle size={14} className="text-amber-600 flex-shrink-0" />
                    <p className="text-xs text-amber-700 font-medium">
                      Add at least {MIN_LISTING_PHOTOS} photos to maximize your listing visibility
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50 px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black uppercase tracking-[0.18em] text-slate-700">Room Types & Pricing</h3>
              <p className="mt-1 text-xs text-slate-500">Add at least one room detail with price and quantity.</p>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-500">Total rooms</div>
              <div className="text-lg font-black text-violet-700 tabular-nums">{totalRooms}</div>
            </div>
          </div>
          <div className="p-5">
            {totalRooms > 0 ? (
              <div className="flex flex-wrap gap-4 p-4 bg-violet-50 border border-violet-100 rounded-xl mb-5 animate-fade-in">
                <div className="text-center">
                  <div className="font-display text-xl font-black text-violet-700 tabular-nums">{totalRooms}</div>
                  <div className="text-xs text-violet-600 font-semibold">Total Rooms</div>
                </div>
                <div className="w-px bg-violet-200 self-stretch" />
                <div className="text-center">
                  <div className="font-display text-xl font-black text-violet-700">{roomDrafts.length}</div>
                  <div className="text-xs text-violet-600 font-semibold">Room Details</div>
                </div>
                {minPrice > 0 ? (
                  <>
                    <div className="w-px bg-violet-200 self-stretch" />
                    <div className="text-center">
                      <div className="font-display text-xl font-black text-violet-700 tabular-nums">
                        GHS {minPrice === maxPrice ? minPrice : `${minPrice}-${maxPrice}`}
                      </div>
                      <div className="text-xs text-violet-600 font-semibold">Price Range</div>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-4 mb-4">
              {roomDrafts.map((room, index) => {
                const availableRoomTypes: string[] = ROOM_TYPE_OPTIONS.filter(
                  (roomType) =>
                    room.type === roomType ||
                    !roomDrafts.some((otherRoom) => otherRoom.id !== room.id && otherRoom.type === roomType)
                );
                if (room.type && !availableRoomTypes.includes(room.type)) {
                  availableRoomTypes.unshift(room.type);
                }

                return (
                  <RoomEditorCard
                    key={room.id}
                    room={room}
                    index={index}
                    availableRoomTypes={availableRoomTypes}
                    onUpdate={(updated) => updateRoomDraft(index, updated)}
                    onRemove={() => removeRoomDraft(index)}
                  />
                );
              })}
            </div>

            {new Set(roomDrafts.map((room) => room.type).filter(Boolean)).size < ROOM_TYPE_OPTIONS.length ? (
              <button
                type="button"
                onClick={addRoomDraft}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl border-2 border-dashed border-violet-200 text-violet-700 text-sm font-bold hover:border-violet-400 hover:bg-violet-50 transition-all duration-150 mb-4"
              >
                <Plus size={16} /> Add Another Room Detail
              </button>
            ) : null}

            {listingError ? (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl mb-4">
                <AlertCircle size={15} className="text-red-500 flex-shrink-0" />
                <p className="text-xs font-semibold text-red-600">{listingError}</p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex justify-between pt-2">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
            >
              <ChevronLeft size={16} /> Back
            </button>
          ) : (
            <div />
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary flex items-center gap-2 min-w-[220px] justify-center"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Saving listing...
              </>
            ) : (
              <>
                Continue to Review <ChevronRight size={16} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
