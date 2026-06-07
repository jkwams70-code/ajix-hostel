'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AppLogo from '@/components/ui/AppLogo';
import BrandWordmark from '@/components/ui/BrandWordmark';
import StudentSubscriptionPlans from '@/components/StudentSubscriptionPlans';
import {
  deleteStudentAccount,
  getStudentSessionAccount,
  loginStudentAccount,
  logoutStudentAccount,
  registerStudentAccount,
  type StudentAuthAccount,
} from '@/lib/studentAuthClient';
import { CreditCard, Eye, EyeOff, LogIn, Menu, UserPlus, X } from 'lucide-react';

const navLinks = [
  { label: 'Find Hostels', href: '/homepage' },
  { label: 'Schools', href: '#schools' },
  { label: 'For Agents', href: '/agent-onboarding' },
];

type SupportMessage = {
  id: string;
  senderRole: 'student' | 'agent' | 'admin';
  senderName: string;
  content: string;
  createdAt: string;
};

type SupportThread = {
  id: string;
  subject: string;
  status: 'open' | 'resolved';
  messages: SupportMessage[];
  updatedAt: string;
};

type StudentSubscriptionSignalRequest = {
  id: string;
  status: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
  reviewedAt?: string | null;
  transactionSubmittedAt?: string | null;
  activatedAt?: string | null;
  submittedAt: string;
  updatedAt?: string | null;
};

function buildStudentSubscriptionSignalKey(requests: StudentSubscriptionSignalRequest[] | undefined): string | null {
  const signalRequest = requests?.find(
    (request) => request.status === 'accepted' || request.status === 'rejected' || request.status === 'activated'
  );
  if (!signalRequest) {
    return null;
  }
  return `${signalRequest.id}|${signalRequest.status}|${signalRequest.reviewedAt || ''}|${signalRequest.activatedAt || ''}|${signalRequest.submittedAt}|${signalRequest.updatedAt || ''}`;
}

function broadcastStudentAuthRefresh() {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem('ajix_student_auth_refresh', String(Date.now()));
  window.dispatchEvent(new Event('ajix_student_auth_refresh'));
}

const STUDENT_SUPPORT_SEEN_KEY = 'ajix_student_support_seen_at_v1';

