const fs = require('fs');
const path = require('path');

const STORE_PATH = path.join(process.cwd(), '.ajix-data', 'monetization-store.json');

async function run() {
  try {
    const raw = await fs.promises.readFile(STORE_PATH, 'utf8');
    const store = JSON.parse(raw);

    console.log('Before cleanup:');
    console.log('  contactUnlocks:', Array.isArray(store.contactUnlocks) ? store.contactUnlocks.length : 0);

    const guestUnlocks = store.contactUnlocks?.filter((u) => u.viewerKey?.startsWith('guest:')) || [];
    console.log('  Guest unlocks found:', guestUnlocks.length);

    if (Array.isArray(store.contactUnlocks)) {
      store.contactUnlocks = store.contactUnlocks.filter((u) => !u.viewerKey?.startsWith('guest:'));
    }

    console.log('\nAfter cleanup:');
    console.log('  contactUnlocks:', Array.isArray(store.contactUnlocks) ? store.contactUnlocks.length : 0);

    store.updatedAt = new Date().toISOString();
    await fs.promises.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    console.log('\n✓ Cleanup complete. Guest unlocks removed from store.');
  } catch (err) {
    console.error('Error:', err && err.message ? err.message : err);
    process.exit(1);
  }
}

run();
