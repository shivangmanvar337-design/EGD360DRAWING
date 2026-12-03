import assert from 'node:assert/strict';
import { getUpdateManifest, publishUpdateManifest, evaluateClientUpdate } from './src/auto-update.js';

const m = await getUpdateManifest({});
assert.equal(m.android.latestVersionCode, 397);
const t1 = evaluateClientUpdate(m, 'android', 396);
assert.equal(t1.updateAvailable, true);
assert.equal(t1.forceUpdate, false);

const t2 = evaluateClientUpdate(m, 'android', 397);
assert.equal(t2.updateAvailable, false);

const t3 = evaluateClientUpdate(m, 'android', 390);
assert.equal(t3.updateAvailable, true);
assert.equal(t3.forceUpdate, true);

const t4 = evaluateClientUpdate(m, 'website', '3.9.6');
assert.equal(t4.updateAvailable, true);
assert.equal(t4.latestVersion, '3.9.7');

const m2 = await publishUpdateManifest({}, { android: { latestVersionCode: 398, latestVersionName: '3.9.8' } }, 'wndMxxj8LmOGBYkJX7gklU9J9ty1');
assert.equal(m2.android.latestVersionCode, 398);
console.log('ALL 5 AUTO-UPDATE TESTS PASSED!');