function readSupportSeenAt(key: string): number {
  if (typeof window === 'undefined') {
    return 0;
  }
  const value = Number(window.localStorage.getItem(key));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function writeSupportSeenAt(key: string, value: number) {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(key, String(value));
}

function getLatestAdminMessageTimestamp(threads: SupportThread[]): number {
  let latest = 0;
  threads.forEach((thread) => {
    thread.messages.forEach((message) => {
      if (message.senderRole !== 'admin') {
        return;
      }
      const timestamp = new Date(message.createdAt).getTime();
      if (Number.isFinite(timestamp) && timestamp > latest) {
        latest = timestamp;
      }
    });
  });
  return latest;
}

export default function PublicTopbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [studentPanelOpen, setStudentPanelOpen] = useState(false);
  const [studentMenuOpen, setStudentMenuOpen] = useState(false);
  const [studentSession, setStudentSession] = useState<StudentAuthAccount | null>(null);
  const [studentBookingCount, setStudentBookingCount] = useState(0);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authUsername, setAuthUsername] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authPasswordVisible, setAuthPasswordVisible] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [authFieldErrors, setAuthFieldErrors] = useState<Record<string, string>>({});
  const [deleteStudentModalOpen, setDeleteStudentModalOpen] = useState(false);
  const [deletingStudent, setDeletingStudent] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportThreads, setSupportThreads] = useState<SupportThread[]>([]);
  const [studentSubscriptionOpen, setStudentSubscriptionOpen] = useState(false);
  const [supportLoading, setSupportLoading] = useState(false);
  const supportLoadedRef = useRef(false);
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessageDraft, setSupportMessageDraft] = useState('');
  const [supportReplyDrafts, setSupportReplyDrafts] = useState<Record<string, string>>({});
  const [activeSupportReplyThreadId, setActiveSupportReplyThreadId] = useState<string | null>(null);
  const [studentAuthModalOpen, setStudentAuthModalOpen] = useState(false);
  const [studentSubscriptionSignalKey, setStudentSubscriptionSignalKey] = useState<string | null>(null);
  const [seenStudentSubscriptionSignalKey, setSeenStudentSubscriptionSignalKey] = useState<string | null>(null);
  const [supportSeenAt, setSupportSeenAt] = useState<number>(0);
  const studentPanelRef = useRef<HTMLDivElement | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  const prefetchRoute = (href: string) => {
    if (href.startsWith('/')) {
      router.prefetch(href);
    }
  };


  const refreshSession = async () => {
    const session = await getStudentSessionAccount();
    setStudentSession(session);
    setStudentMenuOpen(false);
    if (session) {
      setAuthEmail(session.email || '');
      setAuthUsername(session.fullName || '');
      try {
        const response = await fetch('/api/bookings/student', {
          method: 'GET',
          cache: 'no-store',
        });
        if (response.ok) {
          const payload = (await response.json()) as {
            ok?: boolean;
            data?: { bookings?: Array<unknown> };
          };
          if (payload.ok && Array.isArray(payload.data?.bookings)) {
            setStudentBookingCount(payload.data.bookings.length);
          }
        }
      } catch {
        // ignore temporary student booking count errors.
      }
    } else {
      setStudentBookingCount(0);
    }
  };

  const refreshStudentSubscriptionSignal = async () => {
    if (!studentSession) {
      setStudentSubscriptionSignalKey(null);
      return;
    }
    try {
      const response = await fetch('/api/students/subscription', { cache: 'no-store' });
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as {
        ok?: boolean;
        data?: { requests?: StudentSubscriptionSignalRequest[] };
      };
      if (payload.ok) {
        setStudentSubscriptionSignalKey(buildStudentSubscriptionSignalKey(payload.data?.requests));
      }
    } catch {
      // ignore subscription badge refresh errors
    }
  };

  useEffect(() => {
    // Warm-up primary routes so first navigation responds quicker.
    router.prefetch('/homepage');
    router.prefetch('/agent-onboarding');
    router.prefetch('/admin-login');
    router.prefetch('/admin-panel');
    void refreshSession();
  }, [router]);

  useEffect(() => {
    if (!studentSession) {
      setStudentSubscriptionSignalKey(null);
      setSeenStudentSubscriptionSignalKey(null);
      return;
    }
    void refreshStudentSubscriptionSignal();
  }, [studentSession?.email]);

  const studentSupportSeenKey = useMemo(
    () =>
      studentSession?.email
        ? `${STUDENT_SUPPORT_SEEN_KEY}:${studentSession.email.toLowerCase()}`
        : STUDENT_SUPPORT_SEEN_KEY,
    [studentSession?.email]
  );

  useEffect(() => {
    setSupportSeenAt(readSupportSeenAt(studentSupportSeenKey));
  }, [studentSupportSeenKey]);

  useEffect(() => {
    const wantsStudentAuth = searchParams.get('studentAuth') === '1';
    if (wantsStudentAuth) {
      setStudentPanelOpen(true);
      setMobileOpen(false);
    }
  }, [searchParams]);

  useEffect(() => {
  const onForceOpenPanel = () => {
      if (studentSession) {
        setStudentMenuOpen(true);
        setStudentPanelOpen(false);
        setStudentAuthModalOpen(false);
      } else {
        // open a full-screen auth modal so the user can sign in without leaving current page
        setStudentAuthModalOpen(true);
        setStudentPanelOpen(false);
        setStudentMenuOpen(false);
      }
      setMobileOpen(false);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('ajix_force_open_student_panel');
      }
    };

    window.addEventListener('ajix_force_open_student_panel', onForceOpenPanel);
    return () => {
      window.removeEventListener('ajix_force_open_student_panel', onForceOpenPanel);
    };
  }, [studentSession]);

  useEffect(() => {
    const onForceOpenSubscription = () => {
      setSeenStudentSubscriptionSignalKey(studentSubscriptionSignalKey);
      setStudentSubscriptionOpen(true);
      setStudentMenuOpen(false);
      setStudentPanelOpen(false);
      setMobileOpen(false);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('ajix_force_open_student_subscription');
      }
    };

    window.addEventListener('ajix_force_open_student_subscription', onForceOpenSubscription);
    return () => {
      window.removeEventListener('ajix_force_open_student_subscription', onForceOpenSubscription);
    };
  }, [studentSubscriptionSignalKey]);



  useEffect(() => {
    if ((!studentPanelOpen && !studentMenuOpen) || mobileOpen) {
      return;
    }
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }
      if (studentPanelRef.current?.contains(target)) {
        return;
      }
      setStudentPanelOpen(false);
      setStudentMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [studentPanelOpen, studentMenuOpen, mobileOpen]);

  const handleStudentAuth = async () => {
    const errors: Record<string, string> = {};

    if (!authEmail.trim()) {
      errors.email = 'Email address or phone number is required.';
    }
    if (!authPassword.trim()) {
      errors.password = 'Password is required.';
    }

    if (authMode === 'signup') {
      if (!authUsername.trim()) {
        errors.username = 'Username is required.';
      }
      if (!authConfirmPassword.trim()) {
        errors.confirmPassword = 'Confirm password is required.';
      } else if (authPassword.trim() && authPassword !== authConfirmPassword) {
        errors.confirmPassword = 'Passwords do not match.';
      }
    }

    if (Object.keys(errors).length > 0) {
      setAuthFieldErrors(errors);
      setAuthMessage(null);
      return;
    }

    setAuthSubmitting(true);
    setAuthMessage(null);
    setAuthFieldErrors({});
    try {
      const identifier = authEmail.trim();
      const isEmail = identifier.includes('@');
      const result =
        authMode === 'signup'
          ? await registerStudentAccount({
              fullName: authUsername.trim(),
              email: isEmail ? identifier.toLowerCase() : '',
              phone: isEmail ? '' : identifier,
              password: authPassword,
            })
          : await loginStudentAccount({
              identifier,
              password: authPassword,
            });
      if (!result.ok) {
        setAuthMessage(result.error || 'Account not found or wrong email/phone/password.');
        return;
      }

      setStudentSession(result.data.account);
      setAuthPassword('');
      setAuthConfirmPassword('');
      setAuthMessage('Signed in successfully.');
      setStudentPanelOpen(false);
      setStudentMenuOpen(true);
      setMobileOpen(false);
      broadcastStudentAuthRefresh();
      void refreshSession();
    } catch {
      setAuthMessage('Unable to continue with sign in.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleStudentLogout = async () => {
    await logoutStudentAccount();
    setStudentSession(null);
    setAuthPassword('');
    setAuthMessage(null);
    setStudentPanelOpen(false);
    setStudentMenuOpen(false);
    broadcastStudentAuthRefresh();
  };

  const handleDeleteStudentAccount = async () => {
    if (deletingStudent) {
      return;
    }
    setDeletingStudent(true);
    try {
      const result = await deleteStudentAccount();
      if (!result.ok) {
        setAuthMessage(result.error || 'Unable to delete account right now.');
        return;
      }
      setStudentSession(null);
      setStudentBookingCount(0);
      setStudentPanelOpen(false);
      setStudentMenuOpen(false);
      setDeleteStudentModalOpen(false);
      broadcastStudentAuthRefresh();
      router.push('/homepage');
    } finally {
      setDeletingStudent(false);
    }
  };

  const openStudentSubscriptions = () => {
    setSeenStudentSubscriptionSignalKey(studentSubscriptionSignalKey);
    setStudentSubscriptionOpen(true);
    setStudentMenuOpen(false);
    setStudentPanelOpen(false);
    setMobileOpen(false);
  };

  const hasUnreadStudentSubscriptionSignal = Boolean(
    studentSubscriptionSignalKey && studentSubscriptionSignalKey !== seenStudentSubscriptionSignalKey
  );

  const hasUnreadSupportMessages = useMemo(
    () => getLatestAdminMessageTimestamp(supportThreads) > supportSeenAt,
    [supportThreads, supportSeenAt]
  );

  const markSupportMessagesSeen = useCallback(() => {
    const nextSeenAt = Date.now();
    setSupportSeenAt(nextSeenAt);
    writeSupportSeenAt(studentSupportSeenKey, nextSeenAt);
  }, [studentSupportSeenKey]);

  const loadSupportThreads = useCallback(async () => {
    if (!studentSession) {
      return;
    }
    try {
      if (!supportLoadedRef.current) {
        setSupportLoading(true);
      }
      const response = await fetch('/api/support?role=student', { cache: 'no-store' });
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as {
        ok?: boolean;
        data?: { threads?: SupportThread[] };
      };
      if (payload.ok && Array.isArray(payload.data?.threads)) {
        setSupportThreads(payload.data.threads);
        supportLoadedRef.current = true;
      }
    } finally {
      if (!supportLoadedRef.current) {
        setSupportLoading(false);
      }
    }
  }, [studentSession]);

  useEffect(() => {
    if (!studentSession) {
      setSupportThreads([]);
      return;
    }
    void loadSupportThreads();
    const pollId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      void loadSupportThreads();
    }, 60000);
    return () => {
      window.clearInterval(pollId);
    };
  }, [loadSupportThreads, studentSession]);

  const submitSupportThread = async () => {
    if (!supportSubject.trim() || !supportMessageDraft.trim()) {
      return;
    }
    const response = await fetch('/api/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roleHint: 'student',
        subject: supportSubject,
        message: supportMessageDraft,
      }),
    });
    if (!response.ok) {
      return;
    }
    setSupportSubject('');
    setSupportMessageDraft('');
    await loadSupportThreads();
  };

  const submitSupportReply = async (threadId: string) => {
    const message = (supportReplyDrafts[threadId] || '').trim();
    if (!message) {
      return;
    }
    const response = await fetch('/api/support', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roleHint: 'student',
        threadId,
        message,
      }),
    });
    if (!response.ok) {
      return;
    }
    setSupportReplyDrafts((previous) => ({ ...previous, [threadId]: '' }));
    setActiveSupportReplyThreadId(null);
    await loadSupportThreads();
  };

  const visibleSupportThreads = useMemo<SupportThread[]>(() => {
    return [...supportThreads]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 5);
  }, [supportThreads]);

  useEffect(() => {
    if (!supportOpen || !activeSupportReplyThreadId) {
      return;
    }
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) {
        return;
      }
      if (target.closest('[data-support-reply-area]') || target.closest('[data-support-reply-button]')) {
        return;
      }
      setActiveSupportReplyThreadId(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [supportOpen, activeSupportReplyThreadId]);

  const renderStudentAuthForm = (mobile = false) => (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleStudentAuth();
        }}
        className={`${mobile ? '' : 'p-3'} space-y-2`}
      >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setAuthMode('signin');
            setAuthMessage(null);
            setAuthConfirmPassword('');
            setAuthFieldErrors({});
          }}
          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${
            authMode === 'signin'
              ? 'bg-violet-100 text-violet-700 border-violet-200'
              : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          <LogIn size={12} /> Sign in
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMode('signup');
            setAuthMessage(null);
            setAuthFieldErrors({});
          }}
          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${
            authMode === 'signup'
              ? 'bg-violet-100 text-violet-700 border-violet-200'
              : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          <UserPlus size={12} /> Create account
        </button>
      </div>
      {authMode === 'signup' ? (
        <>
          <div>
            <input
              value={authUsername}
              onChange={(event) => {
                setAuthUsername(event.target.value);
                if (authFieldErrors.username) {
                  setAuthFieldErrors((previous) => ({ ...previous, username: '' }));
                }
              }}
              placeholder="Username"
              className="input-field text-xs"
              aria-invalid={Boolean(authFieldErrors.username)}
            />
            {authFieldErrors.username ? (
              <p className="text-[11px] text-rose-600">{authFieldErrors.username}</p>
            ) : null}
          </div>
          <div>
            <input
              value={authEmail}
              onChange={(event) => {
                setAuthEmail(event.target.value);
                if (authFieldErrors.email) {
                  setAuthFieldErrors((previous) => ({ ...previous, email: '' }));
                }
              }}
              placeholder="Email address or phone number"
              className="input-field text-xs"
              aria-invalid={Boolean(authFieldErrors.email)}
            />
            {authFieldErrors.email ? (
              <p className="text-[11px] text-rose-600">{authFieldErrors.email}</p>
            ) : null}
          </div>
        </>
      ) : (
        <div>
          <input
            value={authEmail}
            onChange={(event) => {
              setAuthEmail(event.target.value);
              if (authFieldErrors.email) {
                setAuthFieldErrors((previous) => ({ ...previous, email: '' }));
              }
            }}
            placeholder="Email address or phone number"
            className="input-field text-xs"
            aria-invalid={Boolean(authFieldErrors.email)}
          />
          {authFieldErrors.email ? (
            <p className="text-[11px] text-rose-600">{authFieldErrors.email}</p>
          ) : null}
        </div>
      )}
      <div className="relative">
        <input
          value={authPassword}
          onChange={(event) => {
            setAuthPassword(event.target.value);
            if (authFieldErrors.password) {
              setAuthFieldErrors((previous) => ({ ...previous, password: '' }));
            }
          }}
          type={authPasswordVisible ? 'text' : 'password'}
          placeholder="Password"
          className="input-field text-xs pr-10"
          aria-invalid={Boolean(authFieldErrors.password)}
        />
        {authFieldErrors.password ? (
          <p className="text-[11px] text-rose-600">{authFieldErrors.password}</p>
        ) : null}
        <button
          type="button"
          onClick={() => setAuthPasswordVisible((previous) => !previous)}
          className="absolute inset-y-0 right-3 flex items-center text-slate-500"
          tabIndex={-1}
          aria-label={authPasswordVisible ? 'Hide password' : 'Show password'}
        >
          {authPasswordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {authMode === 'signup' ? (
        <div className="relative">
          <input
            value={authConfirmPassword}
            onChange={(event) => {
              setAuthConfirmPassword(event.target.value);
              if (authFieldErrors.confirmPassword) {
                setAuthFieldErrors((previous) => ({ ...previous, confirmPassword: '' }));
              }
            }}
            type={authPasswordVisible ? 'text' : 'password'}
            placeholder="Confirm password"
            className="input-field text-xs pr-10"
            aria-invalid={Boolean(authFieldErrors.confirmPassword)}
          />
          {authFieldErrors.confirmPassword ? (
            <p className="text-[11px] text-rose-600">{authFieldErrors.confirmPassword}</p>
          ) : null}
          <button
            type="button"
            onClick={() => setAuthPasswordVisible((previous) => !previous)}
            className="absolute inset-y-0 right-3 flex items-center text-slate-500"
            tabIndex={-1}
            aria-label={authPasswordVisible ? 'Hide password' : 'Show password'}
          >
            {authPasswordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      ) : null}
      <button
        type="submit"
        disabled={authSubmitting}
        className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-black disabled:opacity-60"
      >
        {authSubmitting
          ? 'Please wait...'
          : authMode === 'signup'
            ? 'Create student account'
            : 'Sign in'}
      </button>
      {authMessage ? (
        <p className="text-[11px] text-slate-500">{authMessage}</p>
      ) : (
        <p className="text-[11px] text-slate-500">
          Sign in to save favorites, track your bookings, and auto-fill your details.
        </p>
      )}
    </form>
  );

  const handleToggleMobileMenu = () => {
    setMobileOpen((previous) => {
      const next = !previous;
      if (next) {
        setStudentPanelOpen(false);
        setStudentMenuOpen(false);
      }
      return next;
    });
  };

  const openStudentSaved = () => {
    setStudentMenuOpen(false);
    setMobileOpen(false);
    router.push('/homepage?studentView=saved#featured-hostels');
  };

  const openStudentBookings = () => {
    setStudentMenuOpen(false);
    setMobileOpen(false);
    router.push('/homepage?studentView=bookings#featured-hostels');
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 border-b border-slate-100 shadow-sm">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <div className="relative flex items-center justify-between h-16">
          <Link
            href="/homepage"
            prefetch
            onMouseEnter={() => prefetchRoute('/homepage')}
            className="flex items-center gap-2.5 flex-shrink-0"
          >
            <AppLogo size={36} />
            <BrandWordmark
              titleClassName="text-slate-900"
              xClassName="text-gradient"
              subtitleClassName="text-slate-500"
            />
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => (
              <Link
                key={`nav-${link.label}`}
                href={link.href}
                prefetch={link.href.startsWith('/')}
                onMouseEnter={() => prefetchRoute(link.href)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:text-violet-700 hover:bg-violet-50 transition-all duration-150"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-2 relative">
            {studentSession ? (
              <>
                <button
                  type="button"
                  onClick={() => setStudentMenuOpen((previous) => !previous)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                >
                  Student: {studentSession.fullName}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setStudentPanelOpen((previous) => !previous)}
                className="px-3 py-2 rounded-lg text-xs font-semibold bg-violet-600 text-white hover:bg-violet-700"
              >
                Student Sign In
              </button>
            )}
          </div>

          <button
            onClick={handleToggleMobileMenu}
            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          {studentPanelOpen && !studentSession ? (
            <div
              ref={studentPanelRef}
              className="hidden md:block absolute right-0 top-full mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl z-50"
            >
              {renderStudentAuthForm(false)}
            </div>
          ) : null}
          {studentMenuOpen && studentSession ? (
            <div
              ref={studentPanelRef}
              className="hidden md:block absolute right-0 top-full mt-2 w-72 rounded-xl border border-slate-200 bg-white shadow-xl z-50 p-3"
            >
              <p className="text-sm font-semibold text-slate-900">{studentSession.fullName}</p>
              <p className="text-xs text-slate-500 mt-0.5">{studentSession.email}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={openStudentSaved}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left"
                >
                  <p className="text-[11px] text-slate-500">Saved Hostels</p>
                  <p className="text-sm font-bold text-slate-900">
                    {(studentSession.favoriteHostelIds?.length || 0).toLocaleString()}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={openStudentBookings}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left"
                >
                  <p className="text-[11px] text-slate-500">My Bookings</p>
                  <p className="text-sm font-bold text-slate-900">{studentBookingCount.toLocaleString()}</p>
                </button>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    markSupportMessagesSeen();
                    setSupportOpen(true);
                    void loadSupportThreads();
                  }}
                  className="relative rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-center text-xs font-semibold text-violet-700 hover:bg-violet-100 transition-colors"
                >
                  Messages
                  {hasUnreadSupportMessages ? (
                    <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={openStudentSubscriptions}
                  className="relative rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Subscriptions
                  {hasUnreadStudentSubscriptionSignal ? (
                    <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteStudentModalOpen(true)}
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors"
                >
                  Delete
                </button>
              </div>
              <button
                type="button"
                onClick={() => void handleStudentLogout()}
                className="w-full mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Sign out
              </button>
            </div>
          ) : null}
        </div>

        {(studentPanelOpen && !studentSession) || (studentMenuOpen && !!studentSession) ? (
          <button
            type="button"
            aria-label="Close student menu"
            onClick={() => {
              setStudentPanelOpen(false);
              setStudentMenuOpen(false);
            }}
            className="hidden md:block fixed inset-0 z-40 bg-transparent cursor-default"
          />
        ) : null}

        {studentAuthModalOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/50"
              onClick={() => setStudentAuthModalOpen(false)}
            />
            <div className="relative w-full max-w-md rounded-2xl bg-white p-4 shadow-2xl z-10">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setStudentAuthModalOpen(false)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Close
                </button>
              </div>
              <div className="mt-2">
                {renderStudentAuthForm(true)}
              </div>
            </div>
          </div>
        ) : null}

        {studentSubscriptionOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/50"
              onClick={() => setStudentSubscriptionOpen(false)}
            />
            <div className="relative w-full max-w-5xl h-full max-h-[calc(100vh-2rem)] rounded-2xl bg-white shadow-2xl z-10 overflow-hidden flex flex-col">
              <StudentSubscriptionPlans onClose={() => setStudentSubscriptionOpen(false)} />
            </div>
          </div>
        ) : null}

        {mobileOpen && (
          <div className="md:hidden absolute top-full left-0 right-0 bg-white border-b border-slate-200 shadow-lg rounded-b-2xl p-3 space-y-2 z-40">
            {studentSession ? (
              <div>
                <p className="text-sm font-semibold text-slate-900">{studentSession.fullName}</p>
                <p className="text-xs text-slate-500 mt-0.5">{studentSession.email}</p>
                <div className="mt-4 space-y-3">
                  <button
                    type="button"
                    onClick={() => {
                      markSupportMessagesSeen();
                      setSupportOpen(true);
                      void loadSupportThreads();
                      setMobileOpen(false);
                    }}
                    className="relative w-full rounded-lg border border-transparent bg-violet-50 px-4 py-3 text-left text-xs font-semibold text-violet-700 hover:bg-violet-100 transition-colors"
                  >
                    Messages
                    {hasUnreadSupportMessages ? (
                      <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={openStudentSubscriptions}
                    className="relative w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    Subscriptions
                    {hasUnreadStudentSubscriptionSignal ? (
                      <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteStudentModalOpen(true);
                      setMobileOpen(false);
                    }}
                    className="w-full rounded-lg border border-transparent bg-red-50 px-4 py-3 text-left text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors"
                  >
                    Delete account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      void handleStudentLogout();
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => setStudentPanelOpen((previous) => !previous)}
                  className="w-full block text-left px-4 py-3 text-sm font-semibold text-slate-700 hover:text-violet-700 hover:bg-violet-50 rounded-lg transition-colors"
                >
                  Student Sign In
                </button>
                {studentPanelOpen ? <div className="px-4 pb-2">{renderStudentAuthForm(true)}</div> : null}
              </div>
            )}
            {navLinks.map((link) => (
              <Link
                key={`mobile-nav-${link.label}`}
                href={link.href}
                prefetch={link.href.startsWith('/')}
                onClick={() => {
                  setMobileOpen(false);
                  setStudentPanelOpen(false);
                }}
                onMouseEnter={() => prefetchRoute(link.href)}
                className="block px-4 py-3 text-sm font-semibold text-slate-700 hover:text-violet-700 hover:bg-violet-50 rounded-lg transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </div>
        )}
      </div>

      {deleteStudentModalOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => (deletingStudent ? null : setDeleteStudentModalOpen(false))}
          role="dialog"
          aria-modal="true"
          aria-label="Delete student account"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="font-display text-lg font-black text-slate-900">Delete Student Account</h3>
              <p className="text-sm text-slate-600 mt-1">
                This will remove your student account, saved hostels, and booking history.
              </p>
            </div>
            <div className="px-5 py-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingStudent}
                onClick={() => setDeleteStudentModalOpen(false)}
                className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingStudent}
                onClick={() => void handleDeleteStudentAccount()}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deletingStudent ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {supportOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => {
            setSupportOpen(false);
            setActiveSupportReplyThreadId(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Messages panel"
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-black text-slate-900">Messages to AJIX Admin</h3>
                <p className="text-xs text-slate-500 mt-0.5">Ask for help, send feedback, or report an issue.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSupportOpen(false);
                  setActiveSupportReplyThreadId(null);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <input
                  value={supportSubject}
                  onChange={(event) => setSupportSubject(event.target.value)}
                  placeholder="Message subject (for example: Booking issue)"
                  className="input-field text-xs"
                />
                <textarea
                  value={supportMessageDraft}
                  onChange={(event) => setSupportMessageDraft(event.target.value)}
                  rows={3}
                  placeholder="Write your message to admin"
                  className="input-field text-xs resize-none"
                />
                <button
                  type="button"
                  onClick={() => void submitSupportThread()}
                  className="px-3 py-2 rounded-lg text-xs font-semibold bg-violet-600 text-white hover:bg-violet-700"
                >
                  Send message
                </button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {supportLoading ? (
                  <p className="text-xs text-slate-500">Loading messages...</p>
                ) : visibleSupportThreads.length === 0 ? (
                  <p className="text-xs text-slate-500">No messages yet.</p>
                ) : (
                  visibleSupportThreads.map((thread) => (
                    <div key={thread.id} className="rounded-xl border border-slate-300 bg-white p-2">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-slate-800">{thread.subject}</p>
                      </div>
                      <div className="mt-1 space-y-0.5">
                        {thread.messages.map((message) => (
                          <p
                            key={message.id}
                            className={`text-[11px] leading-snug ${
                              message.senderRole === 'admin' ? 'text-violet-700' : 'text-slate-700'
                            }`}
                          >
                            <span className="font-semibold">
                              {message.senderRole === 'admin' ? 'Admin:' : 'You:'}
                            </span>{' '}
                            {message.content}
                          </p>
                        ))}
                      </div>
                      <div className="mt-1.5 border-t border-slate-200 pt-1.5">
                        <button
                          type="button"
                          data-support-reply-button
                          onClick={() =>
                            setActiveSupportReplyThreadId((previous) =>
                              previous === thread.id ? null : thread.id
                            )
                          }
                          className="text-[11px] font-semibold text-violet-700 hover:text-violet-900"
                        >
                          Reply
                        </button>
                        {activeSupportReplyThreadId === thread.id ? (
                          <div data-support-reply-area className="mt-2 flex gap-1.5">
                            <input
                              value={supportReplyDrafts[thread.id] || ''}
                              onChange={(event) =>
                                setSupportReplyDrafts((previous) => ({
                                  ...previous,
                                  [thread.id]: event.target.value,
                                }))
                              }
                              placeholder="Reply in this thread"
                              className="input-field text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => void submitSupportReply(thread.id)}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 text-white"
                            >
                              Send
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

    </header>
  );
}
