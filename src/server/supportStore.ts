import { promises as fs } from 'fs';
import path from 'path';

export type SupportUserRole = 'student' | 'agent' | 'admin';
export type SupportThreadStatus = 'open' | 'resolved';

export type SupportMessage = {
  id: string;
  senderRole: SupportUserRole;
  senderName: string;
  senderKey: string;
  content: string;
  createdAt: string;
};

export type SupportThread = {
  id: string;
  ownerRole: 'student' | 'agent';
  ownerKey: string;
  ownerName: string;
  subject: string;
  status: SupportThreadStatus;
  messages: SupportMessage[];
  createdAt: string;
  updatedAt: string;
};

type SupportStore = {
  version: 1;
  threads: SupportThread[];
  updatedAt: string;
};

const STORE_DIR = path.join(process.cwd(), '.ajix-data');
const STORE_PATH = path.join(STORE_DIR, 'support-store.json');

let cache: SupportStore | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function cloneStore(store: SupportStore): SupportStore {
  return {
    ...store,
    threads: store.threads.map((thread) => ({
      ...thread,
      messages: thread.messages.map((message) => ({ ...message })),
    })),
  };
}

function isValidMessage(value: unknown): value is SupportMessage {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    (candidate.senderRole === 'student' || candidate.senderRole === 'agent' || candidate.senderRole === 'admin') &&
    typeof candidate.senderName === 'string' &&
    typeof candidate.senderKey === 'string' &&
    typeof candidate.content === 'string' &&
    typeof candidate.createdAt === 'string'
  );
}

function isValidThread(value: unknown): value is SupportThread {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    (candidate.ownerRole === 'student' || candidate.ownerRole === 'agent') &&
    typeof candidate.ownerKey === 'string' &&
    typeof candidate.ownerName === 'string' &&
    typeof candidate.subject === 'string' &&
    (candidate.status === 'open' || candidate.status === 'resolved') &&
    Array.isArray(candidate.messages) &&
    candidate.messages.every(isValidMessage) &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}

