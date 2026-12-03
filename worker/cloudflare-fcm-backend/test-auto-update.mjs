import assert from 'node:assert/strict';
import { getUpdateManifest, publishUpdateManifest, evaluateClientUpdate } from './src/auto-update.js';

// Do not make this deterministic unit test depend on the currently deployed public manifest.
globalThis.fetch = async () => new Response('', { status: 503 });

const m = await getUpdateManifest({});
assert.equal(m.latestVersionName, '3.9.7');
assert.equal(Number(m.latestVersionCode), 397);
assert.equal(Number(m.minimumSupportedVersionCode), 396);

const olderVersion = evaluateClientUpdate(m, 'android', 395);
assert.equal(olderVersion.updateAvailable, true);
assert.equal(olderVersion.forceUpdate, true);
assert.equal(olderVersion.latestVersionCode, 397);

const previousRelease = evaluateClientUpdate(m, 'android', 396);
assert.equal(previousRelease.updateAvailable, true);
assert.equal(previousRelease.forceUpdate, true);
assert.equal(previousRelease.latestVersionCode, 397);

const currentVersion = evaluateClientUpdate(m, 'android', 397);
assert.equal(currentVersion.updateAvailable, false);
assert.equal(currentVersion.forceUpdate, false);

const futureVersion = evaluateClientUpdate(m, 'android', 398);
assert.equal(futureVersion.updateAvailable, false);

const websiteOld = evaluateClientUpdate(m, 'website', '3.9.6');
assert.equal(websiteOld.updateAvailable, true);
assert.equal(websiteOld.latestVersion, '3.9.7');

const m2 = await publishUpdateManifest({}, { android: { latestVersionCode: 398, latestVersionName: '3.9.8', minSupportedVersionCode: 397, forceUpdate: true } }, 'verified_dev_uid');
const nextUpdate = evaluateClientUpdate(m2, 'android', 397);
assert.equal(nextUpdate.updateAvailable, true);
assert.equal(nextUpdate.forceUpdate, true);
assert.equal(nextUpdate.latestVersionCode, 398);

console.log('PASS: Version 3.9.7 manifest, v3.9.6-to-v3.9.7 update, force-update boundary, current-version no-update, future-version no-downgrade, Website update, and manifest publish.');
