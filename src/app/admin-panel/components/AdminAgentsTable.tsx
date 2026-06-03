'use client';
import React, { useMemo, useState } from 'react';
import { AlertTriangle, BadgeCheck, Eye, PauseCircle, PlayCircle, Search, Shield, UserCheck, UserX } from 'lucide-react';
import { toast } from 'sonner';
import type { AdminAgent, AgentStatus } from './types';

type AgentSubscriptionState = {
  status: 'active' | 'inactive';
  endsAt: string | null;
  source: 'default' | 'manual' | 'trial' | 'subscription';
  tier: 'Free' | 'Pro' | 'Plus' | 'Elite';
};

type Props = {
  agents: AdminAgent[];
  loading: boolean;
  onVerify: (id: string, verified: boolean) => Promise<boolean>;
  onSetStatus: (id: string, status: AgentStatus) => Promise<boolean>;
  subscriptionStateByAgentId: Record<string, AgentSubscriptionState | undefined>;
  onSetSubscriptionStatus: (id: string, status: 'active' | 'inactive') => Promise<boolean>;
};

const statusStyle: Record<AgentStatus, string> = {
  active: 'badge-active',
  suspended: 'badge-rejected',
  pending: 'badge-pending',
};

function formatDate(dateText: string): string {
  const parsed = new Date(dateText);
  if (Number.isNaN(parsed.getTime())) {
    return '-';
  }
  return parsed.toLocaleDateString('en-GB');
}