async function writeStore(store: SupportStore) {
  await fs.mkdir(STORE_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

async function loadStore(): Promise<SupportStore> {
  if (cache) {
    return cloneStore(cache);
  }

  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SupportStore>;
    const threads = Array.isArray(parsed.threads)
      ? parsed.threads.filter(isValidThread).map((thread) => ({
          ...thread,
          ownerKey: normalizeKey(thread.ownerKey),
          ownerName: thread.ownerName.trim() || 'User',
          subject: normalizeText(thread.subject),
          messages: thread.messages.map((message) => ({
            ...message,
            senderName: message.senderName.trim() || 'User',
            senderKey: normalizeKey(message.senderKey),
            content: normalizeText(message.content),
          })),
        }))
      : [];
    cache = {
      version: 1,
      threads,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso(),
    };
  } catch {
    cache = { version: 1, threads: [], updatedAt: nowIso() };
    await writeStore(cache);
  }

  return cloneStore(cache);
}

async function commitStore(nextStore: SupportStore) {
  cache = cloneStore(nextStore);
  writeQueue = writeQueue.then(() => writeStore(nextStore)).catch(() => undefined);
  await writeQueue;
}

async function mutateStore(mutator: (store: SupportStore) => void) {
  const store = await loadStore();
  mutator(store);
  store.updatedAt = nowIso();
  await commitStore(store);
}

export async function createSupportThread(input: {
  ownerRole: 'student' | 'agent';
  ownerKey: string;
  ownerName: string;
  subject: string;
  message: string;
}) {
  const ownerKey = normalizeKey(input.ownerKey);
  const ownerName = input.ownerName.trim();
  const subject = normalizeText(input.subject);
  const content = normalizeText(input.message);
  if (!ownerKey || !ownerName || !subject || !content) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  const now = nowIso();
  let createdThread: SupportThread | null = null;
  await mutateStore((store) => {
    const threadId = `sup_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const next: SupportThread = {
      id: threadId,
      ownerRole: input.ownerRole,
      ownerKey,
      ownerName,
      subject,
      status: 'open',
      messages: [
        {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          senderRole: input.ownerRole,
          senderName: ownerName,
          senderKey: ownerKey,
          content,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    store.threads.unshift(next);
    createdThread = next;
  });

  if (!createdThread) {
    return { ok: false as const, reason: 'failed' as const };
  }
  return { ok: true as const, thread: createdThread };
}

export async function addSupportReply(input: {
  threadId: string;
  senderRole: SupportUserRole;
  senderName: string;
  senderKey: string;
  message: string;
  markResolved?: boolean;
}) {
  const threadId = input.threadId.trim();
  const senderName = input.senderName.trim();
  const senderKey = normalizeKey(input.senderKey);
  const content = normalizeText(input.message);
  if (!threadId || !senderName || !senderKey || !content) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  let updatedThread: SupportThread | null = null;
  await mutateStore((store) => {
    const index = store.threads.findIndex((thread) => thread.id === threadId);
    if (index < 0) {
      return;
    }

    const now = nowIso();
    const existing = store.threads[index];
    const next: SupportThread = {
      ...existing,
      status: input.markResolved ? 'resolved' : 'open',
      updatedAt: now,
      messages: [
        ...existing.messages,
        {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          senderRole: input.senderRole,
          senderName,
          senderKey,
          content,
          createdAt: now,
        },
      ],
    };
    store.threads[index] = next;
    updatedThread = next;
  });

  if (!updatedThread) {
    return { ok: false as const, reason: 'not_found' as const };
  }
  return { ok: true as const, thread: updatedThread };
}

export async function upsertAdminSupportNotice(input: {
  ownerRole: 'student' | 'agent';
  ownerKey: string;
  ownerName: string;
  subject: string;
  message: string;
}) {
  const ownerKey = normalizeKey(input.ownerKey);
  const ownerName = input.ownerName.trim();
  const subject = normalizeText(input.subject);
  const content = normalizeText(input.message);
  if (!ownerKey || !ownerName || !subject || !content) {
    return { ok: false as const, reason: 'invalid_input' as const };
  }

  let updatedThread: SupportThread | null = null;
  await mutateStore((store) => {
    const now = nowIso();
    const existing = store.threads.find(
      (thread) => thread.ownerRole === input.ownerRole && thread.ownerKey === ownerKey && thread.subject === subject
    );

    const message = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      senderRole: 'admin' as const,
      senderName: 'AJIX Admin',
      senderKey: 'admin',
      content,
      createdAt: now,
    };

    if (existing) {
      const next: SupportThread = {
        ...existing,
        ownerName,
        status: 'open',
        updatedAt: now,
        messages: [...existing.messages, message],
      };
      const index = store.threads.findIndex((thread) => thread.id === existing.id);
      if (index >= 0) {
        store.threads[index] = next;
      }
      updatedThread = next;
      return;
    }

    const next: SupportThread = {
      id: `sup_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      ownerRole: input.ownerRole,
      ownerKey,
      ownerName,
      subject,
      status: 'open',
      messages: [message],
      createdAt: now,
      updatedAt: now,
    };
    store.threads.unshift(next);
    updatedThread = next;
  });

  if (!updatedThread) {
    return { ok: false as const, reason: 'failed' as const };
  }
  return { ok: true as const, thread: updatedThread };
}

export async function listSupportThreadsForUser(input: {
  ownerRole: 'student' | 'agent';
  ownerKey: string;
}) {
  const ownerKey = normalizeKey(input.ownerKey);
  if (!ownerKey) {
    return [];
  }

  const store = await loadStore();
  return store.threads
    .filter((thread) => thread.ownerRole === input.ownerRole && thread.ownerKey === ownerKey)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listAllSupportThreads() {
  const store = await loadStore();
  return store.threads.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
