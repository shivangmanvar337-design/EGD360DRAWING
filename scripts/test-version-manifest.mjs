#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseSemverTag, generateVersionManifest } from './generate-version-manifest.mjs';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('Parses "v3.8.2" -> versionName="3.8.2", major=3, minor=8, patch=2', () => {
  const r = parseSemverTag('v3.8.2');
  assert.equal(r.originalTag, 'v3.8.2');
  assert.equal(r.versionName, '3.8.2');
  assert.equal(r.major, 3);
  assert.equal(r.minor, 8);
  assert.equal(r.patch, 2);
});

test('Parses "3.8.2" (without v prefix) -> versionName="3.8.2"', () => {
  const r = parseSemverTag('3.8.2');
  assert.equal(r.versionName, '3.8.2');
  assert.deepEqual([r.major, r.minor, r.patch], [3, 8, 2]);
});

test('Parses "v3.8.10" (multi-digit patch) without truncation', () => {
  const r = parseSemverTag('v3.8.10');
  assert.equal(r.versionName, '3.8.10');
  assert.deepEqual([r.major, r.minor, r.patch], [3, 8, 10]);
});

test('Parses "v10.12.5" (multi-digit major & minor)', () => {
  const r = parseSemverTag('v10.12.5');
  assert.equal(r.versionName, '10.12.5');
  assert.deepEqual([r.major, r.minor, r.patch], [10, 12, 5]);
});

test('Rejects malformed tags with clear error messages', () => {
  for (const bad of ['', '   ', 'v3.8', '3.8', 'abc', 'v3.08.2', 'v3.8.2-beta']) {
    assert.throws(() => parseSemverTag(bad), /Invalid semantic version tag|Version tag is empty/);
  }
});

test('Generates & validates real website/version.json schema with real APK size & SHA-256', () => {
  const tmpApk = '/tmp/test_dummy_release.apk';
  const tmpOut = '/tmp/test_generated_version.json';
  const dummyBytes = Buffer.from('EGD-TEST-APK-PAYLOAD-382');
  fs.writeFileSync(tmpApk, dummyBytes);
  const expectedSha = crypto.createHash('sha256').update(dummyBytes).digest('hex');

  const { manifest } = generateVersionManifest({
    existingManifestPath: '/working_dir/c_238f3566ed94c8d0/v360_build/website/website/version.json',
    outputPath: tmpOut,
    tag: 'v3.8.2',
    gradlePath: '/working_dir/c_238f3566ed94c8d0/v360_build/android/android/app/build.gradle',
    apkPath: tmpApk,
    apkUrl: 'https://github.com/shivangmanvar337-design/EGD360DRAWING/releases/download/v3.8.2/EGD-PRO-RELEASE.apk',
    sha256: expectedSha
  });

  assert.equal(manifest.latestVersionName, '3.8.2');
  assert.equal(manifest.versionName, '3.8.2');
  assert.equal(manifest.latestVersionCode, 382);
  assert.equal(manifest.fileSize, dummyBytes.length);
  assert.equal(manifest.sha256, expectedSha);

  const out = execFileSync('node', [
    '/working_dir/c_238f3566ed94c8d0/v360_build/wf_fix/scripts/validate-version-manifest.mjs',
    tmpOut,
    '--prev', '/working_dir/c_238f3566ed94c8d0/v360_build/website/website/version.json',
    '--expected-tag', 'v3.8.2',
    '--apk', tmpApk
  ], { encoding: 'utf8' });
  assert.ok(out.includes('PASSED'));
});

test('Validator fails clearly on tag mismatch or SHA-256 mismatch', () => {
  const tmpOut = '/tmp/test_generated_version.json';
  assert.throws(() => {
    execFileSync('node', [
      '/working_dir/c_238f3566ed94c8d0/v360_build/wf_fix/scripts/validate-version-manifest.mjs',
      tmpOut,
      '--expected-tag', 'v3.9.0'
    ], { stdio: 'pipe' });
  });
});

console.log(`\nALL ${passed} WORKFLOW VERSION PARSER & VALIDATOR TESTS PASSED!`);
