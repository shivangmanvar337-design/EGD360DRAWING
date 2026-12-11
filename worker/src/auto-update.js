// EGD Drafting Studio v3.8.2 — Cross-Platform Auto-Update Manifest Service
// Syncs live from https://egd360drawing.web.app/version.json so ALL older app versions (< 382)
// receive the exact mandatory update manifest, APK URL, and SHA-256.
const LIVE_VERSION_JSON_URL = 'https://egd360drawing.web.app/version.json';

const DEFAULT_MANIFEST = {
  appName: 'EGD Drafting Studio',
  packageId: 'com.egd360.app',
  websiteUrl: 'https://egd360drawing.web.app',
  latestVersionCode: 412,
  latestVersionName: '4.0.12',
  minimumSupportedVersionCode: 396,
  forceUpdate: false,
  apkDownloadUrl: 'https://github.com/shivangmanvar337-design/EGD360DRAWING/releases/download/v4.0.12/EGD-PRO-RELEASE.apk',
  sha256: '',
  android: {
    latestVersionCode: 412,
    latestVersionName: '4.0.12',
    minSupportedVersionCode: 396,
    forceUpdate: false,
    apkUrl: 'https://github.com/shivangmanvar337-design/EGD360DRAWING/releases/download/v4.0.12/EGD-PRO-RELEASE.apk',
    sha256: '',
    releaseNotes: 'Mandatory update: EGD AI Professor, Camera/Gallery Solver, permanent FCM 404/404 token refresh fix & universal forced auto-update.'
  },
  website: {
    latestVersion: '4.0.12',
    buildTimestamp: '2026-11-30T11:05:00Z',
    forceReload: false,
    releaseNotes: 'EGD AI Professor, Photo Question Solver & permanent FCM 404/404 fix.'
  },
  updatedAt: '2026-11-30T11:05:00Z'
};

let memManifest = null;
let liveCache = null;
let liveCacheExp = 0;

export async function getUpdateManifest(env) {
  if (env && env.AUTH_KV) {
    try {
      const raw = await env.AUTH_KV.get('app_update_manifest');
      if (raw) return JSON.parse(raw);
    } catch (_) {}
  }
  if (memManifest) return memManifest;

  // Fetch live website version.json (cached 60s) so Worker /api/app/version always matches live Firebase Hosting manifest
  if (liveCache && Date.now() < liveCacheExp) return liveCache;
  try {
    const r = await fetch(`${LIVE_VERSION_JSON_URL}?t=${Math.floor(Date.now() / 60000)}`, { cf: { cacheTtl: 60 } });
    if (r.ok) {
      const j = await r.json();
      if (j && (j.android || j.latestVersionCode)) {
        liveCache = {
          ...DEFAULT_MANIFEST,
          ...j,
          android: { ...DEFAULT_MANIFEST.android, ...(j.android || {}) },
          website: { ...DEFAULT_MANIFEST.website, ...(j.website || {}) }
        };
        liveCacheExp = Date.now() + 60000;
        return liveCache;
      }
    }
  } catch (_) {}

  return DEFAULT_MANIFEST;
}

export async function publishUpdateManifest(env, payload, adminUid) {
  const current = await getUpdateManifest(env);
  const next = {
    ...current,
    android: {
      ...current.android,
      ...(payload.android || {})
    },
    website: {
      ...current.website,
      ...(payload.website || {})
    },
    updatedAt: new Date().toISOString(),
    updatedBy: adminUid || 'developer'
  };
  if (next.android.latestVersionCode) {
    next.android.latestVersionCode = Number(next.android.latestVersionCode);
    next.latestVersionCode = next.android.latestVersionCode;
  }
  if (next.android.minSupportedVersionCode) {
    next.android.minSupportedVersionCode = Number(next.android.minSupportedVersionCode);
    next.minimumSupportedVersionCode = next.android.minSupportedVersionCode;
  }
  memManifest = next;
  if (env && env.AUTH_KV) {
    await env.AUTH_KV.put('app_update_manifest', JSON.stringify(next));
  }
  return next;
}

export function evaluateClientUpdate(manifest, platform, currentVersion) {
  if (platform === 'android') {
    const curCode = Number(currentVersion) || 0;
    const latest = manifest.android || manifest;
    const latestCode = Number(latest.latestVersionCode || manifest.latestVersionCode || 0);
    const minCode = Number(latest.minSupportedVersionCode || manifest.minimumSupportedVersionCode || 0);
    const updateAvailable = curCode > 0 && curCode < latestCode;
    const forceRequired = Boolean(latest.forceUpdate || manifest.forceUpdate) || (curCode > 0 && curCode < minCode);
    return {
      ok: true,
      platform: 'android',
      currentVersionCode: curCode,
      latestVersionCode: latestCode,
      latestVersionName: latest.latestVersionName || manifest.latestVersionName || '',
      minSupportedVersionCode: minCode,
      updateAvailable,
      forceUpdate: updateAvailable && forceRequired,
      apkUrl: latest.apkUrl || manifest.apkDownloadUrl || '',
      sha256: latest.sha256 || manifest.sha256 || '',
      releaseNotes: latest.releaseNotes || '',
      updatedAt: manifest.updatedAt || manifest.publishedAt || ''
    };
  }
  const curWeb = String(currentVersion || '').trim();
  const latestWeb = manifest.website || {};
  const updateAvailable = Boolean(curWeb) && curWeb !== String(latestWeb.latestVersion);
  return {
    ok: true,
    platform: 'website',
    currentVersion: curWeb,
    latestVersion: latestWeb.latestVersion,
    buildTimestamp: latestWeb.buildTimestamp,
    updateAvailable,
    forceReload: Boolean(latestWeb.forceReload) && updateAvailable,
    releaseNotes: latestWeb.releaseNotes || '',
    updatedAt: manifest.updatedAt || ''
  };
}
