'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import AppLogo from '@/components/ui/AppLogo';
import BrandWordmark from '@/components/ui/BrandWordmark';
import { LayoutDashboard, Building2, Users, GraduationCap, Star, Flag, Settings, Bell, Search, ChevronLeft, ChevronRight, LogOut, TrendingUp, Menu, X, UserRound, MessageSquare, CreditCard } from 'lucide-react';

const SIDEBAR_REFRESH_INTERVAL_MS = 15000;
const ADMIN_SEEN_NOTIFICATIONS_KEY = 'ajix_admin_seen_notifications_v1';

const navGroups = [
  {
    id: 'nav-group-main',
    label: 'Main',
    items: [
      { id: 'nav-dashboard', icon: LayoutDashboard, label: 'Dashboard', href: '/admin-panel?section=dashboard' },
      { id: 'nav-listings', icon: Building2, label: 'Listings', href: '/admin-panel?section=listings' },
      { id: 'nav-agents', icon: Users, label: 'Agents', href: '/admin-panel?section=agents' },
      { id: 'nav-students', icon: UserRound, label: 'Students', href: '/admin-panel?section=students' },
      { id: 'nav-schools', icon: GraduationCap, label: 'Schools', href: '/admin-panel?section=schools' },
    ],
  },
  {
    id: 'nav-group-moderation',
    label: 'Moderation',
    items: [
      { id: 'nav-reviews', icon: Star, label: 'Reviews', href: '/admin-panel?section=listings&filter=reviewed' },
      { id: 'nav-flagged', icon: Flag, label: 'Flagged', href: '/admin-panel?section=listings&filter=flagged' },
      { id: 'nav-analytics', icon: TrendingUp, label: 'Analytics', href: '/admin-panel?section=analytics' },
    ],
  },
  {
    id: 'nav-group-system',
    label: 'System',
    items: [
      { id: 'nav-messages', icon: MessageSquare, label: 'Messages', href: '/admin-panel?section=messages' },
      { id: 'nav-settings', icon: Settings, label: 'Settings', href: '/admin-panel?section=settings' },
      { id: 'nav-monetization', icon: CreditCard, label: 'Monetization', href: '/admin-panel?section=monetization' },
    ],
  },
];

type SidebarDashboardPayload = {
  ok?: boolean;
  data?: {
    listings?: Array<{
      id?: string;
      name?: string;
      updatedAt?: string;
      submittedAt?: string;
      status?: 'active' | 'pending' | 'rejected' | 'draft' | 'booked' | 'halted';
      reviewCount?: number;
      flagged?: boolean;
      agentName?: string;
    }>;
    agents?: Array<{
      id?: string;
      name?: string;
      status?: 'active' | 'suspended' | 'pending';
      joinDate?: string;
      lastActivityAt?: string;
    }>;
    bookings?: Array<{
      id?: string;
      listingName?: string;
      studentName?: string;
      status?: 'pending' | 'accepted' | 'released' | 'rejected' | 'cancelled';
      createdAt?: string;
      updatedAt?: string;
    }>;
    studentOverview?: {
      totalAccounts?: number;
    };
  };
};

type SidebarSupportPayload = {
  ok?: boolean;
  data?: {
    threads?: Array<{
      id?: string;
      subject?: string;
      ownerRole?: 'student' | 'agent';
      ownerName?: string;
      updatedAt?: string;
      status?: 'open' | 'resolved';
    }>;
  };
};

type SidebarMonetizationPayload = {
  ok?: boolean;
  data?: {
    agentSubscriptions?: Array<{
      id?: string;
      agentId?: string;
      status?: 'active' | 'inactive';
      endsAt?: string | null;
      updatedAt?: string;
    }>;
    renewalRequests?: Array<{
      id?: string;
      agentId?: string;
      status?: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
      submittedAt?: string;
      updatedAt?: string;
      planLabel?: string;
    }>;
    studentAccessRequests?: Array<{
      id?: string;
      status?: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
      submittedAt?: string;
      updatedAt?: string;
      planLabel?: string;
      actorType?: 'student' | 'guest';
      studentEmail?: string;
      guestPhone?: string;
      guestName?: string;
    }>;
  };
};

type AdminNotificationItem = {
  key: string;
  title: string;
  preview: string;
  href: string;
  createdAt: string;
  kind:
    | 'message'
    | 'pending-listing'
    | 'pending-agent'
    | 'flagged'
    | 'pending-booking'
    | 'renewal-pending'
    | 'renewal-transaction'
    | 'subscription-due'
    | 'subscription-expired';
};

