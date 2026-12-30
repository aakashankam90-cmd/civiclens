import { CONFIG, makeReport } from './config.js';
import { transition, addDuplicate } from './domain.js';
const SAMPLES = [
  ['Pothole','High','Roads/PW','Deep pothole near the junction','Abids',0.003,0.002,'Reported',90],
  ['Garbage','Medium','Sanitation','Waste piled beside the market','Koti',-0.004,0.003,'Triaged',25],
  ['Streetlight','High','Electrical','Streetlight out beside the crossing','Nampally',0.002,-0.005,'Assigned',80],
  ['Drainage','Critical','Drainage/Water','Sewage flooding the pedestrian path','Afzal Gunj',-0.006,-0.004,'In Progress',30],
  ['Pothole','Low','Roads/PW','Small road crack near the park','Basheerbagh',0.007,0.004,'Resolved',100],
  ['Garbage','High','Sanitation','Large rubbish dump near the station','Koti',-0.002,0.007,'Resolved',75],
  ['Streetlight','Medium','Electrical','Lamp post dark after sunset','Nampally',0.006,-0.006,'Reported',12],
  ['Drainage','Medium','Drainage/Water','Blocked drain outside the school','Koti',0.001,0.008,'Assigned',50],
  ['Other','Low','Roads/PW','Loose public bench needs attention','Basheerbagh',0.009,0.001,'Triaged',18],
  ['Pothole','Medium','Roads/PW','Road hole by the bus stop','Afzal Gunj',-0.008,0.002,'In Progress',40]
];
const LEGACY_CENTER = [19.076, 72.8777];
const LEGACY_WARDS = ['Central', 'Market', 'Central', 'Harbour', 'Park', 'Market', 'Park', 'Central', 'Park', 'Harbour'];

// Move only untouched, recognizable Mumbai sample coordinates. Real reports
// and edited sample locations are left alone.
export function migrateDemoLocations(reports) {
  const moved = new Map();
  const close = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 0.000001;
  const result = reports.map(report => {
    if (report.sample !== true) return report;
    const index = SAMPLES.findIndex((sample, i) =>
      report.description === '[Sample] ' + sample[3] &&
      close(report.lat, LEGACY_CENTER[0] + sample[5]) &&
      close(report.lng, LEGACY_CENTER[1] + sample[6]));
    if (index < 0) return report;
    const sample = SAMPLES[index];
    const updated = { ...report, lat: CONFIG.demoCenter[0] + sample[5], lng: CONFIG.demoCenter[1] + sample[6],
      ward: report.ward === LEGACY_WARDS[index] ? sample[4] : report.ward };
    moved.set(report.id, { before: report, after: updated });
    return updated;
  });
  if (!moved.size) return reports;
  return result.map(report => {
    const parent = moved.get(report.duplicateOf);
    if (!parent || report.sample !== true || typeof report.description !== 'string' ||
        !report.description.startsWith('[Sample] Additional observation of ') ||
        !close(report.lat, parent.before.lat + 0.0001) || !close(report.lng, parent.before.lng)) return report;
    return { ...report, lat: parent.after.lat + 0.0001, lng: parent.after.lng,
      ward: report.ward === parent.before.ward ? parent.after.ward : report.ward };
  });
}

export function makeDemo(now = Date.now()) {
  const reports = SAMPLES.map(([category,severity,department,description,ward,dy,dx,status,age]) => {
    const created = new Date(now-age*3600000).toISOString();
    const r = makeReport({ category, severity, description: '[Sample] ' + description, ward,
      lat: CONFIG.demoCenter[0]+dy, lng: CONFIG.demoCenter[1]+dx, confidence: 0.8, classifierSource: 'rules', sample: true }, created);
    const steps = ['Triaged','Assigned','In Progress','Resolved'];
    const count = ['Reported', ...steps].indexOf(status);
    for (let i = 0; i < count; i++) {
      const next = steps[i], at = new Date(Date.parse(created)+(i+1)*Math.min(2,age/6)*3600000).toISOString();
      transition(r, next, i < 2 ? 'Ward Coordinator' : 'Field Department',
        { severity, department, note: 'Sample repair completed and checked.' }, at);
    }
    return r;
  });
  for (const parent of [reports[0], reports[3]]) {
    const child = makeReport({ category: parent.category, severity: parent.severity, lat: parent.lat+0.0001,
      lng: parent.lng, ward: parent.ward, description: '[Sample] Additional observation of ' + parent.category.toLowerCase(),
      confidence: 0.8, classifierSource: 'rules', sample: true }, new Date(now-3600000).toISOString());
    addDuplicate(reports, child, parent);
  }
  return reports;
}
