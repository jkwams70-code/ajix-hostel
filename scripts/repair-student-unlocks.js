const fs = require('fs');
const path = require('path');

const STORE_DIR = path.join(process.cwd(), '.ajix-data');
const STORE_PATH = path.join(STORE_DIR, 'monetization-store.json');

function nowIso() { return new Date().toISOString(); }
function toTimestamp(iso) { return new Date(iso).getTime(); }
function addDaysIso(baseIso, days) {
  const base = toTimestamp(baseIso);
  return new Date(base + Math.max(1, Math.floor(days || 30)) * 24 * 60 * 60 * 1000).toISOString();
}
function normalizeViewerKey(raw) { return String(raw || '').trim().toLowerCase(); }

(async function main(){
  try {
    const raw = await fs.promises.readFile(STORE_PATH, 'utf8');
    const store = JSON.parse(raw);
    if (!store.contactUnlocks) store.contactUnlocks = [];

    let added = 0;
    for (const req of store.studentRequests || []) {
      if (req.status !== 'activated') continue;
      const viewerKey = `student:${normalizeViewerKey(req.studentEmail)}`;
      const has = (store.contactUnlocks || []).some(u => String(u.viewerKey) === viewerKey && u.scope === 'global');
      if (!has) {
        const now = nowIso();
        const unlock = {
          id: `cnt_${Date.now()}_${Math.random().toString(36).slice(2,8)}`,
          viewerKey,
          scope: 'global',
          listingId: undefined,
          source: 'subscription',
          startsAt: now,
          endsAt: addDaysIso(now, req.durationDays || 30),
          note: `${req.planLabel} subscription activated`,
          createdAt: now,
          updatedAt: now,
        };
        store.contactUnlocks.unshift(unlock);
        added++;
      }
    }

    if (added > 0) {
      store.updatedAt = nowIso();
      await fs.promises.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
      console.log(`Added ${added} missing student global unlock(s).`);
    } else {
      console.log('No missing unlocks found.');
    }
  } catch (err) {
    console.error('Failed to repair store:', err);
    process.exit(1);
  }
})();
