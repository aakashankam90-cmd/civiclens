import { CONFIG, makeReport } from './config.js';
import { storage } from './storage.js';
import { loadPhoto, blurAt } from './photo.js';
import { $, notice } from './dom.js';
import { initGpsCamera } from './gps-camera.js';
import { assessPhoto, photoValidationMessage } from './classifier.js';

export function initIntake(onSubmit, classify, isReady) {
  let canvas = null, map = null, marker = null, photoVersion = 0, blurPoint = null;
  let locationChosen = false, locationRequest = 0, photoCapture = null;
  window.civicLocation = null;
  window.civicPhotoAssessment = null;
  const preview = $('preview');
  const photoData = () => canvas ? canvas.toDataURL('image/jpeg', 0.78) : '';
  window.civicPhotoData = photoData;
  function setPosition(lat, lng, chosen = true) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
    if (chosen) locationChosen = true;
    $('lat').value = lat.toFixed(6); $('lng').value = lng.toFixed(6);
    if (marker) marker.setLatLng([lat, lng]);
  }
  function initMap() {
    if (map) { map.invalidateSize(); return; }
    if (!window.L) {
      $('intake-map').textContent = 'Map unavailable. Enter latitude and longitude below.';
      return;
    }
    map = L.map('intake-map').setView([+$('lat').value, +$('lng').value], window.civicLocation ? 16 : 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(map);
    marker = L.marker([+$('lat').value, +$('lng').value], { draggable: true }).addTo(map);
    marker.on('dragend', () => { const p = marker.getLatLng(); setPosition(p.lat, p.lng); });
    map.on('click', e => setPosition(e.latlng.lat, e.latlng.lng));
  }
  function clearPhoto() {
    photoVersion++; canvas = null; photoCapture = null; window.civicPhotoAssessment = null; preview.hidden = true;
    $('photo').value = ''; $('metadata').textContent = ''; $('clear-photo').hidden = true;
    $('retry-photo-check').hidden = true; $('retry-photo-check').disabled = false;
    $('classify').disabled = false;
    $('report-form').querySelector('[type="submit"]').disabled = false;
    document.dispatchEvent(new Event('photo-edited'));
  }
  setPosition(...CONFIG.center, false);
  $('lat').addEventListener('change', () => setPosition(+$('lat').value, +$('lng').value));
  $('lng').addEventListener('change', () => setPosition(+$('lat').value, +$('lng').value));
  async function preparePhoto(file, capture = null) {
    const version = ++photoVersion;
    photoCapture = capture;
    canvas = null; window.civicPhotoAssessment = null; preview.hidden = true;
    $('retry-photo-check').hidden = true; $('retry-photo-check').disabled = false;
    document.dispatchEvent(new Event('photo-edited'));
    if (!file) { clearPhoto(); return; }
    $('classify').disabled = true;
    $('report-form').querySelector('[type="submit"]').disabled = true;
    $('metadata').textContent = 'Preparing photo…';
    try {
      const result = await loadPhoto(file);
      if (version !== photoVersion) return;
      $('metadata').textContent = 'Checking photo relevance… The first check may take up to 60 seconds.';
      const assessment = await assessPhoto(result.canvas.toDataURL('image/jpeg', 0.78));
      if (version !== photoVersion) return;
      if (assessment.status === 'invalid') {
        clearPhoto();
        $('metadata').textContent = photoValidationMessage;
        notice(photoValidationMessage, true);
        return;
      }
      window.civicPhotoAssessment = assessment;
      $('retry-photo-check').hidden = assessment.status !== 'unverified';
      canvas = result.canvas;
      blurPoint = { x: canvas.width/2, y: canvas.height/2 };
      preview.width = canvas.width; preview.height = canvas.height;
      preview.getContext('2d').drawImage(canvas, 0, 0);
      preview.hidden = false; $('clear-photo').hidden = false;
      const m = result.metadata;
      $('metadata').textContent = capture
        ? 'GPS camera capture · ' + new Date(capture.capturedAt).toLocaleString() + ' · accuracy ±' + Math.round(capture.accuracyMeters) + ' m'
        : m.date ? 'Photo date (unverified): ' + m.date : 'No usable photo date found.';
      $('metadata').textContent += assessment.status === 'related' ? ' · Civic relevance suggested by AI.' :
        assessment.status === 'unverified' ? ' · Check unavailable. Flagged for human review; you can retry.' :
        ' · Photo relevance needs human review.';
      if (!capture && Number.isFinite(m.lat) && Number.isFinite(m.lng)) {
        setPosition(m.lat, m.lng);
        if (map) map.setView([m.lat, m.lng], 16);
        $('metadata').textContent += ' GPS location selected from photo.';
      }
    } catch {
      if (version === photoVersion) { clearPhoto(); notice('This image could not be opened. Try a JPEG or PNG.', true); }
    } finally {
      if (version === photoVersion) {
        $('classify').disabled = false;
        $('report-form').querySelector('[type="submit"]').disabled = false;
      }
    }
  }
  $('photo').addEventListener('change', () => preparePhoto($('photo').files[0]));
  $('retry-photo-check').addEventListener('click', async () => {
    if (!canvas) return;
    const version = ++photoVersion;
    $('retry-photo-check').disabled = true;
    $('classify').disabled = true;
    $('report-form').querySelector('[type="submit"]').disabled = true;
    window.civicPhotoAssessment = null;
    document.dispatchEvent(new Event('photo-edited'));
    $('metadata').textContent = 'Checking photo relevance…';
    const assessment = await assessPhoto(photoData());
    if (version !== photoVersion) return;
    if (assessment.status === 'invalid') {
      clearPhoto();
      $('metadata').textContent = photoValidationMessage;
      notice(photoValidationMessage, true);
    } else {
      window.civicPhotoAssessment = assessment;
      $('metadata').textContent = assessment.status === 'related' ? 'Civic relevance suggested by AI.' :
        assessment.status === 'review' ? 'Photo relevance needs human review.' :
        'Check unavailable. Flagged for human review; you can retry.';
      $('retry-photo-check').hidden = assessment.status !== 'unverified';
    }
    $('retry-photo-check').disabled = false;
    $('classify').disabled = false;
    $('report-form').querySelector('[type="submit"]').disabled = false;
  });
  initGpsCamera(async (file, capture) => {
    $('photo').value = '';
    ++locationRequest;
    await preparePhoto(file, capture);
    if (canvas && photoCapture === capture) {
      setPosition(capture.lat, capture.lng);
      if (map) map.setView([capture.lat, capture.lng], 16);
      return true;
    }
    return false;
  });
  preview.addEventListener('click', e => {
    if (!canvas) return;
    const r = preview.getBoundingClientRect();
    blurAt(canvas, (e.clientX-r.left)*canvas.width/r.width, (e.clientY-r.top)*canvas.height/r.height);
    preview.getContext('2d').drawImage(canvas, 0, 0);
    document.dispatchEvent(new Event('photo-edited'));
  });
  preview.addEventListener('keydown', e => {
    if (!canvas || !blurPoint) return;
    const moves = { ArrowLeft: [-12,0], ArrowRight: [12,0], ArrowUp: [0,-12], ArrowDown: [0,12] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx,dy] = moves[e.key];
      blurPoint.x = Math.max(0, Math.min(canvas.width-1, blurPoint.x+dx));
      blurPoint.y = Math.max(0, Math.min(canvas.height-1, blurPoint.y+dy));
      const ctx = preview.getContext('2d');
      ctx.drawImage(canvas, 0, 0); ctx.strokeStyle = getComputedStyle(preview).getPropertyValue('--focus').trim(); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(blurPoint.x, blurPoint.y, 14, 0, Math.PI*2); ctx.stroke();
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault(); blurAt(canvas, blurPoint.x, blurPoint.y);
      preview.getContext('2d').drawImage(canvas, 0, 0);
      document.dispatchEvent(new Event('photo-edited'));
      notice('Blur applied at the selected point.');
    }
  });
  $('clear-photo').addEventListener('click', clearPhoto);
  function requestLocation(manual = false) {
    const request = ++locationRequest;
    if (manual) locationChosen = true;
    if (!navigator.geolocation) {
      if (manual) notice('Geolocation is unavailable. Select a point on the map or enter coordinates.', true);
      return;
    }
    if (manual) notice('Requesting location…');
    navigator.geolocation.getCurrentPosition(p => {
      if (request !== locationRequest) return;
      const position = [p.coords.latitude, p.coords.longitude];
      if (!Number.isFinite(position[0]) || !Number.isFinite(position[1]) || Math.abs(position[0]) > 90 || Math.abs(position[1]) > 180) return;
      window.civicLocation = position;
      window.dispatchEvent(new CustomEvent('civic-location-ready', { detail: position }));
      if (manual || !locationChosen) {
        setPosition(...position, manual);
        if (map) map.setView(position, 16);
      }
      if (manual) notice('Location updated.');
    }, () => {
      if (request === locationRequest && manual) notice('Location was denied or unavailable. Select a point on the map or enter coordinates.', true);
    }, { timeout: 10000, maximumAge: 300000 });
  }
  $('locate').addEventListener('click', () => requestLocation(true));
  requestLocation();
  $('report-form').addEventListener('submit', async e => {
    e.preventDefault();
    const submit = $('report-form').querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const wasReady = isReady();
      const result = await classify(photoData());
      if (!wasReady) {
        notice('Review the suggested category and severity, then submit your report.');
        return;
      }
      const report = makeReport({
        ...result, lat: +$('lat').value, lng: +$('lng').value,
        description: $('description').value.trim(), ward: $('ward').value.trim(),
        contact: $('contact').value.trim(), photoDataUrl: photoData(),
        photoCapture: canvas ? photoCapture : null,
        photoVerification: canvas ? window.civicPhotoAssessment?.status || 'unverified' : null
      });
      if (!report.description) throw new Error('Enter a description.');
      if (await onSubmit(report)) {
        $('report-form').reset(); clearPhoto(); locationChosen = false;
        const center = window.civicLocation || CONFIG.center;
        setPosition(...center, false);
        $('classification').replaceChildren();
        $('description').dispatchEvent(new Event('input'));
        if (map) map.setView(center, window.civicLocation ? 16 : 13);
      }
    } catch (error) { notice(error.message, true); }
    finally { submit.disabled = false; }
  });
  return { initMap, setPosition };
}
