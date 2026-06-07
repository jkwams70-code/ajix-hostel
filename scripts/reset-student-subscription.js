const fs = require('fs');
const path = require('path');

const STORE_PATH = path.join(process.cwd(), '.ajix-data', 'monetization-store.json');
function normalizeEmail(email) {
  return (email || '').trim().toLowerCase();
}

async function run() {
  try {
    const raw = await fs.promises.readFile(STORE_PATH, 'utf8');
    const store = JSON.parse(raw);
    const targetEmail = normalizeEmail('kofi@gmail.com');
    console.log('Before: studentRequests=', Array.isArray(store.studentRequests) ? store.studentRequests.length : 0, 'contactUnlocks=', Array.isArray(store.contactUnlocks) ? store.contactUnlocks.length : 0);

    if (Array.isArray(store.studentRequests)) {
      store.studentRequests = store.studentRequests.filter((r) => normalizeEmail(r.studentEmail) !== targetEmail);
    }

    if (Array.isArray(store.contactUnlocks)) {
      store.contactUnlocks = store.contactUnlocks.filter((u) => u.viewerKey !== `student:${targetEmail}`);
    }

    console.log('After: studentRequests=', Array.isArray(store.studentRequests) ? store.studentRequests.length : 0, 'contactUnlocks=', Array.isArray(store.contactUnlocks) ? store.contactUnlocks.length : 0);

    store.updatedAt = new Date().toISOString();
    await fs.promises.mkdir(path.dirname(STORE_PATH), { recursive: true });
    await fs.promises.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    console.log('Reset complete. Wrote', STORE_PATH);
  } catch (err) {
    console.error('Error:', err && err.message ? err.message : err);
    process.exit(1);
  }
}

run();
