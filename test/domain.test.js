import test from 'node:test';
import assert from 'node:assert/strict';
import { makeReport } from '../js/config.js';
import { distanceMeters, findDuplicates, addDuplicate, slaDue, slaState, transition, citizenResponse, mergeReports, unmergeReport } from '../js/domain.js';
import { makeDemo } from '../js/demo.js';
const now = '2026-01-01T00:00:00.000Z';
const report = (extra = {}) => makeReport({ category: 'Pothole', severity: 'High', lat: 19, lng: 72, ...extra }, now);
test('haversine handles identical and separated points', () => {
  assert.equal(distanceMeters({lat:0,lng:0},{lat:0,lng:0}), 0);
  assert.ok(Math.abs(distanceMeters({lat:0,lng:0},{lat:0,lng:1})-111195) < 2);
});
test('duplicates require same category, open root and radius', () => {
  const a = report(), b = report({lat:19.01}), c = report({category:'Garbage'}), d = report({status:'Resolved'});
  const child = report(); child.duplicateOf = a.id;
  assert.deepEqual(findDuplicates([a,b,c,d,child], report()), [a]);
  assert.equal(findDuplicates([b], report(), 2000).length, 1);
  const all = [a], linked = report(); addDuplicate(all, linked, a);
  assert.equal(a.reportCount, 2); assert.equal(linked.duplicateOf, a.id);
});
test('SLA deadlines and overdue states', () => {
  assert.equal(slaDue(now, 'Critical'), '2026-01-02T00:00:00.000Z');
  const r = report();
  assert.equal(slaState(r, Date.parse(now)).label, '3d 0h left');
  assert.equal(slaState(r, Date.parse('2026-01-05')).overdue, true);
  assert.equal(slaState(r, Date.parse(r.slaDueAt) + 1).overdue, true);
  r.status = 'Resolved'; assert.equal(slaState(r).label, 'Closed');
});
test('workflow enforces roles, notes and disputes', () => {
  const r = report(), options = { severity: 'Critical', department: 'Roads/PW' };
  assert.throws(() => transition(r, 'Resolved', 'Citizen'));
  transition(r, 'Triaged', 'Ward Coordinator', options, now);
  transition(r, 'Assigned', 'Ward Coordinator', options, now);
  transition(r, 'In Progress', 'Field Department', {}, now);
  assert.throws(() => transition(r, 'Resolved', 'Field Department'));
  transition(r, 'Resolved', 'Field Department', {note:'Patched'}, now);
  assert.throws(() => citizenResponse(r, false, ''));
  citizenResponse(r, false, 'Hole remains', now);
  assert.equal(r.status, 'In Progress'); assert.equal(r.history.at(-1).note, 'Hole remains');
});
test('coordinators can override category during triage', () => {
  const r = report();
  transition(r, 'Triaged', 'Ward Coordinator', { category:'Drainage', severity:'Critical', department:'Drainage/Water' }, now);
  assert.equal(r.category, 'Drainage'); assert.equal(r.reviewed, true);
  assert.equal(r.slaDueAt, slaDue(now, 'Critical'));
});
test('merge moves children and unmerge restores counts', () => {
  const a = report(), b = report(), c = report(), all = [a,b];
  addDuplicate(all, c, b); mergeReports(all, b, a);
  assert.equal(a.reportCount, 3); assert.equal(c.duplicateOf, a.id);
  unmergeReport(all, b); assert.equal(a.reportCount, 2); assert.equal(b.duplicateOf, null);
  unmergeReport(all, c); assert.equal(a.reportCount, 1);
  assert.throws(() => mergeReports(all, a, a));
});
test('demo has twelve labelled reports with consistent links', () => {
  const all = makeDemo(Date.parse(now));
  assert.equal(all.length, 12); assert.ok(all.every(r => r.sample && r.description.startsWith('[Sample]')));
  assert.equal(all.filter(r => r.duplicateOf).length, 2);
  assert.ok(all.some(r => slaState(r, Date.parse(now)).overdue));
});
