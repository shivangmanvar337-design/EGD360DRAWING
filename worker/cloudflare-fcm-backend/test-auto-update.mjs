import assert from 'node:assert/strict';
import { getUpdateManifest, publishUpdateManifest, evaluateClientUpdate } from './src/auto-update.js';

const m = await getUpdateManifest({});
const t1 = evaluateClientUpdate(m, 'android', 332);
assert.equal(t1.updateAvailable, true);
assert.equal(t1.forceUpdate, false);

const t2 = evaluateClientUpdate(m, 'android', 340);
assert.equal(t2.updateAvailable, false);

const t3 = evaluateClientUpdate(m, 'android', 320);
assert.equal(t3.updateAvailable, true);
assert.equal(t3.forceUpdate, true);

const t4 = evaluateClientUpdate(m, 'website', '3.2.6');
assert.equal(t4.updateAvailable, true);
assert.equal(t4.latestVersion, '3.4.0');

const m2 = await publishUpdateManifest({}, { android: { latestVersionCode: 350, latestVersionName: '3.5.0' } }, 'dev_uid');
const t5 = evaluateClientUpdate(m2, 'android', 340);
assert.equal(t5.updateAvailable, true);
assert.equal(t5.latestVersionCode, 350);

console.log('✅ Auto-Update Tests: 5/5 PASSED');
