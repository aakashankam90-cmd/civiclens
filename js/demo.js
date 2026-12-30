import { CONFIG, makeReport } from './config.js';
import { transition, addDuplicate } from './domain.js';
const SAMPLES = [
  ['Pothole','High','Roads/PW','Deep pothole near the junction','Central',0.003,0.002,'Reported',90],
  ['Garbage','Medium','Sanitation','Waste piled beside the market','Market',-0.004,0.003,'Triaged',25],
  ['Streetlight','High','Electrical','Streetlight out beside the crossing','Central',0.002,-0.005,'Assigned',80],
  ['Drainage','Critical','Drainage/Water','Sewage flooding the pedestrian path','Harbour',-0.006,-0.004,'In Progress',30],
  ['Pothole','Low','Roads/PW','Small road crack near the park','Park',0.007,0.004,'Resolved',100],
  ['Garbage','High','Sanitation','Large rubbish dump near the station','Market',-0.002,0.007,'Resolved',75],
  ['Streetlight','Medium','Electrical','Lamp post dark after sunset','Park',0.006,-0.006,'Reported',12],
  ['Drainage','Medium','Drainage/Water','Blocked drain outside the school','Central',0.001,0.008,'Assigned',50],
  ['Other','Low','Roads/PW','Loose public bench needs attention','Park',0.009,0.001,'Triaged',18],
  ['Pothole','Medium','Roads/PW','Road hole by the bus stop','Harbour',-0.008,0.002,'In Progress',40]
];
export function makeDemo(now = Date.now()) {
  const reports = SAMPLES.map(([category,severity,department,description,ward,dy,dx,status,age]) => {
    const created = new Date(now-age*3600000).toISOString();
    const r = makeReport({ category, severity, description: '[Sample] ' + description, ward,
      lat: CONFIG.center[0]+dy, lng: CONFIG.center[1]+dx, confidence: 0.8, classifierSource: 'rules', sample: true }, created);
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
