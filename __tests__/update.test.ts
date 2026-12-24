import { parseUpdateManifest } from '../src/services/updateService';

const app = { versionCode: 105, versionName: '1.0.5', updateRepo: 'Owner/ConnectCall' };
const manifest = {
  versionCode: 106,
  versionName: '1.0.6',
  apkUrl: 'https://github.com/Owner/ConnectCall/releases/download/v1.0.6/ConnectCall.apk',
  notes: 'Bug fixes',
};

test('offers a newer release', () => {
  expect(parseUpdateManifest(manifest, app)).toEqual(manifest);
});

test('ignores the same or an older release', () => {
  expect(parseUpdateManifest({ ...manifest, versionCode: 105 }, app)).toBeNull();
  expect(parseUpdateManifest({ ...manifest, versionCode: 104 }, app)).toBeNull();
});

test('rejects malformed data and APKs hosted elsewhere', () => {
  expect(() => parseUpdateManifest({}, app)).toThrow();
  expect(() =>
    parseUpdateManifest({ ...manifest, apkUrl: 'https://evil.example/a.apk' }, app),
  ).toThrow();
});
