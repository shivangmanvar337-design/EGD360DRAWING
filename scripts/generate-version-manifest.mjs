#!/usr/bin/env node
/**
 * Semantic Version Parser & Atomic version.json Generator for EGD Drafting Studio
 * Handles tags like "v3.8.2", "3.8.2", "v3.8.10", "v10.12.5" without ever calling int() on a semver string.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SEMVER_RE = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseSemverTag(rawTag) {
  const originalTag = String(rawTag ?? '').trim();
  if (!originalTag) {
    throw new Error('Version tag is empty. Expected format like "v3.8.2" or "3.8.2".');
  }
  const m = originalTag.match(SEMVER_RE);
  if (!m) {
    throw new Error(
      `Invalid semantic version tag "${originalTag}". Expected MAJOR.MINOR.PATCH (e.g., "v3.8.2", "v3.8.10", "v10.12.5") without leading zeros.`
    );
  }
  const major = Number.parseInt(m[1], 10);
  const minor = Number.parseInt(m[2], 10);
  const patch = Number.parseInt(m[3], 10);
  const versionName = `${major}.${minor}.${patch}`;
  return { originalTag, versionName, major, minor, patch };
}

export function readGradleVersion(gradlePath) {
  const txt = fs.readFileSync(gradlePath, 'utf8');
  const codeMatch = txt.match(/versionCode\s+(\d+)/);
  const nameMatch = txt.match(/versionName\s+"([^"]+)"/);
  if (!codeMatch) {
    throw new Error(`Could not find integer versionCode in ${gradlePath}`);
  }
  const versionCode = Number.parseInt(codeMatch[1], 10);
  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    throw new Error(`Invalid Gradle versionCode: "${codeMatch[1]}"`);
  }
  const versionName = nameMatch ? nameMatch[1].trim() : null;
  return { versionCode, versionName };
}

export function computeFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

export function generateVersionManifest({
  existingManifestPath,
  outputPath,
  tag,
  gradlePath,
  apkPath,
  apkUrl,
  sha256,
  versionCodeOverride,
  forceUpdateOverride,
  releaseNotesInput,
  publishedAt,
  buildRunId,
  commitSha
}) {
  const parsed = parseSemverTag(tag);
  const existing = JSON.parse(fs.readFileSync(existingManifestPath, 'utf8'));

  let versionCode;
  if (versionCodeOverride !== undefined && versionCodeOverride !== null && String(versionCodeOverride).trim() !== '') {
    const rawCode = String(versionCodeOverride).trim();
    if (!/^\d+$/.test(rawCode)) {
      throw new Error(`versionCode must be a positive integer (received "${rawCode}").`);
    }
    versionCode = Number.parseInt(rawCode, 10);
  } else if (gradlePath && fs.existsSync(gradlePath)) {
    versionCode = readGradleVersion(gradlePath).versionCode;
  } else {
    versionCode = Number(existing.latestVersionCode ?? existing.versionCode ?? 1);
  }

  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    throw new Error(`Resolved versionCode must be a positive integer (got "${versionCode}").`);
  }

  let resolvedSha256 = String(sha256 || '').trim().toLowerCase();
  let fileSize = Number(existing.fileSize || 0);
  if (apkPath && fs.existsSync(apkPath)) {
    const stat = fs.statSync(apkPath);
    fileSize = stat.size;
    if (!resolvedSha256) {
      resolvedSha256 = computeFileSha256(apkPath);
    }
  }
  if (!/^[a-f0-9]{64}$/.test(resolvedSha256)) {
    throw new Error(`Invalid or missing 64-char hex SHA-256 checksum (got "${resolvedSha256}").`);
  }

  const resolvedUrl = String(apkUrl || '').trim();
  if (!resolvedUrl.startsWith('https://')) {
    throw new Error(`APK download URL must use HTTPS (got "${resolvedUrl}").`);
  }

  let forceUpdate = Boolean(existing.forceUpdate);
  const forceStr = String(forceUpdateOverride ?? '').trim().toLowerCase();
  if (forceStr === 'true') forceUpdate = true;
  else if (forceStr === 'false') forceUpdate = false;

  const prevMin = Number(existing.minimumSupportedVersionCode ?? existing.android?.minSupportedVersionCode ?? versionCode);
  const minSupported = forceUpdate ? versionCode : Math.min(versionCode, Math.max(1, prevMin));
  const nowIso = publishedAt || new Date().toISOString();

  const notesStr = String(releaseNotesInput || '').trim();
  const next = {
    ...existing,
    appName: existing.appName || 'EGD Drafting Studio',
    packageId: existing.packageId || 'com.egd360.app',
    websiteUrl: existing.websiteUrl || 'https://egd360drawing.web.app',
    versionName: parsed.versionName,
    versionCode,
    latestVersionName: parsed.versionName,
    latestVersionCode: versionCode,
    minimumSupportedVersionCode: minSupported,
    forceUpdate,
    downloadUrl: resolvedUrl,
    apkDownloadUrl: resolvedUrl,
    sha256: resolvedSha256,
    fileSize,
    publishedAt: nowIso,
    ...(buildRunId ? { buildRunId: String(buildRunId) } : {}),
    ...(commitSha ? { commitSha: String(commitSha) } : {}),
    releaseNotes: notesStr ? [notesStr] : (Array.isArray(existing.releaseNotes) ? existing.releaseNotes : ['Bug fixes and stability improvements.']),
    android: {
      ...(existing.android || {}),
      latestVersionCode: versionCode,
      latestVersionName: parsed.versionName,
      minSupportedVersionCode: minSupported,
      forceUpdate,
      apkUrl: resolvedUrl,
      sha256: resolvedSha256,
      releaseNotes: notesStr || existing.android?.releaseNotes || 'Bug fixes and stability improvements.'
    },
    website: {
      ...(existing.website || {}),
      latestVersion: parsed.versionName,
      buildTimestamp: nowIso,
      forceReload: forceUpdate
    }
  };

  if (outputPath) {
    fs.writeFileSync(outputPath, JSON.stringify(next, null, 2) + '\n', 'utf8');
  }
  return { manifest: next, parsed };
}

// CLI entrypoint
if (import.meta.url === `file://${path.resolve(process.argv[1] || '')}`) {
  const getArg = (flag) => {
    const i = process.argv.indexOf(flag);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  try {
    const manifestPath = getArg('--manifest') || 'website/version.json';
    const outPath = getArg('--out') || manifestPath;
    const { manifest, parsed } = generateVersionManifest({
      existingManifestPath: manifestPath,
      outputPath: outPath,
      tag: getArg('--tag') || process.env.TAG,
      gradlePath: getArg('--gradle') || 'android/app/build.gradle',
      apkPath: getArg('--apk') || 'EGD-PRO-RELEASE.apk',
      apkUrl: getArg('--apk-url') || process.env.APK_URL,
      sha256: getArg('--sha256') || process.env.SHA,
      versionCodeOverride: getArg('--version-code') || process.env.VCODE,
      forceUpdateOverride: getArg('--force-update') || process.env.FORCE,
      releaseNotesInput: getArg('--notes') || process.env.NOTES,
      buildRunId: getArg('--run-id') || process.env.GITHUB_RUN_ID,
      commitSha: getArg('--commit-sha') || process.env.GITHUB_SHA
    });
    console.log(
      `✅ Generated ${outPath} for tag "${parsed.originalTag}" -> v${manifest.latestVersionName} (${parsed.major}.${parsed.minor}.${parsed.patch}, versionCode=${manifest.latestVersionCode}, size=${manifest.fileSize})`
    );
  } catch (err) {
    console.error('❌ generate-version-manifest FAILED:', err.message);
    process.exit(1);
  }
}
