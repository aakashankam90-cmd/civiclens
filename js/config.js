export const CONFIG = Object.freeze({
  center: [19.076, 72.8777],
  demoCenter: [17.3850, 78.4867],
  duplicateRadiusMeters: 50,
  storageKey: 'civiclens.v1',
  modelTimeoutMs: 15000
});
export const CATEGORIES = ['Pothole', 'Garbage', 'Streetlight', 'Drainage', 'Other'];
export const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
export const STATUSES = ['Reported', 'Triaged', 'Assigned', 'In Progress', 'Resolved'];
export const DEPARTMENTS = ['Roads/PW', 'Sanitation', 'Electrical', 'Drainage/Water'];
export const SLA_HOURS = { Low: 336, Medium: 168, High: 72, Critical: 24 };
export function makeReport(values, now = new Date().toISOString()) {
  return {
    id: crypto.randomUUID(), createdAt: now, updatedAt: now,
    category: 'Other', severity: 'Medium', confidence: 0, classifierSource: 'rules',
    lat: null, lng: null, ward: '', description: '', contact: '', photoDataUrl: '',
    duplicateOf: null, reportCount: 1, status: 'Reported', department: '',
    slaDueAt: new Date(Date.parse(now) + SLA_HOURS[values.severity || 'Medium'] * 3600000).toISOString(),
    resolutionNote: '', history: [{ at: now, action: 'Reported', note: '' }],
    ...values
  };
}
