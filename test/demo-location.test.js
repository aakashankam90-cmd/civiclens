import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/config.js';
import { makeDemo, migrateDemoLocations } from '../js/demo.js';

const oldWards = ['Central', 'Market', 'Central', 'Harbour', 'Park', 'Market', 'Park', 'Central', 'Park', 'Harbour'];

test('new demo reports are clustered in Hyderabad', () => {
  const reports = makeDemo();
  assert.deepEqual(CONFIG.demoCenter, [17.385, 78.4867]);
  assert.ok(reports.every(r => Math.abs(r.lat - 17.385) < .012 && Math.abs(r.lng - 78.4867) < .012));
  assert.ok(reports.some(r => r.ward === 'Abids'));
  assert.equal(migrateDemoLocations(reports), reports);
});

test('legacy sample locations migrate with linked reports, preserving real and edited reports', () => {
  const fresh = makeDemo();
  const old = fresh.map((r, i) => ({ ...r, lat: r.lat - CONFIG.demoCenter[0] + 19.076,
    lng: r.lng - CONFIG.demoCenter[1] + 72.8777,
    ward: i < 10 ? oldWards[i] : oldWards[fresh.findIndex(p => p.id === r.duplicateOf)] }));
  const real = { ...old[0], id: 'real', sample: false };
  const edited = { ...old[1], id: 'edited', lat: 20 };
  const migrated = migrateDemoLocations([...old, real, edited]);
  for (let i = 0; i < fresh.length; i++) {
    assert.ok(Math.abs(migrated[i].lat - fresh[i].lat) < 1e-8);
    assert.ok(Math.abs(migrated[i].lng - fresh[i].lng) < 1e-8);
    assert.equal(migrated[i].ward, fresh[i].ward);
    assert.equal(migrated[i].id, fresh[i].id);
    assert.deepEqual(migrated[i].history, fresh[i].history);
  }
  assert.equal(migrated.at(-2), real);
  assert.equal(migrated.at(-1), edited);
  assert.equal(migrateDemoLocations(migrated), migrated);
});

