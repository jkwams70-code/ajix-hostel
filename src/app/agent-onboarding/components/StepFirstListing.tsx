'use client';

import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Home,
  MapPin,
  FileText,
  Camera,
  Navigation,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
  X,
} from 'lucide-react';
import {
  DISTANCE_OPTIONS,
  SCHOOL_OPTIONS,
  normalizeSchoolName,
  splitRulesText,
} from '@/lib/listingOptions';

const OTHER_SCHOOL_VALUE = '__other__';
const MIN_DESCRIPTION_LENGTH = 50;

type ListingData = {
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

type ListingFormData = {
  hostelName: string;
  school: string;
  schoolCustom: string;
  address: string;
  description: string;
  nearestLandmark: string;
  distanceToCampus: string;
  rulesText: string;
};

interface Props {
  data: ListingData;
  onUpdate: (vals: Partial<ListingData>) => void;
  onNext: () => void;
  onBack: () => void;
}

const mockPhotoUrls = [
  'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=300&q=70',
  'https://images.unsplash.com/photo-1540518614846-7eded433c457?w=300&q=70',
  'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=300&q=70',
  'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=300&q=70',
];

function isKnownSchool(value: string): boolean {
  return SCHOOL_OPTIONS.includes(value as (typeof SCHOOL_OPTIONS)[number]);
}

export default function StepFirstListing({ data, onUpdate, onNext, onBack }: Props) {
  const [photos, setPhotos] = useState<string[]>(data.photos || []);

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
      description: data.description || '',
      nearestLandmark: data.nearestLandmark || '',
      distanceToCampus: data.distanceToCampus || '',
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

  const addMockPhoto = () => {
    if (photos.length < 8) {
      const nextPhoto = mockPhotoUrls[photos.length % mockPhotoUrls.length];
      setPhotos((prev) => [...prev, nextPhoto]);
    }
  };

  const removePhoto = (idx: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const onSubmit = async (values: ListingFormData) => {
    const resolvedSchool =
      values.school === OTHER_SCHOOL_VALUE
        ? normalizeSchoolName(values.schoolCustom || '')
        : normalizeSchoolName(values.school || '');

    onUpdate({
      hostelName: values.hostelName,
      school: resolvedSchool,
      address: values.address,
      description: values.description,
      nearestLandmark: values.nearestLandmark,
      distanceToCampus: values.distanceToCampus,
      rules: splitRulesText(values.rulesText),
      photos,
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    onNext();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="gradient-hero px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
            <Home size={20} className="text-white" />
          </div>
          <div>
            <h2 className="font-display text-xl font-black text-white">Your First Hostel Listing</h2>
            <p className="text-white/75 text-sm">Step 3 of 5 - Add the hostel details</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="p-6">
        <div className="mb-6">
          <h3 className="font-display text-sm font-bold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-5 h-5 gradient-primary rounded-md flex items-center justify-center text-white text-xs">1</span>
            Basic Information
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label-text">Hostel Name</label>
              <p className="helper-text mb-2">Choose a clear, memorable name for your hostel</p>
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
                  <option key={`ls-${school}`} value={school}>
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
              {selectedSchool === OTHER_SCHOOL_VALUE && (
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
              )}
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
                    <option key={`dist-${distance}`} value={distance}>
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
          </div>
        </div>

        <hr className="border-slate-100 mb-6" />

        <div className="mb-6">
          <h3 className="font-display text-sm font-bold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-5 h-5 gradient-primary rounded-md flex items-center justify-center text-white text-xs">2</span>
            Location Details
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <p className="helper-text mb-2">Help students find you easily - e.g. "Behind Melcom Supermarket"</p>
              <input
                type="text"
                placeholder="e.g. Opposite Unity Fuel Station, Ayeduase"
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

        <hr className="border-slate-100 mb-6" />

        <div className="mb-6">
          <h3 className="font-display text-sm font-bold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-5 h-5 gradient-primary rounded-md flex items-center justify-center text-white text-xs">3</span>
            Hostel Description
          </h3>
          <label className="label-text">Description</label>
          <p className="helper-text mb-2">
            Describe the hostel - facilities, security, environment, what makes it stand out (min. 50 characters)
          </p>
          <div className="relative">
            <FileText size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
            <textarea
              rows={5}
              placeholder="e.g. Prestige Court is a modern 4-storey hostel located 5 minutes walk from KNUST main gate. We offer 24-hour security, reliable generator power, free WiFi, and a clean compound with parking space."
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

        <hr className="border-slate-100 mb-6" />

        <div className="mb-6">
          <label className="label-text">Hostel Rules (Optional)</label>
          <p className="helper-text mb-2">Write one rule per line, only what you want students to see</p>
          <textarea
            rows={4}
            placeholder={'No loud music after 10PM\nNo unauthorized subletting'}
            className="input-field resize-none"
            {...register('rulesText')}
          />
        </div>

        <hr className="border-slate-100 mb-6" />

        <div className="mb-6">
          <h3 className="font-display text-sm font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-2">
            <span className="w-5 h-5 gradient-primary rounded-md flex items-center justify-center text-white text-xs">4</span>
            Hostel Photos
          </h3>
          <p className="text-xs text-slate-500 mb-4 ml-7">
            Upload 3-8 photos. Listings with photos get 5x more student inquiries.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {photos.map((photo, idx) => (
              <div key={`photo-${idx}`} className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 group">
                <img src={photo} alt={`Hostel photo ${idx + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removePhoto(idx)}
                  className="absolute top-1.5 right-1.5 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
                >
                  <X size={12} />
                </button>
                {idx === 0 && (
                  <div className="absolute bottom-1.5 left-1.5 bg-violet-600 text-white text-xs font-bold px-1.5 py-0.5 rounded-md">
                    Cover
                  </div>
                )}
              </div>
            ))}

            {photos.length < 8 && (
              <button
                type="button"
                onClick={addMockPhoto}
                className="aspect-square rounded-xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center gap-2 text-slate-400 hover:border-violet-400 hover:text-violet-600 hover:bg-violet-50 transition-all duration-150"
              >
                <Camera size={20} />
                <span className="text-xs font-semibold">Add Photo</span>
              </button>
            )}
          </div>

          {photos.length < 3 && (
            <div className="mt-3 flex items-center gap-2 p-3 bg-amber-50 border border-amber-100 rounded-xl">
              <AlertCircle size={14} className="text-amber-600 flex-shrink-0" />
              <p className="text-xs text-amber-700 font-medium">
                Add at least 3 photos to maximize your listing visibility
              </p>
            </div>
          )}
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
            type="submit"
            disabled={isSubmitting}
            className="btn-primary flex items-center gap-2 min-w-[180px] justify-center"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Saving listing...
              </>
            ) : (
              <>
                Continue to Room Details <ChevronRight size={16} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
