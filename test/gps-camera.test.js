import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCaptureMetadata } from '../js/gps-camera.js';

test('GPS camera records coordinates, accuracy and timestamps separately from image metadata', () => {
  const capture = buildCaptureMetadata({ coords: { latitude: 17.4, longitude: 78.6, accuracy: 12 }, timestamp: 1000 }, '2026-01-01T00:00:00.000Z');
  assert.deepEqual(capture, { source: 'browser-camera-gps', lat: 17.4, lng: 78.6, accuracyMeters: 12,
    capturedAt: '2026-01-01T00:00:00.000Z', positionTimestamp: '1970-01-01T00:00:01.000Z' });
});
test('GPS camera rejects missing or invalid fixes', () => {
  for (const coords of [null, { latitude: 91, longitude: 0, accuracy: 1 },
    { latitude: 0, longitude: 181, accuracy: 1 }, { latitude: 0, longitude: 0, accuracy: -1 }]) {
    assert.throws(() => buildCaptureMetadata({ coords }));
  }
});
