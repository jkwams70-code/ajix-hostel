'use client';

import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Eye, EyeOff, User, Mail, Lock, ChevronRight, AlertCircle, ImagePlus } from 'lucide-react';
import {
  normalizeEmail,
  readStoredAccounts,
  saveAgentSession,
  saveStoredAccounts,
  type StoredAgentAccount,
} from '../lib/agentStorage';
import {
  getAgentAuthStatus,
  loginAgentAccount,
  registerAgentAccount,
} from '../lib/agentAuthClient';
import { uploadImageIfNeeded } from '../lib/imageUploadClient';

type AccountFormData = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  avatar: string;
  agreeTerms: boolean;
};

type LoginFormData = {
  email: string;
  password: string;
};

type AuthMode = 'signup' | 'login';

interface Props {
  data: AccountFormData;
  onUpdate: (vals: Partial<AccountFormData>) => void;
  onNext: () => void;
}

export default function StepAccount({ data, onUpdate, onNext }: Props) {
  const [authMode, setAuthMode] = useState<AuthMode>('signup');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState(data.avatar || '');

  const {
    register: signupRegister,
    handleSubmit: handleSignupSubmit,
    watch: watchSignup,
    setValue: setSignupValue,
    setError: setSignupError,
    clearErrors: clearSignupErrors,
    formState: { errors: signupErrors, isSubmitting: isSignupSubmitting },
  } = useForm<AccountFormData>({ defaultValues: data });

  const {
    register: loginRegister,
    handleSubmit: handleLoginSubmit,
    setError: setLoginError,
    clearErrors: clearLoginErrors,
    formState: { errors: loginErrors, isSubmitting: isLoginSubmitting },
  } = useForm<LoginFormData>({
    defaultValues: {
      email: data.email || '',
      password: data.password || '',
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
      if ((hasStoredAccounts || status.hasAccounts) && !data.fullName) {
        setAuthMode('login');
      }
    };

    void hydrateAuthMode();
    return () => {
      isActive = false;
    };
  }, [data.fullName]);

  useEffect(() => {
    setAvatarPreview(data.avatar || '');
  }, [data.avatar]);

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

  const onSignup = async (values: AccountFormData) => {
    const normalizedEmail = normalizeEmail(values.email);
    clearSignupErrors();
    let uploadedAvatar = values.avatar?.trim() || '';
    try {
      uploadedAvatar = await uploadImageIfNeeded(uploadedAvatar, 'agent-avatar');
    } catch {
      setSignupError('avatar', {
        type: 'validate',
        message: 'Unable to upload profile photo. Please try again.',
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

    const account: StoredAgentAccount = {
      fullName: registration.data.account.fullName,
      email: normalizedEmail,
      password: values.password,
      avatar: registration.data.account.avatar?.trim() || uploadedAvatar,
      createdAt: new Date().toISOString(),
    };

    const existingAccounts = readStoredAccounts();
    const nextAccounts = [
      ...existingAccounts.filter(
        (stored) => normalizeEmail(stored.email) !== normalizedEmail
      ),
      account,
    ];

    saveStoredAccounts(nextAccounts);
    saveAgentSession(account);

    onUpdate({
      ...values,
      email: normalizedEmail,
      avatar: account.avatar || '',
    });

    await new Promise((resolve) => setTimeout(resolve, 450));
    onNext();
  };

  const onLogin = async (values: LoginFormData) => {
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
        ...existingAccounts.filter(
          (stored) => normalizeEmail(stored.email) !== normalizedEmail
        ),
        serverAccount,
      ];
      saveStoredAccounts(nextAccounts);
      saveAgentSession(serverAccount);

      onUpdate({
        fullName: serverAccount.fullName,
        email: serverAccount.email,
        password: values.password,
        confirmPassword: values.password,
        avatar: serverAccount.avatar || '',
        agreeTerms: true,
      });

      await new Promise((resolve) => setTimeout(resolve, 250));
      // For login, reload page to trigger AgentPortal hydration and dashboard detection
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

    onUpdate({
      fullName: matched.fullName,
      email: matched.email,
      password: matched.password,
      confirmPassword: matched.password,
      avatar: matched.avatar || '',
      agreeTerms: true,
    });

    await new Promise((resolve) => setTimeout(resolve, 350));
    // For login, reload page to trigger AgentPortal hydration and dashboard detection
    window.location.href = '/agent-onboarding';
  };

  const isLogin = authMode === 'login';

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
            <p className="text-white/75 text-sm">Step 1 of 5 - Account access</p>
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
            {loginErrors.email && (
              <p className="error-text">
                <AlertCircle size={12} /> {loginErrors.email.message}
              </p>
            )}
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
            {loginErrors.password && (
              <p className="error-text">
                <AlertCircle size={12} /> {loginErrors.password.message}
              </p>
            )}
          </div>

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
          <div>
            <label className="label-text">Profile Photo</label>
            <p className="helper-text mb-2">Required. This appears on your public agent profile.</p>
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
            <p className="helper-text mb-2">Your legal name as it appears on your ID</p>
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
            {signupErrors.fullName && (
              <p className="error-text">
                <AlertCircle size={12} /> {signupErrors.fullName.message}
              </p>
            )}
          </div>

          <div>
            <label className="label-text">Email Address</label>
            <p className="helper-text mb-2">You will use this to sign in next time</p>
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
            {signupErrors.email && (
              <p className="error-text">
                <AlertCircle size={12} /> {signupErrors.email.message}
              </p>
            )}
          </div>

          <div>
            <label className="label-text">Password</label>
            <p className="helper-text mb-2">Minimum 8 characters with at least one number</p>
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
            {signupErrors.password && (
              <p className="error-text">
                <AlertCircle size={12} /> {signupErrors.password.message}
              </p>
            )}

            {signupPassword && (
              <div className="mt-2 flex gap-1">
                {[1, 2, 3, 4].map((level) => {
                  const strength =
                    signupPassword.length >= 12 &&
                    /[A-Z]/.test(signupPassword) &&
                    /[0-9]/.test(signupPassword) &&
                    /[^a-zA-Z0-9]/.test(signupPassword)
                      ? 4
                      : signupPassword.length >= 10 && /[0-9]/.test(signupPassword)
                        ? 3
                        : signupPassword.length >= 8
                          ? 2
                          : 1;

                  return (
                    <div
                      key={`strength-${level}`}
                      className={`h-1.5 flex-1 rounded-full transition-all ${
                        level <= strength
                          ? strength === 4
                            ? 'bg-emerald-500'
                            : strength === 3
                              ? 'bg-blue-500'
                              : strength === 2
                                ? 'bg-amber-500'
                                : 'bg-red-400'
                          : 'bg-slate-200'
                      }`}
                    />
                  );
                })}
              </div>
            )}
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
            {signupErrors.confirmPassword && (
              <p className="error-text">
                <AlertCircle size={12} /> {signupErrors.confirmPassword.message}
              </p>
            )}
          </div>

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
              className="btn-primary flex items-center gap-2 min-w-[170px] justify-center"
            >
              {isSignupSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Creating account...
                </>
              ) : (
                <>
                  Continue to Agency Profile <ChevronRight size={16} />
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
