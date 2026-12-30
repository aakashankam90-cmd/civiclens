import { CONFIG, SLA_HOURS, SEVERITIES, DEPARTMENTS, CATEGORIES } from './config.js';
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
export function slaDue(createdAt, severity) {
  if (!(severity in SLA_HOURS)) throw new Error('Invalid severity.');
  return new Date(Date.parse(createdAt) + SLA_HOURS[severity]*3600000).toISOString();
}
export function slaState(report, now = Date.now()) {
  if (report.status === 'Resolved') return { overdue: false, label: 'Closed' };
  const difference = Date.parse(report.slaDueAt) - now;
  const minutes = Math.ceil(Math.abs(difference)/60000) * (difference < 0 ? -1 : 1);
  const abs = Math.abs(minutes), days = Math.floor(abs/1440), hours = Math.floor((abs%1440)/60);
  const duration = days ? days + 'd ' + hours + 'h' : hours ? hours + 'h ' + (abs%60) + 'm' : abs + 'm';
  return { overdue: minutes < 0, label: minutes < 0 ? 'Overdue ' + duration : duration + ' left' };
}
export function transition(report, next, role, options = {}, now = new Date().toISOString()) {
  if (report.duplicateOf) throw new Error('Update the parent ticket instead.');
  const allowed = role === 'Ward Coordinator' ? { Reported: 'Triaged', Triaged: 'Assigned' }
    : role === 'Field Department' ? { Assigned: 'In Progress', 'In Progress': 'Resolved' } : {};
  if (allowed[report.status] !== next) throw new Error('This role cannot make that transition.');
  if (role === 'Ward Coordinator') {
    if (!SEVERITIES.includes(options.severity) || !DEPARTMENTS.includes(options.department))
      throw new Error('Select a severity and department.');
    report.severity = options.severity; report.department = options.department;
    if (options.category !== undefined) {
      if (!CATEGORIES.includes(options.category)) throw new Error('Select a valid category.');
      report.category = options.category; report.reviewed = true;
    }
    report.slaDueAt = slaDue(report.createdAt, report.severity);
  }
  if (next === 'Resolved') {
    if (!options.note?.trim()) throw new Error('A resolution note is required.');
    report.resolutionNote = options.note.trim();
  }
  report.status = next;
  historyEntry(report, next, next === 'Resolved' ? report.resolutionNote : report.department, now);
}
export function citizenResponse(report, confirmed, reason = '', now = new Date().toISOString()) {
  if (report.duplicateOf || report.status !== 'Resolved') throw new Error('Only resolved parent tickets can be reviewed.');
  if (!confirmed && !reason.trim()) throw new Error('Give a reason for reopening.');
  if (confirmed) historyEntry(report, 'Fix confirmed', '', now);
  else {
    report.status = 'In Progress';
    historyEntry(report, 'Disputed and reopened', reason.trim(), now);
  }
}
export function mergeReports(reports, child, parent) {
  if (child.id === parent.id || child.duplicateOf || parent.duplicateOf || child.status === 'Resolved' || parent.status === 'Resolved')
    throw new Error('Choose two different open parent tickets.');
  const children = reports.filter(r => r.duplicateOf === child.id);
  children.forEach(r => { r.duplicateOf = parent.id; historyEntry(r, 'Relinked', 'Linked to ' + parent.id); });
  child.duplicateOf = parent.id;
  parent.reportCount += child.reportCount;
  child.reportCount = 1;
  historyEntry(child, 'Merged', 'Linked to ' + parent.id);
  historyEntry(parent, 'Reports merged', 'Linked ' + child.id);
}
export function unmergeReport(reports, child) {
  const parent = reports.find(r => r.id === child.duplicateOf);
  if (!parent) throw new Error('Parent ticket not found.');
  parent.reportCount = Math.max(1, parent.reportCount - 1);
  child.duplicateOf = null;
  historyEntry(parent, 'Report unlinked', child.id);
  historyEntry(child, 'Unmerged', 'Previously linked to ' + parent.id);
}
