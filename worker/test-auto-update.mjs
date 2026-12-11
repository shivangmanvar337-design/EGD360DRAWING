import assert from 'node:assert/strict';
import { getUpdateManifest, publishUpdateManifest, evaluateClientUpdate } from './src/auto-update.js';

const m = await getUpdateManifest({});
assert.equal(m.android.latestVersionCode, 412);
assert.equal(m.android.latestVersionName, '4.0.12');

const t1 = evaluateClientUpdate(m, 'android', 411);
assert.equal(t1.updateAvailable, true);
assert.equal(t1.forceUpdate, false);

const t2 = evaluateClientUpdate(m, 'android', 412);
assert.equal(t2.updateAvailable, false);

const t3 = evaluateClientUpdate(m, 'android', 390);
assert.equal(t3.updateAvailable, true);
assert.equal(t3.forceUpdate, true);

const t4 = evaluateClientUpdate(m, 'website', '4.0.11');
assert.equal(t4.updateAvailable, true);
assert.equal(t4.latestVersion, '4.0.12');

const m2 = await publishUpdateManifest({}, { android: { latestVersionCode: 413, latestVersionName: '4.0.13' } }, 'wndMxxj8LmOGBYkJX7gklU9J9ty1');
assert.equal(m2.android.latestVersionCode, 413);
console.log('ALL 5 AUTO-UPDATE TESTS PASSED!');
