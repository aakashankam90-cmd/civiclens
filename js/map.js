import { CONFIG, SEVERITIES } from './config.js';
import { el, button } from './dom.js';
import { slaState } from './domain.js';

const GLYPHS = { Reported: '●', Triaged: 'T', Assigned: 'A', 'In Progress': '▶', Resolved: '✓' };

// A zero latitude or longitude is valid. Linked duplicate reports share their
// parent ticket's marker, and invalid coordinates must never be sent to Leaflet.
export function mapReports(reports) {
  return reports.filter(r => !r.duplicateOf && Number.isFinite(r.lat) && Number.isFinite(r.lng) &&
    Math.abs(r.lat) <= 90 && Math.abs(r.lng) <= 180);
}

// Group nearby screen points so that every ticket remains reachable at low zoom.
export function groupMapReports(reports, project, radius = 26) {
  const groups = [];
  for (const report of reports) {
    const point = project(report);
    const group = groups.find(g => Math.hypot(g.point.x - point.x, g.point.y - point.y) < radius);
    if (group) group.reports.push(report);
    else groups.push({ point, reports: [report] });
  }
  return groups;
}

export function createIssueMap(container, reports, open) {
  if (!window.L) {
    container.replaceChildren(el('p', 'Map library unavailable. Check your connection. Coordinates remain available in ticket details.'));
    return null;
  }
  const issues = mapReports(reports);
  const map = L.map(container).setView(CONFIG.center, 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 19
  }).addTo(map);
  const markers = L.layerGroup().addTo(map);
  let removed = false;
  map.on('unload', () => { removed = true; });

  function renderMarkers() {
    if (removed) return;
    markers.clearLayers();
    const groups = groupMapReports(issues, r => map.latLngToLayerPoint([r.lat, r.lng]));
    for (const group of groups) {
      const first = group.reports[0];
      const highest = group.reports.reduce((a, b) =>
        SEVERITIES.indexOf(b.severity) > SEVERITIES.indexOf(a.severity) ? b : a, first);
      const severity = SEVERITIES.includes(highest.severity) ? highest.severity : 'Low';
      const shape = first.status === 'Resolved' ? 'square' : first.status === 'Reported' ? '' : 'diamond';
      const pin = el('div', '', 'pin ' + shape + ' severity-' + severity);
      pin.append(el('span', group.reports.length > 1 ? String(group.reports.length) : GLYPHS[first.status] || '●'));
      const icon = L.divIcon({ html: pin.outerHTML, className: '', iconSize: [24, 24], iconAnchor: [12, 12] });
      const popup = el('div');
      if (group.reports.length > 1) popup.append(el('strong', group.reports.length + ' nearby issues'));
      for (const r of group.reports) {
        const entry = el('div');
        entry.append(el('strong', r.category + ' · ' + r.severity),
          el('p', r.status + ' · ' + slaState(r).label), button('View ticket', () => open(r.id)));
        popup.append(entry);
      }
      const label = group.reports.length > 1 ? group.reports.length + ' nearby issues' :
        first.category + ', ' + severity + ' severity, ' + first.status;
      L.marker([first.lat, first.lng], { icon, title: label, alt: label }).addTo(markers).bindPopup(popup, { maxHeight: 280 });
    }
  }

  map.showAllIssues = () => {
    if (removed) return;
    map.invalidateSize({ pan: false });
    if (issues.length) map.fitBounds(issues.map(r => [r.lat, r.lng]), { padding: [40, 40], maxZoom: 16 });
    else map.setView(window.civicLocation || CONFIG.center, window.civicLocation ? 16 : 13);
    renderMarkers();
  };
  map.on('zoomend', renderMarkers);
  renderMarkers();
  return map;
}

export function mapLegend() {
  const legend = el('div', '', 'legend');
  SEVERITIES.forEach(name => legend.append(el('span', name, 'badge ' + name)));
  Object.entries(GLYPHS).forEach(([status, glyph]) => {
    const label = status === 'Resolved' ? status : glyph + ' ' + status;
    legend.append(el('span', label, 'badge status-' + status.replaceAll(' ', '-')));
  });
  return legend;
}

