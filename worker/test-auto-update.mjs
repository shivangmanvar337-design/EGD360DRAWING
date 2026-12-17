import assert from 'node:assert/strict';
// Keep unit test deterministic & offline (do not depend on live Firebase version.json forceUpdate flag)
const _origFetch = globalThis.fetch;
globalThis.fetch = async () => { throw new Error('offline unit test'); };
import { getUpdateManifest, publishUpdateManifest, evaluateClientUpdate } from './src/auto-update.js';

const m = await getUpdateManifest({});
assert.equal(m.android.latestVersionCode, 413);
assert.equal(m.android.latestVersionName, '4.1.0');

const t1 = evaluateClientUpdate(m, 'android', 412);
assert.equal(t1.updateAvailable, true);
assert.equal(t1.forceUpdate, false);

const t2 = evaluateClientUpdate(m, 'android', 413);
assert.equal(t2.updateAvailable, false);

const t3 = evaluateClientUpdate(m, 'android', 390);
assert.equal(t3.updateAvailable, true);
assert.equal(t3.forceUpdate, true);

const t4 = evaluateClientUpdate(m, 'website', '4.0.11');
assert.equal(t4.updateAvailable, true);
assert.equal(t4.latestVersion, '4.1.0');

const m2 = await publishUpdateManifest({}, { android: { latestVersionCode: 414, latestVersionName: '4.1.1' } }, 'wndMxxj8LmOGBYkJX7gklU9J9ty1');
assert.equal(m2.android.latestVersionCode, 414);
console.log('ALL 5 AUTO-UPDATE TESTS PASSED!');

globalThis.fetch = _origFetch;
