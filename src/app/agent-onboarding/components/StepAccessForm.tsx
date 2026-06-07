'use client';

import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import {
  AlertCircle,
  Building2,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  User,
} from 'lucide-react';
import { normalizeSchoolList } from '@/lib/listingOptions';
import {
  getAgentAuthStatus,
  loginAgentAccount,
  registerAgentAccount,
} from '../lib/agentAuthClient';
import {
  normalizeEmail,
  readAgentSession,
  readStoredAccounts,
  saveAgentSession,
  saveStoredAccounts,
  updateAgentProfileForEmail,
  type StoredAgentAccount,
} from '../lib/agentStorage';
import { uploadImageIfNeeded } from '../lib/imageUploadClient';
import type { OnboardingData } from './AgentOnboardingWizard';

type SignupFormData = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  avatar: string;
  agreeTerms: boolean;
  agencyName: string;
  whatsapp: string;
  phone: string;
  bio: string;
  idImage: string;
};

type AgencyFormData = {
  agencyName: string;
  whatsapp: string;
  phone: string;
  bio: string;
  idImage: string;
};

type AuthMode = 'signup' | 'login';

interface Props {
  account: OnboardingData['account'];
  agency: OnboardingData['agency'];
  mode: 'signup' | 'profile';
  onUpdateAccount: (vals: Partial<OnboardingData['account']>) => void;
  onUpdateAgency: (vals: Partial<OnboardingData['agency']>) => void;
  onNext: () => void;
}

function buildAgencyPayload(
  values: AgencyFormData,
  baseAgency?: OnboardingData['agency']
): OnboardingData['agency'] {
  return {
    agencyName: values.agencyName.trim(),
    whatsapp: values.whatsapp.trim(),
    phone: values.phone.trim(),
    bio: values.bio.trim(),
    schools: normalizeSchoolList(baseAgency?.schools || []),
    city: baseAgency?.city?.trim() || '',
    idType: baseAgency?.idType?.trim() || '',
    idNumber: baseAgency?.idNumber?.trim() || '',
    idImage: values.idImage?.trim() || baseAgency?.idImage?.trim() || '',
  };
}

async function saveUpdatedProfile(
  account: Pick<StoredAgentAccount, 'email' | 'fullName' | 'avatar'>,
  agency: OnboardingData['agency']
) {
  const updatedProfile = updateAgentProfileForEmail({
    email: account.email,
    fullName: account.fullName,
    avatar: account.avatar || '',
    agency,
  });

  try {
    await fetch('/api/agents/profile-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedProfile),
    });
  } catch {
    // Local profile still updates even if admin sync fails briefly.
  }

  return updatedProfile;
}

function CardSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
      <div className="border-b border-slate-100 bg-slate-50 px-5 py-4">
        <h3 className="text-sm font-black uppercase tracking-[0.18em] text-slate-700">{title}</h3>
        {description ? <p className="mt-1 text-xs text-slate-500">{description}</p> : null}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

