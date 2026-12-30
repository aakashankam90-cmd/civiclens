import { CONFIG } from './config.js';
export function distanceMeters(a, b) {
  const rad = n => n * Math.PI / 180;
  const dLat = rad(b.lat-a.lat), dLng = rad(b.lng-a.lng);
  const h = Math.sin(dLat/2)**2 + Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}
export function findDuplicates(reports, candidate, radius = CONFIG.duplicateRadiusMeters) {
  return reports.filter(r => !r.duplicateOf && r.status !== 'Resolved' && r.category === candidate.category &&
    distanceMeters(r, candidate) <= radius).sort((a,b) => distanceMeters(a,candidate)-distanceMeters(b,candidate));
}
export function historyEntry(report, action, note = '', now = new Date().toISOString()) {
  report.updatedAt = now;
  report.history.push({ at: now, action, note });
}
export function addDuplicate(reports, child, parent) {
  if (parent.duplicateOf || parent.status === 'Resolved') throw new Error('Choose an open parent report.');
  child.duplicateOf = parent.id;
  parent.reportCount++;
  historyEntry(child, 'Marked duplicate', 'Linked to ' + parent.id);
  historyEntry(parent, 'Additional report', 'Linked ' + child.id);
  reports.push(child);
}
