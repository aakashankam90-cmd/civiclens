import { CONFIG, makeReport } from './config.js';
import { storage } from './storage.js';
import { loadPhoto, blurAt } from './photo.js';
import { $, notice } from './dom.js';

export function initIntake(onSubmit, classify) {
  let canvas = null, map = null, marker = null, photoVersion = 0;
  const preview = $('preview');
  const photoData = () => canvas ? canvas.toDataURL('image/jpeg', 0.78) : '';
  window.civicPhotoData = photoData;
  function setPosition(lat, lng) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
    $('lat').value = lat.toFixed(6); $('lng').value = lng.toFixed(6);
    if (marker) marker.setLatLng([lat, lng]);
  }
  function initMap() {
    if (map) { map.invalidateSize(); return; }
    if (!window.L) return;
    map = L.map('intake-map').setView(CONFIG.center, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(map);
    marker = L.marker([+$('lat').value, +$('lng').value], { draggable: true }).addTo(map);
    marker.on('dragend', () => { const p = marker.getLatLng(); setPosition(p.lat, p.lng); });
    map.on('click', e => setPosition(e.latlng.lat, e.latlng.lng));
  }
  function clearPhoto() {
    photoVersion++; canvas = null; preview.hidden = true;
    $('photo').value = ''; $('metadata').textContent = ''; $('clear-photo').hidden = true;
    document.dispatchEvent(new Event('photo-edited'));
  }
  setPosition(...CONFIG.center);
  $('lat').addEventListener('change', () => setPosition(+$('lat').value, +$('lng').value));
  $('lng').addEventListener('change', () => setPosition(+$('lat').value, +$('lng').value));
  $('photo').addEventListener('change', async () => {
    const file = $('photo').files[0], version = ++photoVersion;
    canvas = null; preview.hidden = true;
    if (!file) { clearPhoto(); return; }
    $('metadata').textContent = 'Preparing photo…';
    try {
      const result = await loadPhoto(file);
      if (version !== photoVersion) return;
      canvas = result.canvas;
      preview.width = canvas.width; preview.height = canvas.height;
      preview.getContext('2d').drawImage(canvas, 0, 0);
      preview.hidden = false; $('clear-photo').hidden = false;
      const m = result.metadata;
      $('metadata').textContent = m.date ? 'Photo date (unverified): ' + m.date : 'No usable photo date found.';
      if (Number.isFinite(m.lat) && Number.isFinite(m.lng)) {
        setPosition(m.lat, m.lng);
        if (map) map.setView([m.lat, m.lng], 16);
        $('metadata').textContent += ' GPS location selected from photo.';
      }
    } catch { clearPhoto(); notice('This image could not be opened. Try a JPEG or PNG.', true); }
  });
  preview.addEventListener('click', e => {
    if (!canvas) return;
    const r = preview.getBoundingClientRect();
    blurAt(canvas, (e.clientX-r.left)*canvas.width/r.width, (e.clientY-r.top)*canvas.height/r.height);
    preview.getContext('2d').drawImage(canvas, 0, 0);
    document.dispatchEvent(new Event('photo-edited'));
  });
  $('clear-photo').addEventListener('click', clearPhoto);
  $('locate').addEventListener('click', () => {
    if (!navigator.geolocation) { notice('Geolocation is unavailable. Select a point on the map or enter coordinates.', true); return; }
    notice('Requesting location…');
    navigator.geolocation.getCurrentPosition(p => {
      setPosition(p.coords.latitude, p.coords.longitude);
      if (map) map.setView([p.coords.latitude, p.coords.longitude], 16);
      notice('Location updated.');
    }, () => notice('Location was denied or unavailable. Select a point on the map or enter coordinates.', true), { timeout: 10000 });
  });
  $('report-form').addEventListener('submit', async e => {
    e.preventDefault();
    const submit = $('report-form').querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const result = await classify(photoData());
      const report = makeReport({
        ...result, lat: +$('lat').value, lng: +$('lng').value,
        description: $('description').value.trim(), ward: $('ward').value.trim(),
        contact: $('contact').value.trim(), photoDataUrl: photoData()
      });
      if (!report.description) throw new Error('Enter a description.');
      if (await onSubmit(report)) {
        $('report-form').reset(); clearPhoto(); setPosition(...CONFIG.center);
        $('classification').replaceChildren();
        $('description').dispatchEvent(new Event('input'));
        if (map) map.setView(CONFIG.center, 13);
      }
    } catch (error) { notice(error.message, true); }
    finally { submit.disabled = false; }
  });
  return { initMap, setPosition };
}
