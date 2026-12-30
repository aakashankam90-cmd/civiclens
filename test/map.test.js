import test from 'node:test';
import assert from 'node:assert/strict';
import { mapReports, groupMapReports } from '../js/map.js';
import { makeDemo } from '../js/demo.js';

test('map includes valid root tickets at zero coordinates and excludes invalid or linked reports', () => {
  const reports = [
    { id: 'zero', lat: 0, lng: 0 },
    { id: 'edge', lat: -90, lng: 180 },
    { id: 'duplicate', lat: 1, lng: 1, duplicateOf: 'zero' },
    { id: 'missing', lat: null, lng: 0 },
    { id: 'invalid', lat: 91, lng: 0 },
    { id: 'nan', lat: NaN, lng: 0 }
  ];
  assert.deepEqual(mapReports(reports).map(r => r.id), ['zero', 'edge']);
});

test('nearby and identical map points remain accessible through groups', () => {
  const reports = [{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 8, y: 2 }, { x: 50, y: 1 }];
  const groups = groupMapReports(reports, r => r);
  assert.deepEqual(groups.map(g => g.reports.length), [3, 1]);
  assert.equal(groups.flatMap(g => g.reports).length, reports.length);
});

test('all root demo tickets have map coordinates', () => {
  const reports = makeDemo();
  assert.equal(mapReports(reports).length, reports.filter(r => !r.duplicateOf).length);
});