export default function StepAccessForm({
  account,
  agency,
  mode,
  onUpdateAccount,
  onUpdateAgency,
  onNext,
}: Props) {
  const isSignupMode = mode === 'signup';
  const [authMode, setAuthMode] = useState<AuthMode>('signup');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState(account.avatar || '');
  const [idPreview, setIdPreview] = useState(agency.idImage || '');

  const {
    register: signupRegister,
    handleSubmit: handleSignupSubmit,
    watch: watchSignup,
    setValue: setSignupValue,
    setError: setSignupError,
    clearErrors: clearSignupErrors,
    formState: { errors: signupErrors, isSubmitting: isSignupSubmitting },
  } = useForm<SignupFormData>({
    defaultValues: {
      fullName: account.fullName || '',
      email: account.email || '',
      password: '',
      confirmPassword: '',
      avatar: account.avatar || '',
      agreeTerms: Boolean(account.agreeTerms),
      agencyName: agency.agencyName || '',
      whatsapp: agency.whatsapp || '',
      phone: agency.phone || '',
      bio: agency.bio || '',
      idImage: agency.idImage || '',
    },
  });

  const {
    register: agencyRegister,
    handleSubmit: handleAgencySubmit,
    setValue: setAgencyValue,
    setError: setAgencyError,
    clearErrors: clearAgencyErrors,
    formState: { errors: agencyErrors, isSubmitting: isAgencySubmitting },
  } = useForm<AgencyFormData>({
    defaultValues: {
      agencyName: agency.agencyName || '',
      whatsapp: agency.whatsapp || '',
      phone: agency.phone || '',
      bio: agency.bio || '',
      idImage: agency.idImage || '',
    },
  });

  const {
    register: loginRegister,
    handleSubmit: handleLoginSubmit,
    setError: setLoginError,
    clearErrors: clearLoginErrors,
    formState: { errors: loginErrors, isSubmitting: isLoginSubmitting },
  } = useForm<{ email: string; password: string }>({
    defaultValues: {
      email: account.email || '',
      password: '',
    },
  });

  const signupPassword = watchSignup('password');

  useEffect(() => {
    let isActive = true;

    const hydrateAuthMode = async () => {
      const hasStoredAccounts = readStoredAccounts().length > 0;
      const status = await getAgentAuthStatus();
      if (!isActive) {
        return;
      }
      if ((hasStoredAccounts || status.hasAccounts) && !account.fullName) {
        setAuthMode('login');
      }
    };

    if (isSignupMode) {
      void hydrateAuthMode();
    }

    return () => {
      isActive = false;
    };
  }, [account.fullName, isSignupMode]);

  useEffect(() => {
    setAvatarPreview(account.avatar || '');
  }, [account.avatar]);

  useEffect(() => {
    setIdPreview(agency.idImage || '');
  }, [agency.idImage]);

  const handleAvatarUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) {
      return;
    }

    if (!selectedFile.type.startsWith('image/')) {
      setSignupValue('avatar', '', { shouldValidate: true, shouldDirty: true });
      setAvatarPreview('');
      return;
    }

    if (selectedFile.size > 4 * 1024 * 1024) {
      setSignupValue('avatar', '', { shouldValidate: true, shouldDirty: true });
      setAvatarPreview('');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setSignupValue('avatar', result, { shouldValidate: true, shouldDirty: true });
      setAvatarPreview(result);
    };
    reader.readAsDataURL(selectedFile);
  };

  const handleIdUpload = (
    event: React.ChangeEvent<HTMLInputElement>,
    setValue: (name: 'idImage', value: string, options?: { shouldValidate?: boolean; shouldDirty?: boolean }) => void
  ) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) {
      return;
    }

    if (!selectedFile.type.startsWith('image/')) {
      setValue('idImage', '', { shouldValidate: true, shouldDirty: true });
      setIdPreview('');
      return;
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      setValue('idImage', '', { shouldValidate: true, shouldDirty: true });
      setIdPreview('');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setValue('idImage', result, { shouldValidate: true, shouldDirty: true });
      setIdPreview(result);
    };
    reader.readAsDataURL(selectedFile);
  };

  const finishProfileUpdate = (
    nextAccount: Pick<StoredAgentAccount, 'email' | 'fullName' | 'avatar'>,
    nextAgency: OnboardingData['agency']
  ) => {
    onUpdateAccount({
      fullName: nextAccount.fullName,
      email: nextAccount.email,
      avatar: nextAccount.avatar || '',
      password: '',
      confirmPassword: '',
      agreeTerms: true,
    });
    onUpdateAgency(nextAgency);
  };

  const onSignup = async (values: SignupFormData) => {
    clearSignupErrors();
    const normalizedEmail = normalizeEmail(values.email);

    let uploadedAvatar = values.avatar?.trim() || '';
    let uploadedIdImage = values.idImage?.trim() || '';

    try {
      uploadedAvatar = await uploadImageIfNeeded(uploadedAvatar, 'agent-avatar');
      uploadedIdImage = await uploadImageIfNeeded(uploadedIdImage, 'agent-id-card');
    } catch {
      setSignupError('idImage', {
        type: 'validate',
        message: 'Unable to upload verification image. Please try again.',
      });
      return;
    }

    const registration = await registerAgentAccount({
      fullName: values.fullName.trim(),
      email: normalizedEmail,
      password: values.password,
      avatar: uploadedAvatar,
    });

    if (!registration.ok) {
      if (registration.status === 409) {
        setSignupError('email', {
          type: 'validate',
          message: 'An account with this email already exists. Please sign in.',
        });
      } else {
        setSignupError('email', {
          type: 'validate',
          message: registration.error || 'Unable to create account right now. Please try again.',
        });
      }
      return;
    }

    const accountRecord: StoredAgentAccount = {
      fullName: registration.data.account.fullName,
      email: normalizedEmail,
      password: values.password,
      avatar: registration.data.account.avatar?.trim() || uploadedAvatar,
      createdAt: new Date().toISOString(),
    };

    const nextAgency = buildAgencyPayload(
      {
        agencyName: values.agencyName,
        whatsapp: values.whatsapp,
        phone: values.phone,
        bio: values.bio,
        idImage: uploadedIdImage,
      },
      undefined
    );

    const existingAccounts = readStoredAccounts();
    const nextAccounts = [
      ...existingAccounts.filter((stored) => normalizeEmail(stored.email) !== normalizedEmail),
      accountRecord,
    ];

    saveStoredAccounts(nextAccounts);
    saveAgentSession(accountRecord);
    await saveUpdatedProfile(accountRecord, nextAgency);
    finishProfileUpdate(accountRecord, nextAgency);

    await new Promise((resolve) => setTimeout(resolve, 450));
    onNext();
  };

  const onAgencySubmit = async (values: AgencyFormData) => {
    const session = readAgentSession();
    if (!session) {
      toast.error('Please sign in again before saving your agency profile.');
      return;
    }

    clearAgencyErrors();

    let uploadedIdImage = values.idImage?.trim() || '';
    try {
      uploadedIdImage = await uploadImageIfNeeded(uploadedIdImage, 'agent-id-card');
    } catch {
      setAgencyError('idImage', {
        type: 'validate',
        message: 'Unable to upload verification image. Please try again.',
      });
      return;
    }

    const nextAgency = buildAgencyPayload(
      {
        ...values,
        idImage: uploadedIdImage,
      },
      agency
    );

    const nextAccount = {
      email: normalizeEmail(session.email),
      fullName: session.fullName || account.fullName || 'Agent',
      avatar: session.avatar || account.avatar || '',
    };

    await saveUpdatedProfile(nextAccount, nextAgency);
    finishProfileUpdate(nextAccount, nextAgency);

    await new Promise((resolve) => setTimeout(resolve, 350));
    onNext();
  };

  const onLogin = async (values: { email: string; password: string }) => {
    const normalizedEmail = normalizeEmail(values.email);
    const serverLogin = await loginAgentAccount({
      email: normalizedEmail,
      password: values.password,
    });

    if (serverLogin.ok) {
      clearLoginErrors();
      const serverAccount: StoredAgentAccount = {
        fullName: serverLogin.data.account.fullName,
        email: serverLogin.data.account.email,
        password: values.password,
        avatar: serverLogin.data.account.avatar?.trim() || '',
        createdAt: serverLogin.data.account.createdAt || new Date().toISOString(),
      };

      const existingAccounts = readStoredAccounts();
      const nextAccounts = [
        ...existingAccounts.filter((stored) => normalizeEmail(stored.email) !== normalizedEmail),
        serverAccount,
      ];
      saveStoredAccounts(nextAccounts);
      saveAgentSession(serverAccount);

      onUpdateAccount({
        fullName: serverAccount.fullName,
        email: serverAccount.email,
        password: values.password,
        confirmPassword: values.password,
        avatar: serverAccount.avatar || '',
        agreeTerms: true,
      });

      await new Promise((resolve) => setTimeout(resolve, 250));
      window.location.href = '/agent-onboarding';
      return;
    }

    const existingAccounts = readStoredAccounts();
    const matched = existingAccounts.find(
      (stored) =>
        normalizeEmail(stored.email) === normalizedEmail &&
        stored.password === values.password
    );

    if (!matched) {
      setLoginError('password', {
        type: 'validate',
        message: serverLogin.error || 'Invalid email or password. Please try again.',
      });
      return;
    }

    await registerAgentAccount({
      fullName: matched.fullName,
      email: matched.email,
      password: matched.password,
      avatar: matched.avatar || '',
      allowOverwrite: false,
    });

    clearLoginErrors();
    saveAgentSession(matched);

    onUpdateAccount({
      fullName: matched.fullName,
      email: matched.email,
      password: matched.password,
      confirmPassword: matched.password,
      avatar: matched.avatar || '',
      agreeTerms: true,
    });

    await new Promise((resolve) => setTimeout(resolve, 350));
    window.location.href = '/agent-onboarding';
  };

  const isLogin = authMode === 'login';

  if (!isSignupMode) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="gradient-hero px-6 py-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <Building2 size={20} className="text-white" />
            </div>
            <div>
              <h2 className="font-display text-xl font-black text-white">Complete Agency Verification</h2>
            </div>
          </div>
        </div>

        <form onSubmit={handleAgencySubmit(onAgencySubmit)} className="p-6 space-y-5">
          <CardSection title="Agency Profile" description="Tell students how to reach your agency.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="label-text">Agency / Business Name</label>
                <div className="relative">
                  <Building2 size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="e.g. Asante Properties Ltd"
                    className={`input-field pl-10 ${agencyErrors.agencyName ? 'border-red-300' : ''}`}
                    {...agencyRegister('agencyName', { required: 'Agency name is required' })}
                  />
                </div>
                {agencyErrors.agencyName && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {agencyErrors.agencyName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="label-text">WhatsApp Number</label>
                <div className="relative">
                  <MessageCircle size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    placeholder="+233245678901"
                    className={`input-field pl-10 ${agencyErrors.whatsapp ? 'border-red-300' : ''}`}
                    {...agencyRegister('whatsapp', { required: 'WhatsApp number is required' })}
                  />
                </div>
                {agencyErrors.whatsapp && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {agencyErrors.whatsapp.message}
                  </p>
                )}
              </div>

              <div>
                <label className="label-text">Phone Number</label>
                <p className="helper-text mb-2">Optional</p>
                <div className="relative">
                  <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    placeholder="+233245678901"
                    className={`input-field pl-10 ${agencyErrors.phone ? 'border-red-300' : ''}`}
                    {...agencyRegister('phone', {
                      validate: (value) =>
                        !value ||
                        /^(\+233|0)[0-9]{9}$/.test(value) ||
                        'Enter a valid Ghana phone number',
                    })}
                  />
                </div>
                {agencyErrors.phone && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {agencyErrors.phone.message}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="label-text">Agency Bio</label>
                <div className="relative">
                  <FileText size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
                  <textarea
                    rows={4}
                    placeholder="Describe your agency and why students should trust you."
                    className={`input-field pl-10 resize-none ${agencyErrors.bio ? 'border-red-300' : ''}`}
                    {...agencyRegister('bio', {
                      required: 'Agency bio is required',
                      minLength: { value: 50, message: 'Bio must be at least 50 characters' },
                    })}
                  />
                </div>
                {agencyErrors.bio && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {agencyErrors.bio.message}
                  </p>
                )}
              </div>
            </div>
          </CardSection>

          <CardSection
            title="Verification"
            description="Upload a clear photo of a valid ID card: Voter's card, Ghana Card, passport or other government ID."
          >
            <input
              type="hidden"
              {...agencyRegister('idImage', { required: 'Upload a clear ID image' })}
            />
            <div className="flex flex-col gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer w-fit">
                <ImagePlus size={16} />
                Upload ID image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => handleIdUpload(event, setAgencyValue)}
                />
              </label>
              {idPreview ? (
                <div className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img src={idPreview} alt="Verification ID preview" className="h-40 w-full object-cover" />
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-sm text-slate-500">
                  No ID image uploaded yet.
                </div>
              )}
            </div>
            {agencyErrors.idImage && (
              <p className="error-text">
                <AlertCircle size={12} /> {agencyErrors.idImage.message}
              </p>
            )}
          </CardSection>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isAgencySubmitting}
              className="btn-primary flex items-center gap-2 min-w-[190px] justify-center"
            >
              {isAgencySubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Saving profile...
                </>
              ) : (
                <>
                  Save Profile & Continue <ChevronRight size={16} />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="gradient-hero px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
            <User size={20} className="text-white" />
          </div>
          <div>
            <h2 className="font-display text-xl font-black text-white">
              {isLogin ? 'Sign In to Continue' : 'Create Your Account'}
            </h2>
          </div>
        </div>
      </div>

      <div className="px-6 pt-5">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setAuthMode('signup')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors ${
              !isLogin ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => setAuthMode('login')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors ${
              isLogin ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Sign In
          </button>
        </div>
      </div>

      {isLogin ? (
        <form onSubmit={handleLoginSubmit(onLogin)} className="p-6 space-y-5">
          <div>
            <label className="label-text">Email Address</label>
            <p className="helper-text mb-2">Use the email from your previous agent account</p>
            <div className="relative">
              <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                placeholder="e.g. kwame@gmail.com"
                className={`input-field pl-10 ${loginErrors.email ? 'border-red-300 focus:ring-red-400' : ''}`}
                {...loginRegister('email', {
                  required: 'Email is required',
                  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' },
                })}
              />
            </div>
          </div>

          <div>
            <label className="label-text">Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type={showLoginPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                className={`input-field pl-10 pr-10 ${loginErrors.password ? 'border-red-300 focus:ring-red-400' : ''}`}
                {...loginRegister('password', {
                  required: 'Password is required',
                })}
              />
              <button
                type="button"
                onClick={() => setShowLoginPassword((prev) => !prev)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
              >
                {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {loginErrors.email && (
            <p className="error-text">
              <AlertCircle size={12} /> {loginErrors.email.message}
            </p>
          )}
          {loginErrors.password && (
            <p className="error-text">
              <AlertCircle size={12} /> {loginErrors.password.message}
            </p>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isLoginSubmitting}
              className="btn-primary flex items-center gap-2 min-w-[170px] justify-center"
            >
              {isLoginSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign In & Continue <ChevronRight size={16} />
                </>
              )}
            </button>
          </div>

          <p className="text-xs text-slate-500 pt-1">
            New here?{' '}
            <button
              type="button"
              onClick={() => setAuthMode('signup')}
              className="text-violet-700 font-semibold hover:underline"
            >
              Create an account
            </button>
          </p>
        </form>
      ) : (
        <form onSubmit={handleSignupSubmit(onSignup)} className="p-6 space-y-5">
          <CardSection title="Profile" description="Create your AJIX account.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="label-text">Profile Photo</label>
                <input
                  type="hidden"
                  {...signupRegister('avatar', { required: 'Profile photo is required' })}
                />
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer">
                    <ImagePlus size={16} />
                    Upload photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarUpload}
                    />
                  </label>
                  {avatarPreview ? (
                    <div className="w-14 h-14 rounded-full overflow-hidden border border-slate-200 bg-slate-100">
                      <img src={avatarPreview} alt="Agent avatar preview" className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-14 h-14 rounded-full border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-slate-400">
                      <User size={18} />
                    </div>
                  )}
                </div>
                {signupErrors.avatar && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {signupErrors.avatar.message}
                  </p>
                )}
              </div>

              <div>
                <label className="label-text">Full Name</label>
                <div className="relative">
                  <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="e.g. Kwame Asante"
                    className={`input-field pl-10 ${signupErrors.fullName ? 'border-red-300 focus:ring-red-400' : ''}`}
                    {...signupRegister('fullName', {
                      required: 'Full name is required',
                      minLength: { value: 3, message: 'Name must be at least 3 characters' },
                    })}
                  />
                </div>
              </div>

              <div>
                <label className="label-text">Email Address</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    placeholder="e.g. kwame@gmail.com"
                    className={`input-field pl-10 ${signupErrors.email ? 'border-red-300 focus:ring-red-400' : ''}`}
                    {...signupRegister('email', {
                      required: 'Email is required',
                      pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' },
                    })}
                  />
                </div>
              </div>

              <div>
                <label className="label-text">Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showSignupPassword ? 'text' : 'password'}
                    placeholder="Create a strong password"
                    className={`input-field pl-10 pr-10 ${signupErrors.password ? 'border-red-300 focus:ring-red-400' : ''}`}
                    {...signupRegister('password', {
                      required: 'Password is required',
                      minLength: { value: 8, message: 'Password must be at least 8 characters' },
                      pattern: { value: /(?=.*[0-9])/, message: 'Password must include at least one number' },
                    })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignupPassword((prev) => !prev)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showSignupPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="label-text">Confirm Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    placeholder="Re-enter your password"
                    className={`input-field pl-10 pr-10 ${signupErrors.confirmPassword ? 'border-red-300 focus:ring-red-400' : ''}`}
                    {...signupRegister('confirmPassword', {
                      required: 'Please confirm your password',
                      validate: (value) => value === signupPassword || 'Passwords do not match',
                    })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>
          </CardSection>

          <CardSection title="Agency Profile" description="The details students will see on your public profile.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="label-text">Agency / Business Name</label>
                <div className="relative">
                  <Building2 size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="e.g. Asante Properties Ltd"
                    className={`input-field pl-10 ${signupErrors.agencyName ? 'border-red-300' : ''}`}
                    {...signupRegister('agencyName', { required: 'Agency name is required' })}
                  />
                </div>
                {signupErrors.agencyName && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {signupErrors.agencyName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="label-text">WhatsApp Number</label>
                <div className="relative">
                  <MessageCircle size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    placeholder="+233245678901"
                    className={`input-field pl-10 ${signupErrors.whatsapp ? 'border-red-300' : ''}`}
                    {...signupRegister('whatsapp', { required: 'WhatsApp number is required' })}
                  />
                </div>
                {signupErrors.whatsapp && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {signupErrors.whatsapp.message}
                  </p>
                )}
              </div>

              <div>
                <label className="label-text">Phone Number</label>
                <p className="helper-text mb-2">Optional</p>
                <div className="relative">
                  <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    placeholder="+233245678901"
                    className={`input-field pl-10 ${signupErrors.phone ? 'border-red-300' : ''}`}
                    {...signupRegister('phone', {
                      validate: (value) =>
                        !value ||
                        /^(\+233|0)[0-9]{9}$/.test(value) ||
                        'Enter a valid Ghana phone number',
                    })}
                  />
                </div>
                {signupErrors.phone && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {signupErrors.phone.message}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="label-text">Agency Bio</label>
                <div className="relative">
                  <FileText size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
                  <textarea
                    rows={4}
                    placeholder="Describe your agency and why students should trust you."
                    className={`input-field pl-10 resize-none ${signupErrors.bio ? 'border-red-300' : ''}`}
                    {...signupRegister('bio', {
                      required: 'Agency bio is required',
                      minLength: { value: 50, message: 'Bio must be at least 50 characters' },
                    })}
                  />
                </div>
                {signupErrors.bio && (
                  <p className="error-text">
                    <AlertCircle size={12} /> {signupErrors.bio.message}
                  </p>
                )}
              </div>
            </div>
          </CardSection>

          <CardSection
            title="Verification"
            description="Upload a clear photo of a valid ID card: Voter's card, Ghana Card, passport or other government ID."
          >
            <input
              type="hidden"
              {...signupRegister('idImage', { required: 'Upload a clear ID image' })}
            />
            <div className="flex flex-col gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer w-fit">
                <ImagePlus size={16} />
                Upload ID image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => handleIdUpload(event, setSignupValue)}
                />
              </label>
              {idPreview ? (
                <div className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img src={idPreview} alt="Verification ID preview" className="h-40 w-full object-cover" />
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-sm text-slate-500">
                  No ID image uploaded yet.
                </div>
              )}
            </div>
            {signupErrors.idImage && (
              <p className="error-text">
                <AlertCircle size={12} /> {signupErrors.idImage.message}
              </p>
            )}
          </CardSection>

          <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl border border-slate-100">
            <input
              type="checkbox"
              id="agreeTerms"
              className="mt-0.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
              {...signupRegister('agreeTerms', { required: 'You must agree to the terms to continue' })}
            />
            <label htmlFor="agreeTerms" className="text-sm text-slate-600 leading-relaxed cursor-pointer">
              I agree to AJIX&apos;s{' '}
              <a href="#" className="text-violet-700 font-semibold hover:underline">
                Terms of Service
              </a>{' '}
              and{' '}
              <a href="#" className="text-violet-700 font-semibold hover:underline">
                Privacy Policy
              </a>
              . I confirm I am authorized to list accommodation properties.
            </label>
          </div>

          {signupErrors.agreeTerms && (
            <p className="error-text">
              <AlertCircle size={12} /> {signupErrors.agreeTerms.message}
            </p>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSignupSubmitting}
              className="btn-primary flex items-center gap-2 min-w-[210px] justify-center"
            >
              {isSignupSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Creating account...
                </>
              ) : (
                <>
                  Create Account & Continue <ChevronRight size={16} />
                </>
              )}
            </button>
          </div>

          <p className="text-xs text-slate-500 pt-1">
            Already signed up?{' '}
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className="text-violet-700 font-semibold hover:underline"
            >
              Sign in instead
            </button>
          </p>
        </form>
      )}
    </div>
  );
}