function parseIso(value: string | undefined): number {
  if (!value) {
    return 0;
  }
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>([]);
  const [seenNotificationKeys, setSeenNotificationKeys] = useState<string[]>([]);
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = searchParams.get('section') || 'dashboard';
  const filter = searchParams.get('filter') || '';
  const bellRef = useRef<HTMLDivElement | null>(null);

  const seenKeySet = useMemo(() => new Set(seenNotificationKeys), [seenNotificationKeys]);
  const unseenNotifications = useMemo(
    () => notifications.filter((item) => !seenKeySet.has(item.key)),
    [notifications, seenKeySet]
  );
  const bellCount = unseenNotifications.length;

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(ADMIN_SEEN_NOTIFICATIONS_KEY);
      if (!stored) {
        return;
      }
      const parsed = JSON.parse(stored) as string[];
      if (Array.isArray(parsed)) {
        setSeenNotificationKeys(parsed.filter((item) => typeof item === 'string'));
      }
    } catch {
      // ignore malformed seen notifications cache
    }
  }, []);

  const markNotificationSeen = (key: string) => {
    if (!key || seenKeySet.has(key)) {
      return;
    }
    setSeenNotificationKeys((previous) => {
      const next = previous.includes(key) ? previous : [...previous, key];
      try {
        window.localStorage.setItem(ADMIN_SEEN_NOTIFICATIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage write errors
      }
      return next;
    });
  };

  useEffect(() => {
    let mounted = true;

    const syncCounts = async () => {
      try {
        const [dashboardResponse, supportResponse, monetizationResponse] = await Promise.all([
          fetch('/api/admin/dashboard', {
            method: 'GET',
            cache: 'no-store',
          }),
          fetch('/api/admin/support', {
            method: 'GET',
            cache: 'no-store',
          }),
          fetch('/api/admin/monetization', {
            method: 'GET',
            cache: 'no-store',
          }),
        ]);

        if (
          dashboardResponse.status === 401 ||
          supportResponse.status === 401 ||
          monetizationResponse.status === 401
        ) {
          router.push('/admin-login');
          return;
        }

        if (!dashboardResponse.ok) {
          return;
        }

        const payload = (await dashboardResponse.json()) as SidebarDashboardPayload;
        if (!payload.ok || !payload.data) {
          return;
        }

        let resolvedSupportThreads: Array<{
          id?: string;
          subject?: string;
          ownerRole?: 'student' | 'agent';
          ownerName?: string;
          updatedAt?: string;
          status?: 'open' | 'resolved';
        }> = [];
        if (supportResponse.ok) {
          const supportPayload = (await supportResponse.json()) as SidebarSupportPayload;
          resolvedSupportThreads = Array.isArray(supportPayload.data?.threads)
            ? supportPayload.data.threads
            : [];
        }
        const monetizationPayload = monetizationResponse.ok
          ? ((await monetizationResponse.json()) as SidebarMonetizationPayload)
          : null;
        const agentSubscriptions = Array.isArray(monetizationPayload?.data?.agentSubscriptions)
          ? monetizationPayload?.data?.agentSubscriptions || []
          : [];
        const renewalRequests = Array.isArray(monetizationPayload?.data?.renewalRequests)
          ? monetizationPayload?.data?.renewalRequests || []
          : [];
        const studentAccessRequests = Array.isArray(monetizationPayload?.data?.studentAccessRequests)
          ? monetizationPayload?.data?.studentAccessRequests || []
          : [];

        const listings = Array.isArray(payload.data.listings) ? payload.data.listings : [];
        const agents = Array.isArray(payload.data.agents) ? payload.data.agents : [];
        const bookings = Array.isArray(payload.data.bookings) ? payload.data.bookings : [];
        const agentNameById = new Map<string, string>();
        agents.forEach((agent) => {
          if (agent.id) {
            agentNameById.set(agent.id, agent.name || agent.id);
          }
        });
        if (!mounted) {
          return;
        }

        const nextNotifications: AdminNotificationItem[] = [];
        const openMessageThreads = resolvedSupportThreads.filter((thread) => thread.status === 'open');

        openMessageThreads.forEach((thread) => {
          nextNotifications.push({
            key: `msg:${thread.id || 'unknown'}:${thread.updatedAt || ''}`,
            title: 'New message thread',
            preview: `${thread.ownerRole || 'user'}: ${thread.subject || 'No subject'}`,
            href: '/admin-panel?section=messages',
            createdAt: thread.updatedAt || new Date().toISOString(),
            kind: 'message',
          });
        });

        listings
          .filter((listing) => listing.status === 'pending')
          .forEach((listing) => {
            nextNotifications.push({
              key: `listing-pending:${listing.id || 'unknown'}:${listing.updatedAt || listing.submittedAt || ''}`,
              title: 'Pending hostel listing',
              preview: `${listing.name || 'Listing'} by ${listing.agentName || 'agent'}`,
              href: '/admin-panel?section=listings',
              createdAt: listing.updatedAt || listing.submittedAt || new Date().toISOString(),
              kind: 'pending-listing',
            });
          });

        agents
          .filter((agent) => agent.status === 'pending')
          .forEach((agent) => {
            nextNotifications.push({
              key: `agent-pending:${agent.id || 'unknown'}:${agent.lastActivityAt || agent.joinDate || ''}`,
              title: 'Pending agent verification',
              preview: `${agent.name || 'Agent'} is awaiting review`,
              href: '/admin-panel?section=agents',
              createdAt: agent.lastActivityAt || agent.joinDate || new Date().toISOString(),
              kind: 'pending-agent',
            });
          });

        listings
          .filter((listing) => Boolean(listing.flagged))
          .forEach((listing) => {
            nextNotifications.push({
              key: `listing-flagged:${listing.id || 'unknown'}:${listing.updatedAt || ''}`,
              title: 'Flagged listing',
              preview: listing.name || 'Flagged hostel listing',
              href: '/admin-panel?section=listings&filter=flagged',
              createdAt: listing.updatedAt || new Date().toISOString(),
              kind: 'flagged',
            });
          });

        bookings
          .filter((booking) => booking.status === 'pending')
          .forEach((booking) => {
            nextNotifications.push({
              key: `booking-pending:${booking.id || 'unknown'}:${booking.updatedAt || booking.createdAt || ''}`,
              title: 'Pending booking request',
              preview: `${booking.studentName || 'Student'} for ${booking.listingName || 'hostel'}`,
              href: '/admin-panel?section=students',
              createdAt: booking.updatedAt || booking.createdAt || new Date().toISOString(),
              kind: 'pending-booking',
            });
          });

        renewalRequests
          .filter((request) => request.status === 'pending')
          .forEach((request) => {
            nextNotifications.push({
              key: `renewal-pending:${request.id || 'unknown'}:${request.updatedAt || request.submittedAt || ''}`,
              title: 'Pending subscription renewal',
              preview: request.planLabel || 'Agent renewal request awaiting review',
              href: '/admin-panel?section=monetization',
              createdAt: request.updatedAt || request.submittedAt || new Date().toISOString(),
              kind: 'renewal-pending',
            });
          });
        renewalRequests
          .filter((request) => request.status === 'transaction_submitted')
          .forEach((request) => {
            nextNotifications.push({
              key: `renewal-transaction:${request.id || 'unknown'}:${request.updatedAt || ''}`,
              title: 'Subscription transaction submitted',
              preview: request.planLabel || 'Transaction details awaiting activation',
              href: '/admin-panel?section=monetization',
              createdAt: request.updatedAt || new Date().toISOString(),
              kind: 'renewal-transaction',
            });
          });

        studentAccessRequests
          .filter((request) => request.status === 'pending')
          .forEach((request) => {
            const requester =
              request.actorType === 'student'
                ? request.studentEmail || 'Student'
                : request.guestName || request.guestPhone || 'Guest';
            nextNotifications.push({
              key: `student-request-pending:${request.id || 'unknown'}:${request.updatedAt || request.submittedAt || ''}`,
              title: 'Pending student access request',
              preview: `${requester} | ${request.planLabel || 'Access request'}`,
              href: '/admin-panel?section=monetization',
              createdAt: request.updatedAt || request.submittedAt || new Date().toISOString(),
              kind: 'renewal-pending',
            });
          });

        studentAccessRequests
          .filter((request) => request.status === 'transaction_submitted')
          .forEach((request) => {
            const requester =
              request.actorType === 'student'
                ? request.studentEmail || 'Student'
                : request.guestName || request.guestPhone || 'Guest';
            nextNotifications.push({
              key: `student-request-transaction:${request.id || 'unknown'}:${request.updatedAt || ''}`,
              title: 'Student transaction submitted',
              preview: `${requester} | ${request.planLabel || 'Transaction details'}`,
              href: '/admin-panel?section=monetization',
              createdAt: request.updatedAt || new Date().toISOString(),
              kind: 'renewal-transaction',
            });
          });

        agentSubscriptions.forEach((entry) => {
          const agentLabel = entry.agentId ? agentNameById.get(entry.agentId) || entry.agentId : 'Agent';
          const endsAt = entry.endsAt ? new Date(entry.endsAt).getTime() : Number.NaN;
          if (entry.status === 'active' && Number.isFinite(endsAt)) {
            const msLeft = endsAt - Date.now();
            const daysLeft = Math.ceil(msLeft / (24 * 60 * 60 * 1000));
            if (msLeft <= 0) {
              nextNotifications.push({
                key: `subscription-expired:${entry.id || entry.agentId || 'unknown'}:${entry.updatedAt || entry.endsAt || ''}`,
                title: 'Subscription expired',
                preview: `${agentLabel} has expired subscription`,
                href: '/admin-panel?section=monetization',
                createdAt: entry.updatedAt || entry.endsAt || new Date().toISOString(),
                kind: 'subscription-expired',
              });
            } else if (daysLeft <= 7) {
              nextNotifications.push({
                key: `subscription-due:${entry.id || entry.agentId || 'unknown'}:${entry.updatedAt || entry.endsAt || ''}`,
                title: 'Subscription due soon',
                preview: `${agentLabel} expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`,
                href: '/admin-panel?section=monetization',
                createdAt: entry.updatedAt || entry.endsAt || new Date().toISOString(),
                kind: 'subscription-due',
              });
            }
          }
          if (entry.status === 'inactive') {
            nextNotifications.push({
              key: `subscription-paused:${entry.id || entry.agentId || 'unknown'}:${entry.updatedAt || ''}`,
              title: 'Subscription paused',
              preview: `${agentLabel} subscription is inactive`,
              href: '/admin-panel?section=monetization',
              createdAt: entry.updatedAt || new Date().toISOString(),
              kind: 'subscription-expired',
            });
          }
        });

        nextNotifications.sort((a, b) => parseIso(b.createdAt) - parseIso(a.createdAt));
        setNotifications(nextNotifications);
      } catch {
        // Ignore temporary sidebar count sync errors.
      }
    };

    void syncCounts();
    const intervalId = window.setInterval(syncCounts, SIDEBAR_REFRESH_INTERVAL_MS);
    const onFocus = () => {
      void syncCounts();
    };

    window.addEventListener('focus', onFocus);
    return () => {
      mounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [router]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!bellOpen) {
        return;
      }
      const target = event.target as Node | null;
      if (!target) {
        return;
      }
      if (bellRef.current?.contains(target)) {
        return;
      }
      setBellOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [bellOpen]);

  useEffect(() => {
    setBellOpen(false);
  }, [section, filter]);

  useEffect(() => {
    const kindsToMark = new Set<AdminNotificationItem['kind']>();
    if (section === 'messages') {
      kindsToMark.add('message');
    }
    if (section === 'listings') {
      kindsToMark.add('pending-listing');
      kindsToMark.add('flagged');
    }
    if (section === 'agents') {
      kindsToMark.add('pending-agent');
    }
    if (section === 'students') {
      kindsToMark.add('pending-booking');
    }
    if (section === 'monetization') {
      kindsToMark.add('renewal-pending');
      kindsToMark.add('renewal-transaction');
      kindsToMark.add('subscription-due');
      kindsToMark.add('subscription-expired');
    }
    if (kindsToMark.size === 0) {
      return;
    }
    const keys = notifications
      .filter((item) => kindsToMark.has(item.kind))
      .map((item) => item.key)
      .filter((key) => !seenKeySet.has(key));
    if (keys.length === 0) {
      return;
    }
    setSeenNotificationKeys((previous) => {
      const next = [...previous, ...keys.filter((key) => !previous.includes(key))];
      try {
        window.localStorage.setItem(ADMIN_SEEN_NOTIFICATIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage write errors
      }
      return next;
    });
  }, [section, notifications, seenKeySet]);

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
    } finally {
      router.push('/admin-login');
      router.refresh();
    }
  };

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed lg:relative inset-y-0 left-0 z-50 flex flex-col bg-white border-r border-slate-100 shadow-sm
          transition-all duration-300 ease-in-out
          ${collapsed ? 'w-16' : 'w-60'}
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Logo */}
        <div className={`flex items-center h-16 px-3 border-b border-slate-100 flex-shrink-0 ${collapsed ? 'justify-between' : 'justify-between'}`}>
          {!collapsed && (
            <div className="flex items-center gap-2">
              <AppLogo size={30} />
              <div className="flex flex-col leading-none">
                <BrandWordmark
                  titleClassName="text-slate-900"
                  xClassName="text-gradient"
                  subtitle=""
                />
                <span className="mt-1.5 ml-[1px] text-[0.62rem] font-semibold text-violet-600 tracking-wide">ADMIN</span>
              </div>
            </div>
          )}
          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="p-1 rounded-lg hover:bg-slate-100 transition-colors"
              title="Expand sidebar"
            >
              <AppLogo size={28} />
            </button>
          )}
          {!collapsed && (
            <button
              onClick={() => setCollapsed(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
          )}
          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              title="Expand sidebar"
            >
              <ChevronRight size={16} />
            </button>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-4 px-2">
          {navGroups.map((group) => (
            <div key={group.id} className="mb-4">
              {!collapsed && (
                <div className="px-3 mb-1.5 text-xs font-bold text-slate-400 uppercase tracking-wider">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`sidebar-item mb-0.5 relative ${
                    (item.id === 'nav-dashboard' && section === 'dashboard') ||
                    (item.id === 'nav-listings' && section === 'listings' && !filter) ||
                    (item.id === 'nav-agents' && section === 'agents') ||
                    (item.id === 'nav-students' && section === 'students') ||
                    (item.id === 'nav-monetization' && section === 'monetization') ||
                    (item.id === 'nav-schools' && section === 'schools') ||
                    (item.id === 'nav-reviews' && section === 'listings' && filter === 'reviewed') ||
                    (item.id === 'nav-flagged' && section === 'listings' && filter === 'flagged') ||
                    (item.id === 'nav-analytics' && section === 'analytics') ||
                    (item.id === 'nav-messages' && section === 'messages') ||
                    (item.id === 'nav-settings' && section === 'settings')
                      ? 'sidebar-item-active'
                      : 'sidebar-item-inactive'
                  } ${collapsed ? 'justify-center px-0' : ''}`}
                  title={collapsed ? item.label : undefined}
                >
                  <item.icon size={18} className="flex-shrink-0" />
                  {!collapsed && (
                    <>
                      <span className="flex-1">{item.label}</span>
                    </>
                  )}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        {/* Bottom */}
        <div className="border-t border-slate-100 p-3 flex-shrink-0">
          {!collapsed ? (
            <div className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 transition-colors">
              <div className="w-8 h-8 gradient-primary rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                KA
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-slate-800 truncate">Kofi Agyeman</div>
                <div className="text-xs text-slate-500 truncate">Super Admin</div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors flex-shrink-0"
                title="Sign out"
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <div className="flex justify-center">
              <button
                onClick={() => setCollapsed(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="h-16 bg-white border-b border-slate-100 flex items-center gap-4 px-4 sm:px-6 flex-shrink-0">
          <button
            onClick={() => setMobileOpen(true)}
            className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
          >
            <Menu size={18} />
          </button>

          <div className="flex-1 relative max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search listings, agents..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-transparent transition-all"
            />
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <Link
              href="/homepage"
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-700 bg-violet-50 rounded-lg hover:bg-violet-100 transition-colors"
            >
              Back to Site
            </Link>
            <div ref={bellRef} className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((previous) => !previous)}
                className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
                aria-label="Open notifications"
                title="Open notifications"
              >
                <Bell size={18} />
                {bellCount > 0 ? (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                    {bellCount > 99 ? '99+' : bellCount}
                  </span>
                ) : null}
              </button>
              {bellOpen ? (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-800">Notifications</p>
                    <p className="text-[11px] text-slate-500">{bellCount} new</p>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-3 py-3 text-xs text-slate-500">No notifications right now.</p>
                    ) : (
                      notifications.slice(0, 12).map((item) => {
                        const unseen = !seenKeySet.has(item.key);
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              markNotificationSeen(item.key);
                              setBellOpen(false);
                              router.push(item.href);
                            }}
                            className={`w-full text-left px-3 py-2 border-b last:border-b-0 border-slate-100 hover:bg-slate-50 ${
                              unseen ? 'bg-violet-50/40' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-800">{item.title}</p>
                              {unseen ? (
                                <span className="mt-0.5 w-2 h-2 rounded-full bg-violet-600 flex-shrink-0" />
                              ) : null}
                            </div>
                            <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{item.preview}</p>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : null}
            </div>
            <div className="w-8 h-8 gradient-primary rounded-full flex items-center justify-center text-white text-xs font-bold">
              KA
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-screen-2xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
