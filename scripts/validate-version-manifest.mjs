#!/usr/bin/env node
/**
 * Strict Atomic Validator for EGD Drafting Studio version.json
 * Usage: node scripts/validate-version-manifest.mjs <path-to-version.json> [--prev <prev-version.json>]
 */
import fs from 'node:fs';

const args = process.argv.slice(2);
const filePath = args[0];
const prevIdx = args.indexOf('--prev');
const prevPath = prevIdx >= 0 ? args[prevIdx + 1] : null;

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
if (!/^\d+\.\d+\.\d+/.test(latestName)) errors.push(`latestVersionName must follow semver (got "${latestName}")`);
if (!apkUrl.startsWith('https://')) errors.push('apkDownloadUrl must use HTTPS');
if (apkUrl.includes('web.app/downloads/') && apkUrl.endsWith('.apk')) errors.push('Spark Plan violation: do not host APK binaries on Firebase Hosting (*.web.app); use GitHub Releases');
if (sha256 && !/^[a-fA-F0-9]{64}$/.test(sha256)) errors.push('sha256 must be a valid 64-character hex string');
if (publishedAt && Number.isNaN(Date.parse(publishedAt))) errors.push('publishedAt must be a valid ISO-8601 timestamp');

if (data.website) {
  if (!/^\d+\.\d+\.\d+/.test(String(data.website.latestVersion || ''))) {
    errors.push('website.latestVersion must follow semver');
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
