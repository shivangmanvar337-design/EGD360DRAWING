#!/usr/bin/env node
/**
 * Strict Atomic Validator for EGD Drafting Studio version.json
 * Usage:
 *   node scripts/validate-version-manifest.mjs <path-to-version.json>
 *     [--prev <prev-version.json>]
 *     [--expected-tag <vX.Y.Z>]
 *     [--apk <path-to-apk>]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

const args = process.argv.slice(2);
const filePath = args[0];
const getFlag = (flag) => {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : null;
};

const prevPath = getFlag('--prev');
const expectedTag = getFlag('--expected-tag');
const apkPath = getFlag('--apk');

if (!filePath || !fs.existsSync(filePath)) {
  console.error('ERROR: version.json path not found:', filePath);
  process.exit(1);
}

let data;
try {
  data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
} catch (err) {
  console.error('ERROR: Invalid JSON in version.json:', err.message);
  process.exit(1);
}

const errors = [];
const android = data.android || data;

if (!data.appName || typeof data.appName !== 'string') errors.push('Missing string appName');
const latestCode = Number(data.latestVersionCode ?? android.latestVersionCode);
const minCode = Number(data.minimumSupportedVersionCode ?? android.minSupportedVersionCode ?? 1);
const latestName = String(data.latestVersionName ?? android.latestVersionName ?? '');
const apkUrl = String(data.apkDownloadUrl ?? android.apkUrl ?? '');
const sha256 = String(data.sha256 ?? android.sha256 ?? '');
const publishedAt = String(data.publishedAt ?? data.updatedAt ?? '');

if (!Number.isInteger(latestCode) || latestCode <= 0) errors.push('latestVersionCode must be a positive integer');
if (!Number.isInteger(minCode) || minCode <= 0 || minCode > latestCode) errors.push('minimumSupportedVersionCode must be between 1 and latestVersionCode');
if (!SEMVER_RE.test(latestName)) errors.push(`latestVersionName must follow strict MAJOR.MINOR.PATCH semver (got "${latestName}")`);
if (!apkUrl.startsWith('https://')) errors.push('apkDownloadUrl must use HTTPS');
if (apkUrl.includes('web.app/downloads/') && apkUrl.endsWith('.apk')) errors.push('Spark Plan violation: do not host APK binaries on Firebase Hosting (*.web.app); use GitHub Releases');
if (sha256 && !/^[a-fA-F0-9]{64}$/.test(sha256)) errors.push('sha256 must be a valid 64-character hex string');
if (publishedAt && Number.isNaN(Date.parse(publishedAt))) errors.push('publishedAt must be a valid ISO-8601 timestamp');

if (data.website) {
  const webVer = String(data.website.latestVersion || '');
  if (!SEMVER_RE.test(webVer)) {
    errors.push(`website.latestVersion must follow strict MAJOR.MINOR.PATCH semver (got "${webVer}")`);
  }
}

if (expectedTag) {
  const cleanExpected = expectedTag.trim().replace(/^v/, '');
  if (!SEMVER_RE.test(cleanExpected)) {
    errors.push(`Expected tag "${expectedTag}" is not a valid semver tag`);
  } else if (latestName !== cleanExpected) {
    errors.push(`Version mismatch: version.json latestVersionName ("${latestName}") != expected tag ("${cleanExpected}")`);
  }
}

if (apkPath && fs.existsSync(apkPath)) {
  const buf = fs.readFileSync(apkPath);
  const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
  if (sha256 && sha256.toLowerCase() !== actualSha.toLowerCase()) {
    errors.push(`SHA-256 mismatch: version.json ("${sha256}") != APK ("${actualSha}")`);
  }
  if (typeof data.fileSize === 'number' && data.fileSize > 0 && data.fileSize !== buf.length) {
    errors.push(`APK fileSize mismatch: version.json (${data.fileSize}) != actual APK (${buf.length})`);
  }
}

if (prevPath && fs.existsSync(prevPath)) {
  try {
    const prev = JSON.parse(fs.readFileSync(prevPath, 'utf8'));
    const prevCode = Number(prev.latestVersionCode ?? prev.android?.latestVersionCode ?? 0);
    if (prevCode > 0 && latestCode < prevCode) {
      errors.push(`Version downgrade blocked: latestVersionCode (${latestCode}) < previous (${prevCode})`);
    }
  } catch (_) {}
}

if (errors.length) {
  console.error('❌ version.json validation FAILED:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(`✅ version.json validation PASSED (Android v${latestName} [${latestCode}], Website v${data.website?.latestVersion || 'n/a'})`);
