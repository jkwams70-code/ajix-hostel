'use client';

import React from 'react';
import { useForm, Controller } from 'react-hook-form';
import {
  Building2,
  Phone,
  MessageCircle,
  FileText,
  MapPin,
  CreditCard,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
} from 'lucide-react';
import {
  CITY_OTHER_VALUE,
  GHANA_CITY_OPTIONS,
  SCHOOL_OPTIONS,
  normalizeSchoolList,
} from '@/lib/listingOptions';

const SCHOOL_OTHER_VALUE = '__other_school__';

type AgencyFormData = {
  agencyName: string;
  phone: string;
  whatsapp: string;
  bio: string;
  schools: string[];
  customSchool: string;
  city: string;
  customCity: string;
  idType: string;
  idNumber: string;
};

type AgencyPayload = {
  agencyName: string;
  phone: string;
  whatsapp: string;
  bio: string;
  schools: string[];
  city: string;
  idType: string;
  idNumber: string;
};

interface Props {
  data: AgencyPayload;
  onUpdate: (vals: Partial<AgencyPayload>) => void;
  onNext: () => void;
  onBack: () => void;
}

function isKnownSchool(value: string): boolean {
  return SCHOOL_OPTIONS.includes(value as (typeof SCHOOL_OPTIONS)[number]);
}

function isKnownCity(value: string): boolean {
  return GHANA_CITY_OPTIONS.includes(value as (typeof GHANA_CITY_OPTIONS)[number]);
}

