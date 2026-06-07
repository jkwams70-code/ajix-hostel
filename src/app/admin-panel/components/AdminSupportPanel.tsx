'use client';

import React, { useEffect, useState } from 'react';

type SupportMessage = {
  id: string;
  senderRole: 'student' | 'agent' | 'admin';
  senderName: string;
  content: string;
  createdAt: string;
};

type SupportThread = {
  id: string;
  ownerRole: 'student' | 'agent';
  ownerName: string;
  ownerKey: string;
  subject: string;
  status: 'open' | 'resolved';
  messages: SupportMessage[];
  updatedAt: string;
};

export default function AdminSupportPanel({ fullPage = false }: { fullPage?: boolean }) {
  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [activeReplyThreadId, setActiveReplyThreadId] = useState<string | null>(null);

  const loadThreads = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/admin/support', { cache: 'no-store' });
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as {
        ok?: boolean;
        data?: { threads?: SupportThread[] };
      };
      if (payload.ok && Array.isArray(payload.data?.threads)) {
        setThreads(payload.data.threads);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadThreads();
  }, []);

  const sendReply = async (threadId: string) => {
    const message = (replyDrafts[threadId] || '').trim();
    if (!message) {
      return;
    }
    setReplyingId(threadId);
    try {
      const response = await fetch('/api/admin/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threadId,
          message,
        }),
      });
      if (!response.ok) {
        return;
      }
      setReplyDrafts((previous) => ({ ...previous, [threadId]: '' }));
      setActiveReplyThreadId(null);
      await loadThreads();
    } finally {
      setReplyingId(null);
    }
  };

  useEffect(() => {
    if (!activeReplyThreadId) {
      return;
    }
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) {
        return;
      }
      if (target.closest('[data-admin-reply-area]') || target.closest('[data-admin-reply-button]')) {
        return;
      }
      setActiveReplyThreadId(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [activeReplyThreadId]);

  const normalizedThreads = React.useMemo(() => {
    return threads.map((thread) => {
      const compactMessages = thread.messages.filter((message, index, list) => {
        const previous = list[index - 1];
        if (!previous) {
          return true;
        }
        return (
          previous.senderRole !== message.senderRole ||
          previous.content.trim() !== message.content.trim()
        );
      });
      return {
        ...thread,
        messages: compactMessages,
      };
    });
  }, [threads]);

  return (
    <div
      className={`${
        fullPage
          ? 'rounded-2xl bg-transparent p-0'
          : 'border border-slate-100 bg-white p-5 rounded-2xl'
      }`}
    >
      {!fullPage ? (
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Messages Inbox</h3>
            <p className="text-xs text-slate-500 mt-0.5">Direct messages from students and agents</p>
          </div>
        </div>
      ) : null}

      {loading ? (
        <p className="text-xs text-slate-500">Loading messages...</p>
      ) : normalizedThreads.length === 0 ? (
        <p className="text-xs text-slate-500">No messages yet.</p>
      ) : (
        <div className={`space-y-2 pr-1 ${fullPage ? 'pb-6' : 'overflow-y-auto max-h-[420px]'}`}>
          {normalizedThreads.map((thread) => (
            <article key={thread.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{thread.subject}</p>
                  <p className="text-[11px] text-slate-500">{thread.ownerName}</p>
                </div>
              </div>

              <div className={`mt-2 space-y-1 text-sm ${fullPage ? '' : 'max-h-36 overflow-y-auto pr-1'}`}>
                {thread.messages.map((message) => (
                  <div
                    key={message.id}
                    className={`rounded-lg px-3 py-2 text-[12px] leading-snug ${
                      message.senderRole === 'admin' ? 'text-violet-700' : 'text-slate-700'
                    }`}
                  >
                    <span className="mr-1 font-semibold">
                      {message.senderRole === 'admin'
                        ? 'Admin:'
                        : message.senderRole === 'agent'
                          ? 'Agent:'
                          : 'Student:'}
                    </span>
                    <span>{message.content}</span>
                  </div>
                ))}
              </div>

              <div className="mt-2 border-t border-slate-100 pt-2">
                <button
                  type="button"
                  data-admin-reply-button
                  onClick={() =>
                    setActiveReplyThreadId((previous) => (previous === thread.id ? null : thread.id))
                  }
                  className="text-[11px] font-semibold text-violet-700 hover:text-violet-900"
                >
                  Reply
                </button>
                {activeReplyThreadId === thread.id ? (
                  <div data-admin-reply-area className="mt-2 flex gap-2">
                    <input
                      value={replyDrafts[thread.id] || ''}
                      onChange={(event) =>
                        setReplyDrafts((previous) => ({ ...previous, [thread.id]: event.target.value }))
                      }
                      placeholder="Reply to this thread"
                      className="input-field text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void sendReply(thread.id)}
                      disabled={replyingId === thread.id}
                      className="px-3 py-2 rounded-lg text-xs font-semibold bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-60"
                    >
                      Send
                    </button>
                  </div>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
