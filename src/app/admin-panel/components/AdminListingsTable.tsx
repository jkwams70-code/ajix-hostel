'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Flag,
  PauseCircle,
  PlayCircle,
  Search,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { getRoomAvailability } from '@/lib/roomAvailability';
import type { AdminListing, ListingStatus } from './types';

type Props = {
  listings: AdminListing[];
  loading: boolean;
  onSetStatus: (id: string, status: ListingStatus, reason?: string) => Promise<boolean>;
  onToggleFlag: (id: string, flagged: boolean) => Promise<boolean>;
  initialViewFilter?: 'flagged' | 'reviewed' | null;
};

const statusBadge: Record<ListingStatus, string> = {
  active: 'badge-active',
  pending: 'badge-pending',
  rejected: 'badge-rejected',
  draft: 'badge-draft',
  booked: 'badge-booked',
  halted: 'bg-slate-700 text-white border border-slate-700',
};

const statusLabel: Record<ListingStatus, string> = {
  active: 'Active',
  pending: 'Pending',
  rejected: 'Rejected',
  draft: 'Draft',
  booked: 'Fully Booked',
  halted: 'Halted',
};

type SortColumn = 'name' | 'school' | 'agent' | 'price' | 'available' | 'status' | 'submittedAt';
type ConfirmActionKind = 'halt' | 'lift' | 'reject';

type ConfirmActionState = {
  kind: ConfirmActionKind;
  listing: AdminListing;
};

const HALT_REASON_OTHER = '__other__';
const HALT_REASON_OPTIONS = [
  'Unverified or misleading details',
  'Policy or safety concern',
  'Duplicate listing',
  'Incorrect pricing or room information',
  'Agent requested temporary pause',
  HALT_REASON_OTHER,
] as const;

function parsePrice(value: string): number {
  const numeric = Number.parseInt(value.replace(/[^\d]/g, ''), 10);
  return Number.isFinite(numeric) ? numeric : 0;
}

function formatDate(dateText: string): string {
  const parsed = new Date(dateText);
  if (Number.isNaN(parsed.getTime())) {
    return '-';
  }
  return parsed.toLocaleDateString('en-GB');
}