export default function StepAgencyProfile({ data, onUpdate, onNext, onBack }: Props) {
  const normalizedSchools = normalizeSchoolList(data.schools || []);
  const knownSchools = normalizedSchools.filter(isKnownSchool);
  const customSchool = normalizedSchools.find((school) => !isKnownSchool(school)) || '';
  const hasCustomSchool = Boolean(customSchool);

  const defaultCity = (data.city || '').trim();
  const cityIsKnown = isKnownCity(defaultCity);

  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AgencyFormData>({
    defaultValues: {
      agencyName: data.agencyName || '',
      phone: data.phone || '',
      whatsapp: data.whatsapp || '',
      bio: data.bio || '',
      schools: hasCustomSchool ? [...knownSchools, SCHOOL_OTHER_VALUE] : knownSchools,
      customSchool,
      city: cityIsKnown ? defaultCity : defaultCity ? CITY_OTHER_VALUE : '',
      customCity: cityIsKnown ? '' : defaultCity,
      idType: data.idType || '',
      idNumber: data.idNumber || '',
    },
  });

  const selectedSchools = watch('schools') || [];
  const selectedCity = watch('city');

  const onSubmit = async (values: AgencyFormData) => {
    const schoolValues = values.schools.filter((school) => school !== SCHOOL_OTHER_VALUE);
    const customSchoolValue = values.customSchool.trim();
    if (values.schools.includes(SCHOOL_OTHER_VALUE) && customSchoolValue) {
      schoolValues.push(customSchoolValue);
    }

    const nextCity =
      values.city === CITY_OTHER_VALUE ? values.customCity.trim() : values.city.trim();

    onUpdate({
      agencyName: values.agencyName.trim(),
      phone: values.phone.trim(),
      whatsapp: values.whatsapp.trim(),
      bio: values.bio.trim(),
      schools: normalizeSchoolList(schoolValues),
      city: nextCity,
      idType: values.idType.trim(),
      idNumber: values.idNumber.trim(),
    });

    await new Promise((resolve) => setTimeout(resolve, 500));
    onNext();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="gradient-hero px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
            <Building2 size={20} className="text-white" />
          </div>
          <div>
            <h2 className="font-display text-xl font-black text-white">Agency Profile</h2>
            <p className="text-white/75 text-sm">Step 2 of 5 - Tell students about your agency</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="p-6">
        <div className="mb-6">
          <h3 className="font-display text-sm font-bold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-5 h-5 gradient-primary rounded-md flex items-center justify-center text-white text-xs">1</span>
            Agency Information
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label-text">Agency / Business Name</label>
              <p className="helper-text mb-2">The name students will see on your listings</p>
              <div className="relative">
                <Building2 size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="e.g. Asante Properties Ltd"
                  className={`input-field pl-10 ${errors.agencyName ? 'border-red-300' : ''}`}
                  {...register('agencyName', { required: 'Agency name is required' })}
                />
              </div>
              {errors.agencyName && (
                <p className="error-text">
                  <AlertCircle size={12} /> {errors.agencyName.message}
                </p>
              )}
            </div>

            <div>
              <label className="label-text">Phone Number</label>
              <p className="helper-text mb-2">Ghana format: 024 XXX XXXX</p>
              <div className="relative">
                <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  placeholder="+233245678901"
                  className={`input-field pl-10 ${errors.phone ? 'border-red-300' : ''}`}
                  {...register('phone', {
                    required: 'Phone number is required',
                    pattern: { value: /^(\+233|0)[0-9]{9}$/, message: 'Enter a valid Ghana phone number' },
                  })}
                />
              </div>
              {errors.phone && (
                <p className="error-text">
                  <AlertCircle size={12} /> {errors.phone.message}
                </p>
              )}
            </div>

            <div>
              <label className="label-text">WhatsApp Number</label>
              <p className="helper-text mb-2">Students will contact you via WhatsApp</p>
              <div className="relative">
                <MessageCircle size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  placeholder="+233245678901"
                  className={`input-field pl-10 ${errors.whatsapp ? 'border-red-300' : ''}`}
                  {...register('whatsapp', { required: 'WhatsApp number is required' })}
                />
              </div>
              {errors.whatsapp && (
                <p className="error-text">
                  <AlertCircle size={12} /> {errors.whatsapp.message}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="label-text">Agency Bio</label>
              <p className="helper-text mb-2">Describe your agency, years of experience, and why students should trust you (min. 50 characters)</p>
              <div className="relative">
                <FileText size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
                <textarea
                  rows={4}
                  placeholder="e.g. We help students find verified hostels with clear payment terms and responsive support."
                  className={`input-field pl-10 resize-none ${errors.bio ? 'border-red-300' : ''}`}
                  {...register('bio', {
                    required: 'Agency bio is required',
                    minLength: { value: 50, message: 'Bio must be at least 50 characters' },
                  })}
                />
              </div>
              {errors.bio && (
                <p className="error-text">
                  <AlertCircle size={12} /> {errors.bio.message}
                </p>
              )}
            </div>
          </div>
        </div>

        <hr className="border-slate-100 mb-6" />

        <div className="mb-6">
          <h3 className="font-display text-sm font-bold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-5 h-5 gradient-primary rounded-md flex items-center justify-center text-white text-xs">2</span>
            School Coverage &amp; Location
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label-text">Universities You Serve</label>
              <p className="helper-text mb-3">Select all schools where you list hostels</p>
              <Controller
                name="schools"
                control={control}
                rules={{ required: 'Select at least one university' }}
                render={({ field }) => (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {[...SCHOOL_OPTIONS, 'Other'].map((schoolLabel) => {
                        const optionValue = schoolLabel === 'Other' ? SCHOOL_OTHER_VALUE : schoolLabel;
                        const checked = (field.value || []).includes(optionValue);
                        return (
                          <button
                            key={`school-chip-${optionValue}`}
                            type="button"
                            onClick={() => {
                              const current = field.value || [];
                              field.onChange(
                                checked
                                  ? current.filter((school) => school !== optionValue)
                                  : [...current, optionValue]
                              );
                            }}
                            className={`px-3 py-2 rounded-xl text-xs font-bold border-2 transition-all duration-150 ${
                              checked
                                ? 'gradient-primary text-white border-transparent shadow-sm'
                                : 'border-slate-200 text-slate-600 hover:border-violet-300 hover:text-violet-700 bg-white'
                            }`}
                          >
                            {schoolLabel}
                          </button>
                        );
                      })}
                    </div>

                    {selectedSchools.includes(SCHOOL_OTHER_VALUE) && (
                      <input
                        type="text"
                        placeholder="Type your school"
                        className={`input-field ${errors.customSchool ? 'border-red-300' : ''}`}
                        {...register('customSchool', {
                          validate: (value) =>
                            !selectedSchools.includes(SCHOOL_OTHER_VALUE) || value.trim().length > 1 || 'Enter school name',
                        })}
                      />
                    )}
                  </div>
                )}
              />
              {(errors.schools || errors.customSchool) && (
                <p className="error-text mt-2">
                  <AlertCircle size={12} /> {errors.schools?.message || errors.customSchool?.message}
                </p>
              )}
            </div>

            <div>
              <label className="label-text">Primary City</label>
              <div className="relative">
                <MapPin size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <select
                  className={`input-field pl-10 ${errors.city ? 'border-red-300' : ''}`}
                  {...register('city', { required: 'Select your primary city' })}
                >
                  <option value="">Select city...</option>
                  {GHANA_CITY_OPTIONS.map((city) => (
                    <option key={`city-${city}`} value={city}>
                      {city}
                    </option>
                  ))}
                  <option value={CITY_OTHER_VALUE}>Other</option>
                </select>
              </div>
              {selectedCity === CITY_OTHER_VALUE && (
                <input
                  type="text"
                  placeholder="Type your city"
                  className={`input-field mt-2 ${errors.customCity ? 'border-red-300' : ''}`}
                  {...register('customCity', {
                    validate: (value) =>
                      selectedCity !== CITY_OTHER_VALUE || value.trim().length > 1 || 'Enter city name',
                  })}
                />
              )}
              {(errors.city || errors.customCity) && (
                <p className="error-text">
                  <AlertCircle size={12} /> {errors.city?.message || errors.customCity?.message}
                </p>
              )}
            </div>
          </div>
        </div>

        <hr className="border-slate-100 mb-6" />

        <div className="mb-6">
          <h3 className="font-display text-sm font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-2">
            <span className="w-5 h-5 gradient-primary rounded-md flex items-center justify-center text-white text-xs">3</span>
            Identity Verification
          </h3>
          <p className="text-xs text-slate-500 mb-4 ml-7">Required to display &quot;Verified Agent&quot; badge on your listings</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label-text">ID Type</label>
              <div className="relative">
                <CreditCard size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <select
                  className={`input-field pl-10 ${errors.idType ? 'border-red-300' : ''}`}
                  {...register('idType', { required: 'Select ID type' })}
                >
                  <option value="">Select ID type...</option>
                  <option value="ghana-card">Ghana Card (NIA)</option>
                  <option value="passport">Passport</option>
                  <option value="voters-id">Voter&apos;s ID</option>
                  <option value="drivers-license">Driver&apos;s License</option>
                </select>
              </div>
              {errors.idType && (
                <p className="error-text">
                  <AlertCircle size={12} /> {errors.idType.message}
                </p>
              )}
            </div>

            <div>
              <label className="label-text">ID Number</label>
              <input
                type="text"
                placeholder="e.g. GHA-XXXXXXXX-X"
                className={`input-field ${errors.idNumber ? 'border-red-300' : ''}`}
                {...register('idNumber', { required: 'ID number is required' })}
              />
              {errors.idNumber && (
                <p className="error-text">
                  <AlertCircle size={12} /> {errors.idNumber.message}
                </p>
              )}
            </div>
          </div>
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
                Saving profile...
              </>
            ) : (
              <>
                Continue to First Listing <ChevronRight size={16} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
