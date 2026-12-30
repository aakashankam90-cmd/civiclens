import { $, el, notice } from './dom.js';

export function buildCaptureMetadata(position, capturedAt = new Date().toISOString()) {
  const { latitude: lat, longitude: lng, accuracy } = position?.coords || {};
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 ||
      Math.abs(lng) > 180 || !Number.isFinite(accuracy) || accuracy < 0) {
    throw new Error('A usable GPS fix was not available. Try again outdoors.');
  }
  const positionTime = Number.isFinite(position.timestamp) ? position.timestamp : Date.now();
  return {
    source: 'browser-camera-gps', lat, lng, accuracyMeters: accuracy, capturedAt,
    positionTimestamp: new Date(positionTime).toISOString()
  };
}

function freshPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('Location is unavailable in this browser.')); return; }
    navigator.geolocation.getCurrentPosition(resolve, error => {
      reject(new Error(error.code === 1
        ? 'Location permission was denied. Allow location access and retry.'
        : 'A GPS fix could not be obtained. Move to an open area and retry.'));
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  });
}

function jpegFrame(video) {
  return new Promise((resolve, reject) => {
    if (!video.videoWidth || !video.videoHeight) { reject(new Error('Camera is not ready yet.')); return; }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => blob
      ? resolve(new File([blob], 'gps-capture.jpg', { type: 'image/jpeg' }))
      : reject(new Error('The camera frame could not be saved.')), 'image/jpeg', .9);
  });
}

export function initGpsCamera(onCapture) {
  const dialog = el('dialog');
  dialog.id = 'gps-camera-dialog';
  dialog.setAttribute('aria-labelledby', 'gps-camera-title');
  const title = el('h2', 'Capture a GPS photo');
  title.id = 'gps-camera-title';
  const hint = el('p', 'The camera opens for a live preview. Capture requests a fresh location fix and saves its accuracy and time with the report.', 'hint');
  const video = el('video');
  video.autoplay = true; video.playsInline = true; video.muted = true;
  video.setAttribute('aria-label', 'Live camera preview');
  const status = el('p', '', 'hint');
  status.setAttribute('role', 'status');
  const actions = el('div', '', 'actions');
  const capture = el('button', 'Capture with GPS', 'primary');
  const retry = el('button', 'Retry camera');
  const cancel = el('button', 'Cancel');
  [capture, retry, cancel].forEach(b => { b.type = 'button'; });
  actions.append(capture, retry, cancel);
  dialog.append(title, hint, video, status, actions);
  document.body.append(dialog);
  let stream = null, session = 0;
  function stop() {
    session++;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null; video.srcObject = null;
  }
  async function start() {
    stop();
    const token = session;
    capture.disabled = true; retry.hidden = true;
    status.textContent = 'Opening camera…';
    if (!navigator.mediaDevices?.getUserMedia) {
      status.textContent = 'Camera access requires a supported browser on HTTPS or localhost. You can upload a photo instead.';
      retry.hidden = false; return;
    }
    try {
      const incoming = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }, audio: false
      });
      if (token !== session || !dialog.open) { incoming.getTracks().forEach(t => t.stop()); return; }
      stream = incoming; video.srcObject = stream;
      await video.play();
      if (token !== session) return;
      capture.disabled = false;
      status.textContent = 'Camera ready. Hold the device steady, then capture with GPS.';
    } catch {
      if (token !== session) return;
      if (stream) stream.getTracks().forEach(t => t.stop());
      stream = null; video.srcObject = null;
      status.textContent = 'Camera access was denied or unavailable. Check browser permissions, then retry.';
      retry.hidden = false;
    }
  }
  $('gps-camera').addEventListener('click', () => { dialog.showModal(); start(); });
  retry.addEventListener('click', start);
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', stop);
  window.addEventListener('pagehide', stop);
  capture.addEventListener('click', async () => {
    const token = session;
    capture.disabled = true;
    status.textContent = 'Requesting a fresh GPS fix…';
    try {
      const position = await freshPosition();
      if (token !== session || !dialog.open) return;
      const metadata = buildCaptureMetadata(position);
      const file = await jpegFrame(video);
      if (token !== session || !dialog.open) return;
      dialog.close();
      if (await onCapture(file, metadata)) notice('GPS photo captured. Review the preview and location before submitting.');
    } catch (error) {
      if (token !== session || !dialog.open) return;
      status.textContent = error.message || 'Capture failed. Please retry.';
      capture.disabled = false;
    }
  });
}