export default function AdminListingsTable({
  listings,
  loading,
  onSetStatus,
  onToggleFlag,
  initialViewFilter = null,
}: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ListingStatus | 'all' | 'homepage' | 'flagged' | 'reviewed'>('homepage');
  const [sortCol, setSortCol] = useState<SortColumn>('submittedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [actioning, setActioning] = useState<string | null>(null);
  const [detailListing, setDetailListing] = useState<AdminListing | null>(null);
  const [detailAgent, setDetailAgent] = useState<{
    id: string;
    name: string;
    email: string;
    phone: string;
    whatsapp: string;
    schools: string[];
    listings: number;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [haltReason, setHaltReason] = useState<string>(HALT_REASON_OPTIONS[0]);
  const [customHaltReason, setCustomHaltReason] = useState('');
  const perPage = 8;

  useEffect(() => {
    if (initialViewFilter === 'flagged') {
      setStatusFilter('flagged');
      setPage(1);
      return;
    }
    if (initialViewFilter === 'reviewed') {
      setStatusFilter('reviewed');
      setPage(1);
      return;
    }
    setStatusFilter('homepage');
    setPage(1);
  }, [initialViewFilter]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return listings.filter((listing) => {
      const matchSearch =
        !query ||
        listing.name.toLowerCase().includes(query) ||
        listing.agentName.toLowerCase().includes(query) ||
        listing.school.toLowerCase().includes(query) ||
        listing.location.toLowerCase().includes(query);
      const matchStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'flagged'
            ? listing.flagged
            : statusFilter === 'reviewed'
              ? listing.reviewCount > 0
          : statusFilter === 'homepage'
            ? listing.status === 'active' || listing.status === 'booked'
            : listing.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [listings, search, statusFilter]);

  const sorted = useMemo(() => {
    const items = [...filtered];
    items.sort((a, b) => {
      let left: string | number = '';
      let right: string | number = '';

      switch (sortCol) {
        case 'name':
          left = a.name.toLowerCase();
          right = b.name.toLowerCase();
          break;
        case 'school':
          left = a.school.toLowerCase();
          right = b.school.toLowerCase();
          break;
        case 'agent':
          left = a.agentName.toLowerCase();
          right = b.agentName.toLowerCase();
          break;
        case 'price':
          left = parsePrice(a.price);
          right = parsePrice(b.price);
          break;
        case 'available':
          left = a.available;
          right = b.available;
          break;
        case 'status':
          left = a.status;
          right = b.status;
          break;
        case 'submittedAt':
        default:
          left = new Date(a.submittedAt).getTime();
          right = new Date(b.submittedAt).getTime();
      }

      if (left < right) {
        return sortDir === 'asc' ? -1 : 1;
      }
      if (left > right) {
        return sortDir === 'asc' ? 1 : -1;
      }
      return 0;
    });
    return items;
  }, [filtered, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / perPage));
  const currentPage = Math.min(page, totalPages);
  const paginated = sorted.slice((currentPage - 1) * perPage, currentPage * perPage);

  const runAction = async (
    actionKey: string,
    run: () => Promise<boolean>,
    successMessage: string,
    failureMessage: string
  ) => {
    setActioning(actionKey);
    const ok = await run();
    if (ok) {
      toast.success(successMessage);
    } else {
      toast.error(failureMessage);
    }
    setActioning(null);
  };

  const approvePending = (id: string) =>
    runAction(
      `approve-${id}`,
      () => onSetStatus(id, 'active'),
      'Listing approved and published',
      'Unable to approve listing'
    );

  const toggleFlag = (listing: AdminListing) =>
    runAction(
      `flag-${listing.id}`,
      () => onToggleFlag(listing.id, !listing.flagged),
      listing.flagged ? 'Listing unflagged' : 'Listing flagged for review',
      'Unable to update listing flag'
    );

  const confirmActionKey = useMemo(() => {
    if (!confirmAction) {
      return null;
    }
    return `${confirmAction.kind}-${confirmAction.listing.id}`;
  }, [confirmAction]);

  const executeConfirmedAction = async () => {
    if (!confirmAction) {
      return;
    }

    const { listing, kind } = confirmAction;

    if (kind === 'halt') {
      const normalizedReason =
        haltReason === HALT_REASON_OTHER ? customHaltReason.trim() : haltReason.trim();
      if (!normalizedReason) {
        toast.error('Please select or enter a halt reason');
        return;
      }
      await runAction(
        `halt-${listing.id}`,
        () => onSetStatus(listing.id, 'halted', normalizedReason),
        'Listing halted and hidden from homepage',
        'Unable to halt listing'
      );
      setConfirmAction(null);
      setHaltReason(HALT_REASON_OPTIONS[0]);
      setCustomHaltReason('');
      return;
    }

    if (kind === 'lift') {
      await runAction(
        `lift-${listing.id}`,
        () => onSetStatus(listing.id, listing.available <= 0 ? 'booked' : 'active'),
        'Halt lifted, listing restored',
        'Unable to lift halt'
      );
      setConfirmAction(null);
      setHaltReason(HALT_REASON_OPTIONS[0]);
      setCustomHaltReason('');
      return;
    }

    await runAction(
      `reject-${listing.id}`,
      () => onSetStatus(listing.id, 'rejected'),
      'Listing rejected',
      'Unable to reject listing'
    );
    setConfirmAction(null);
    setHaltReason(HALT_REASON_OPTIONS[0]);
    setCustomHaltReason('');
  };

  const openConfirmAction = (kind: ConfirmActionKind, listing: AdminListing) => {
    setConfirmAction({ kind, listing });
    if (kind === 'halt') {
      setHaltReason(HALT_REASON_OPTIONS[0]);
      setCustomHaltReason('');
    }
  };

  const SortIcon = ({ col }: { col: SortColumn }) => (
    <span className="ml-1 inline-flex flex-col gap-0">
      <ChevronUp size={10} className={sortCol === col && sortDir === 'asc' ? 'text-violet-600' : 'text-slate-300'} />
      <ChevronDown size={10} className={sortCol === col && sortDir === 'desc' ? 'text-violet-600' : 'text-slate-300'} />
    </span>
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">Hostel Listings</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {sorted.length} total · {listings.filter((listing) => listing.status === 'pending').length} pending review
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search listings..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 w-44 bg-slate-50"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as ListingStatus | 'all' | 'homepage');
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 bg-slate-50 text-slate-700 font-semibold"
          >
            <option value="homepage">Homepage Live</option>
            <option value="all">All Status</option>
            <option value="flagged">Flagged</option>
            <option value="reviewed">Reviewed</option>
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="booked">Fully Booked</option>
            <option value="halted">Halted</option>
            <option value="rejected">Rejected</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              <TableHeading
                label="Hostel"
                column="name"
                onSort={setSortCol}
                onDir={setSortDir}
                sortCol={sortCol}
                sortDir={sortDir}
                icon={<SortIcon col="name" />}
              />
              <TableHeading
                label="School"
                column="school"
                onSort={setSortCol}
                onDir={setSortDir}
                sortCol={sortCol}
                sortDir={sortDir}
                icon={<SortIcon col="school" />}
              />
              <TableHeading
                label="Agent"
                column="agent"
                onSort={setSortCol}
                onDir={setSortDir}
                sortCol={sortCol}
                sortDir={sortDir}
                icon={<SortIcon col="agent" />}
              />
              <TableHeading
                label="Price"
                column="price"
                onSort={setSortCol}
                onDir={setSortDir}
                sortCol={sortCol}
                sortDir={sortDir}
                icon={<SortIcon col="price" />}
              />
              <TableHeading
                label="Rooms"
                column="available"
                onSort={setSortCol}
                onDir={setSortDir}
                sortCol={sortCol}
                sortDir={sortDir}
                icon={<SortIcon col="available" />}
              />
              <TableHeading
                label="Status"
                column="status"
                onSort={setSortCol}
                onDir={setSortDir}
                sortCol={sortCol}
                sortDir={sortDir}
                icon={<SortIcon col="status" />}
              />
              <TableHeading
                label="Submitted"
                column="submittedAt"
                onSort={setSortCol}
                onDir={setSortDir}
                sortCol={sortCol}
                sortDir={sortDir}
                icon={<SortIcon col="submittedAt" />}
              />
              <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                  Loading listings...
                </td>
              </tr>
            ) : paginated.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center">
                  <div className="flex flex-col items-center gap-2 text-slate-400">
                    <Building2 size={32} className="text-slate-300" />
                    <p className="text-sm font-semibold">No listings match your filters</p>
                    <p className="text-xs">Try adjusting your search or status filter</p>
                  </div>
                </td>
              </tr>
            ) : (
              paginated.map((listing, index) => (
                <tr
                  key={listing.id}
                  className={`border-b border-slate-50 hover:bg-violet-50/30 transition-colors ${
                    index % 2 === 0 ? 'bg-white' : 'bg-slate-50/30'
                  }`}
                >
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setDetailListing(listing)}
                      className="font-semibold text-slate-900 text-xs whitespace-nowrap hover:text-violet-700 underline decoration-transparent hover:decoration-violet-500"
                      title="Open hostel details"
                    >
                      {listing.name}
                    </button>
                    {listing.rating !== null ? (
                      <div className="text-xs text-amber-600 font-medium">★ {listing.rating}</div>
                    ) : (
                      <div className="text-xs text-slate-400">No ratings yet</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                      {listing.school}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const agentListings = listings.filter((item) => item.agentId === listing.agentId);
                          const schools = Array.from(new Set(agentListings.map((item) => item.school)));
                          setDetailAgent({
                            id: listing.agentId,
                            name: listing.agentName,
                            email: listing.agentEmail,
                            phone: listing.agentPhone,
                            whatsapp: listing.agentWhatsApp,
                            schools,
                            listings: agentListings.length,
                          });
                        }}
                        className="text-xs font-semibold text-slate-800 hover:text-violet-700 underline decoration-transparent hover:decoration-violet-500"
                        title="Open agent profile"
                      >
                        {listing.agentName}
                      </button>
                      {listing.verified ? (
                        <BadgeCheck size={13} className="text-violet-600" />
                      ) : (
                        <AlertTriangle size={13} className="text-amber-500" />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-bold text-slate-900 tabular-nums">{listing.price}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                    {(() => {
                      const availability = getRoomAvailability(listing.available, listing.totalRooms);
                      return (
                        <div className="leading-tight">
                          <div>
                            <span className={availability.availableRooms === 0 ? 'text-red-600 font-bold' : ''}>
                              Left: {availability.availableRooms}
                            </span>
                            <span className="text-slate-400">/{availability.totalRooms}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">Booked: {availability.bookedRooms}</div>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${statusBadge[listing.status]}`}>
                      {listing.status === 'halted' ? (
                        <span className="inline-flex items-center gap-1">
                          <PauseCircle size={11} /> {statusLabel[listing.status]}
                        </span>
                      ) : (
                        statusLabel[listing.status]
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(listing.submittedAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {listing.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => approvePending(listing.id)}
                            disabled={actioning === `approve-${listing.id}`}
                            title="Approve listing"
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openConfirmAction('reject', listing)}
                            disabled={actioning === `reject-${listing.id}`}
                            title="Reject listing"
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
                          >
                            <XCircle size={15} />
                          </button>
                        </>
                      )}
                      {listing.status === 'active' || listing.status === 'booked' ? (
                        <button
                          type="button"
                          onClick={() => openConfirmAction('halt', listing)}
                          disabled={actioning === `halt-${listing.id}`}
                          title="Halt listing"
                          className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50"
                        >
                          <PauseCircle size={15} />
                        </button>
                      ) : null}
                      {listing.status === 'halted' ? (
                        <button
                          type="button"
                          onClick={() => openConfirmAction('lift', listing)}
                          disabled={actioning === `lift-${listing.id}`}
                          title="Reopen listing"
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                        >
                          <PlayCircle size={15} />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        title="Flag listing"
                        onClick={() => toggleFlag(listing)}
                        disabled={actioning === `flag-${listing.id}`}
                        className={`p-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                          listing.flagged
                            ? 'text-red-600 bg-red-50 hover:bg-red-100'
                            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                        }`}
                      >
                        <Flag size={15} />
                      </button>
                      <button
                        type="button"
                        title="View details"
                        onClick={() => setDetailListing(listing)}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                      >
                        <Eye size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between">
        <span className="text-xs text-slate-500">
          Showing {sorted.length === 0 ? 0 : (currentPage - 1) * perPage + 1}-
          {Math.min(currentPage * perPage, sorted.length)} of {sorted.length}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            disabled={currentPage === 1}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Prev
          </button>
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
            <button
              type="button"
              key={`page-${pageNumber}`}
              onClick={() => setPage(pageNumber)}
              className={`w-7 h-7 text-xs font-bold rounded-lg transition-colors ${
                currentPage === pageNumber
                  ? 'gradient-primary text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {pageNumber}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            disabled={currentPage === totalPages}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
      </div>

      {detailListing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-100 shadow-xl">
            <div className="p-5 border-b border-slate-100 flex items-start justify-between">
              <div>
                <h4 className="font-display text-lg font-bold text-slate-900">{detailListing.name}</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {detailListing.school} · {detailListing.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailListing(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm text-slate-700">
              <p><span className="font-semibold">Agent:</span> {detailListing.agentName} ({detailListing.agentEmail})</p>
              <p><span className="font-semibold">Contact:</span> {detailListing.agentPhone}</p>
              <p><span className="font-semibold">Price:</span> {detailListing.price} {detailListing.period}</p>
              <p><span className="font-semibold">Room Types:</span> {detailListing.roomTypes.join(', ')}</p>
              <p><span className="font-semibold">Amenities:</span> {detailListing.amenities.join(', ') || '-'}</p>
              <p><span className="font-semibold">Distance:</span> {detailListing.distance}</p>
            </div>
          </div>
        </div>
      )}

      {detailAgent && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-100 shadow-xl">
            <div className="p-5 border-b border-slate-100 flex items-start justify-between">
              <div>
                <h4 className="font-display text-lg font-bold text-slate-900">{detailAgent.name}</h4>
                <p className="text-xs text-slate-500 mt-0.5">{detailAgent.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailAgent(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm text-slate-700">
              <p><span className="font-semibold">Email:</span> {detailAgent.email}</p>
              <p><span className="font-semibold">Phone:</span> {detailAgent.phone}</p>
              <p><span className="font-semibold">WhatsApp:</span> {detailAgent.whatsapp}</p>
              <p><span className="font-semibold">Schools:</span> {detailAgent.schools.join(', ') || '-'}</p>
              <p><span className="font-semibold">Listings:</span> {detailAgent.listings}</p>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div
          className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => {
            if (actioning === confirmActionKey) {
              return;
            }
            setConfirmAction(null);
            setHaltReason(HALT_REASON_OPTIONS[0]);
            setCustomHaltReason('');
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm moderation action"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h4 className="font-display text-lg font-bold text-slate-900">
                {confirmAction.kind === 'halt'
                  ? 'Halt Listing'
                  : confirmAction.kind === 'lift'
                    ? 'Reopen Listing'
                    : 'Reject Listing'}
              </h4>
              <p className="text-sm text-slate-600 mt-1">
                {confirmAction.kind === 'halt'
                  ? `This will hide ${confirmAction.listing.name} from homepage immediately. The agent can still edit, but students will not see it until you reopen it.`
                  : confirmAction.kind === 'lift'
                    ? `This will restore ${confirmAction.listing.name} to homepage visibility and remove the halted notice from the agent view.`
                    : `This will reject ${confirmAction.listing.name} and remove it from homepage visibility.`}
              </p>
            </div>
            {confirmAction.kind === 'halt' && (
              <div className="px-5 pt-4 pb-1 space-y-3">
                <label className="text-xs font-semibold text-slate-700">Reason for halt</label>
                <select
                  value={haltReason}
                  onChange={(event) => setHaltReason(event.target.value)}
                  className="w-full input-field"
                >
                  {HALT_REASON_OPTIONS.map((option) => (
                    <option key={`halt-reason-${option}`} value={option}>
                      {option === HALT_REASON_OTHER ? 'Other (write custom reason)' : option}
                    </option>
                  ))}
                </select>
                {haltReason === HALT_REASON_OTHER && (
                  <textarea
                    value={customHaltReason}
                    onChange={(event) => setCustomHaltReason(event.target.value)}
                    rows={3}
                    placeholder="Write custom reason"
                    className="w-full input-field resize-none"
                  />
                )}
              </div>
            )}
            <div className="px-5 py-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmAction(null);
                  setHaltReason(HALT_REASON_OPTIONS[0]);
                  setCustomHaltReason('');
                }}
                disabled={actioning === confirmActionKey}
                className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedAction()}
                disabled={actioning === confirmActionKey}
                className={`px-4 py-2 text-sm font-semibold rounded-xl text-white transition-colors disabled:opacity-60 ${
                  confirmAction.kind === 'halt' || confirmAction.kind === 'reject'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {actioning === confirmActionKey
                  ? 'Applying...'
                  : confirmAction.kind === 'halt'
                    ? 'Okay, Halt Listing'
                    : confirmAction.kind === 'lift'
                      ? 'Okay, Reopen'
                      : 'Yes, Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TableHeading({
  label,
  column,
  icon,
  sortCol,
  sortDir,
  onSort,
  onDir,
}: {
  label: string;
  column: SortColumn;
  icon: React.ReactNode;
  sortCol: SortColumn;
  sortDir: 'asc' | 'desc';
  onSort: (column: SortColumn) => void;
  onDir: (direction: 'asc' | 'desc') => void;
}) {
  return (
    <th
      className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap cursor-pointer hover:text-slate-700 select-none"
      onClick={() => {
        if (sortCol === column) {
          onDir(sortDir === 'asc' ? 'desc' : 'asc');
          return;
        }
        onSort(column);
        onDir('asc');
      }}
    >
      {label} {icon}
    </th>
  );
}
