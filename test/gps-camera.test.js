import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCaptureMetadata, freshPosition, initGpsCamera } from '../js/gps-camera.js';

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

test('requests a fresh high-accuracy fix and reports denied permission', async () => {
  const position = { coords: { latitude: 17, longitude: 78, accuracy: 8 }, timestamp: 123 };
  let options;
  const result = await freshPosition({
    getCurrentPosition(success, failure, opts) { options = opts; success(position); }
  });
  assert.equal(result, position);
  assert.deepEqual(options, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  await assert.rejects(freshPosition({
    getCurrentPosition(success, failure) { failure({ code: 1 }); }
  }), /permission was denied/);
});

test('native camera metadata identifies the location source separately', () => {
  const capture = buildCaptureMetadata({ coords: { latitude: 17, longitude: 78, accuracy: 8 }, timestamp: 123 },
    '2026-01-01T00:00:00.000Z', 'device-camera-gps');
  assert.equal(capture.source, 'device-camera-gps');
  assert.equal(capture.accuracyMeters, 8);
});

test('mobile camera flow attaches a selected photo with a fresh location', async t => {
  class Element {
    constructor(tag) { this.tag = tag; this.events = {}; this.children = []; }
    setAttribute() {}
    append(...children) { this.children.push(...children); }
    addEventListener(name, fn) { this.events[name] = fn; }
    emit(name) { return this.events[name]?.(); }
    showModal() { this.open = true; }
    close() { this.open = false; this.emit('close'); }
    click() { this.emit('click'); }
  }
  const trigger = new Element('button'), body = new Element('body');
  const globals = {
    document: { createElement: tag => new Element(tag), getElementById: () => trigger, body },
    window: { addEventListener() {} },
    navigator: { userAgent: 'Android', platform: '', geolocation: {
      getCurrentPosition: success => success({ coords: { latitude: 17, longitude: 78, accuracy: 9 }, timestamp: 123 })
    } }
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
  }
  let attached;
  initGpsCamera(async (file, metadata) => { attached = { file, metadata }; return true; });
  const dialog = body.children[0], input = dialog.children.at(-1);
  trigger.click();
  assert.equal(dialog.open, true);
  const file = { name: 'photo.jpg' };
  input.files = [file]; input.emit('change');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(attached.file, file);
  assert.equal(attached.metadata.source, 'device-camera-gps');
  assert.equal(attached.metadata.accuracyMeters, 9);
  assert.equal(dialog.open, false);
});
