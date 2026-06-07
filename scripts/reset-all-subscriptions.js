const fs = require('fs');
const path = require('path');

const STORE_PATH = path.join(process.cwd(), '.ajix-data', 'monetization-store.json');

async function run() {
  try {
    const raw = await fs.promises.readFile(STORE_PATH, 'utf8');
    const store = JSON.parse(raw);

    console.log('Before reset:');
    console.log('  agentSubscriptions:', Array.isArray(store.agentSubscriptions) ? store.agentSubscriptions.length : 0);
    console.log('  renewalRequests:', Array.isArray(store.renewalRequests) ? store.renewalRequests.length : 0);
    console.log('  benefitGrants:', Array.isArray(store.benefitGrants) ? store.benefitGrants.length : 0);
    console.log('  contactUnlocks:', Array.isArray(store.contactUnlocks) ? store.contactUnlocks.length : 0);
    console.log('  studentRequests:', Array.isArray(store.studentRequests) ? store.studentRequests.length : 0);

    // Reset all subscription data
    store.agentSubscriptions = [];
    store.renewalRequests = [];
    store.benefitGrants = [];
    store.contactUnlocks = [];
    store.studentRequests = [];
    store.updatedAt = new Date().toISOString();

    console.log('\nAfter reset:');
    console.log('  agentSubscriptions:', store.agentSubscriptions.length);
    console.log('  renewalRequests:', store.renewalRequests.length);
    console.log('  benefitGrants:', store.benefitGrants.length);
    console.log('  contactUnlocks:', store.contactUnlocks.length);
    console.log('  studentRequests:', store.studentRequests.length);

    await fs.promises.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    console.log('\n✓ Reset complete. All subscription data cleared.');
  } catch (err) {
    console.error('Error:', err && err.message ? err.message : err);
    process.exit(1);
  }
}

run();