export default function AdminAgentsTable({
  agents,
  loading,
  onVerify,
  onSetStatus,
  subscriptionStateByAgentId,
  onSetSubscriptionStatus,
}: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AgentStatus | 'all'>('all');
  const [actioning, setActioning] = useState<string | null>(null);
  const [detailAgent, setDetailAgent] = useState<AdminAgent | null>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return agents.filter((agent) => {
      const matchSearch =
        !query ||
        agent.name.toLowerCase().includes(query) ||
        agent.email.toLowerCase().includes(query) ||
        agent.phone.toLowerCase().includes(query);
      const matchStatus = statusFilter === 'all' || agent.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [agents, search, statusFilter]);

  const runAction = async (
    actionKey: string,
    run: () => Promise<boolean>,
    successMessage: string,
    failureMessage: string
  ) => {
    setActioning(actionKey);
    const ok = await run();
    setActioning(null);

    if (ok) {
      toast.success(successMessage);
    } else {
      toast.error(failureMessage);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">Registered Agents</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {filtered.length} agents · {agents.filter((agent) => !agent.verified).length} awaiting verification
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search agents..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 w-44 bg-slate-50"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as AgentStatus | 'all')}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 bg-slate-50 text-slate-700 font-semibold"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              {['Agent', 'Contact', 'Schools', 'Listings', 'Avg Rating', 'Verified', 'Status', 'Joined', 'Actions'].map((heading) => (
                <th key={`agent-header-${heading}`} className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                  Loading agents...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                  No agents match the current filters.
                </td>
              </tr>
            ) : (
              filtered.map((agent, index) => (
                <tr
                  key={agent.id}
                  className={`border-b border-slate-50 hover:bg-violet-50/30 transition-colors ${
                    index % 2 === 0 ? 'bg-white' : 'bg-slate-50/20'
                  }`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 gradient-primary rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                        {agent.name.charAt(0)}
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => setDetailAgent(agent)}
                          className="text-xs font-bold text-slate-900 hover:text-violet-700 underline decoration-transparent hover:decoration-violet-500"
                          title="Open agent profile"
                        >
                          {agent.name}
                        </button>
                        <div className="text-xs text-slate-400">{agent.id}</div>
                        <div className="mt-0.5">
                          {(() => {
                            const subscription = subscriptionStateByAgentId[agent.id];
                            const subscribed = subscription ? subscription.status === 'active' : true;
                            return (
                              <div className="flex flex-wrap items-center gap-1">
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    subscribed
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-red-100 text-red-700'
                                  }`}
                                >
                                  {subscribed ? 'Subscribed' : 'Subscription Paused'}
                                </span>
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-violet-100 text-violet-700">
                                  Tier: {subscription?.tier || 'Free'}
                                </span>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs text-slate-700 font-medium">{agent.email}</div>
                    <div className="text-xs text-slate-400">{agent.phone}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {agent.schools.map((school) => (
                        <span key={`${agent.id}-school-${school}`} className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-semibold">
                          {school}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-bold text-slate-900 tabular-nums">{agent.listings}</td>
                  <td className="px-4 py-3">
                    {agent.avgRating !== null ? (
                      <span className={`text-xs font-bold ${agent.avgRating < 3 ? 'text-red-600' : 'text-amber-600'}`}>
                        ★ {agent.avgRating}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">No reviews</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {agent.verified ? (
                      <BadgeCheck size={18} className="text-violet-600" />
                    ) : (
                      <AlertTriangle size={18} className="text-amber-500" />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${statusStyle[agent.status]}`}>
                      {agent.status.charAt(0).toUpperCase() + agent.status.slice(1)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(agent.joinDate)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {!agent.verified && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              `verify-${agent.id}`,
                              () => onVerify(agent.id, true),
                              'Agent verified successfully',
                              'Unable to verify agent'
                            )
                          }
                          disabled={actioning === `verify-${agent.id}`}
                          title="Verify agent"
                          className="p-1.5 rounded-lg text-violet-600 hover:bg-violet-50 transition-colors disabled:opacity-50"
                        >
                          <Shield size={14} />
                        </button>
                      )}

                      {agent.status !== 'suspended' ? (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              `suspend-${agent.id}`,
                              () => onSetStatus(agent.id, 'suspended'),
                              'Agent suspended',
                              'Unable to suspend agent'
                            )
                          }
                          disabled={actioning === `suspend-${agent.id}`}
                          title="Suspend agent"
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
                        >
                          <UserX size={14} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              `activate-${agent.id}`,
                              () => onSetStatus(agent.id, 'active'),
                              'Agent reactivated',
                              'Unable to reactivate agent'
                            )
                          }
                          disabled={actioning === `activate-${agent.id}`}
                          title="Reactivate agent"
                          className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors disabled:opacity-50"
                        >
                          <UserCheck size={14} />
                        </button>
                      )}

                      {(() => {
                        const subscription = subscriptionStateByAgentId[agent.id];
                        const subscribed = subscription ? subscription.status === 'active' : true;
                        const nextStatus = subscribed ? 'inactive' : 'active';
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                `subscription-${agent.id}-${nextStatus}`,
                                () => onSetSubscriptionStatus(agent.id, nextStatus),
                                subscribed ? 'Subscription paused' : 'Subscription activated',
                                'Unable to update subscription'
                              )
                            }
                            disabled={actioning === `subscription-${agent.id}-${nextStatus}`}
                            title={subscribed ? 'Pause listing subscription' : 'Activate listing subscription'}
                            className={`p-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                              subscribed
                                ? 'text-amber-600 hover:bg-amber-50'
                                : 'text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            {subscribed ? <PauseCircle size={14} /> : <PlayCircle size={14} />}
                          </button>
                        );
                      })()}

                      <button
                        type="button"
                        title="View profile"
                        onClick={() => setDetailAgent(agent)}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
                      >
                        <Eye size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {detailAgent && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-100 shadow-xl">
            <div className="p-5 border-b border-slate-100 flex items-start justify-between">
              <div>
                <h4 className="font-display text-lg font-bold text-slate-900">{detailAgent.name}</h4>
                <p className="text-xs text-slate-500 mt-0.5">{detailAgent.email}</p>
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
              <p><span className="font-semibold">Phone:</span> {detailAgent.phone}</p>
              <p><span className="font-semibold">Schools:</span> {detailAgent.schools.join(', ') || '-'}</p>
              <p><span className="font-semibold">Listings:</span> {detailAgent.listings}</p>
              <p><span className="font-semibold">Status:</span> {detailAgent.status}</p>
              <p>
                <span className="font-semibold">Subscription tier:</span>{' '}
                {subscriptionStateByAgentId[detailAgent.id]?.tier || 'Free'}
              </p>
              <p><span className="font-semibold">Joined:</span> {formatDate(detailAgent.joinDate)}</p>
              <p><span className="font-semibold">Last activity:</span> {formatDate(detailAgent.lastActivityAt)}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
