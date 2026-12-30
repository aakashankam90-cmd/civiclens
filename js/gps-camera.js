import { $, el, notice } from './dom.js';

export function buildCaptureMetadata(position, capturedAt = new Date().toISOString(), source = 'browser-camera-gps') {
  const { latitude: lat, longitude: lng, accuracy } = position?.coords || {};
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 ||
      Math.abs(lng) > 180 || !Number.isFinite(accuracy) || accuracy < 0) {
    throw new Error('A usable GPS fix was not available. Try again outdoors.');
  }
  const positionTime = Number.isFinite(position.timestamp) ? position.timestamp : Date.now();
  return {
    source, lat, lng, accuracyMeters: accuracy, capturedAt,
    positionTimestamp: new Date(positionTime).toISOString()
  };
}

export function freshPosition(geolocation = globalThis.navigator?.geolocation) {
  return new Promise((resolve, reject) => {
    if (!geolocation) { reject(new Error('Location is unavailable in this browser.')); return; }
    geolocation.getCurrentPosition(resolve, error => {
      reject(new Error(error.code === 1
        ? 'Location permission was denied. Allow location access in your browser settings and retry.'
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

function withTimeout(promise, milliseconds) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Camera request timed out.')), milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function initGpsCamera(onCapture) {
  // Native capture works on phones where a browser video stream is unavailable.
  // The capture attribute is a browser hint and may also offer the photo library.
  const nativeInput = el('input');
  nativeInput.type = 'file';
  nativeInput.accept = 'image/*';
  nativeInput.setAttribute('capture', 'environment');
  nativeInput.hidden = true;
  nativeInput.setAttribute('aria-label', 'Take a photo with the device camera');

  const dialog = el('dialog');
  dialog.id = 'gps-camera-dialog';
  dialog.setAttribute('aria-labelledby', 'gps-camera-title');
  const title = el('h2', 'Capture a GPS photo');
  title.id = 'gps-camera-title';
  const hint = el('p', 'Take a photo, then allow a fresh location request. Location accuracy and time are saved with the report.', 'hint');
  const video = el('video');
  video.autoplay = true; video.playsInline = true; video.muted = true;
  video.setAttribute('aria-label', 'Live camera preview');
  const status = el('p', '', 'hint');
  status.setAttribute('role', 'status');
  const actions = el('div', '', 'actions');
  const capture = el('button', 'Capture with GPS', 'primary');
  const native = el('button', 'Use device camera');
  const retry = el('button', 'Retry camera');
  const cancel = el('button', 'Cancel');
  [capture, native, retry, cancel].forEach(b => { b.type = 'button'; });
  actions.append(capture, native, retry, cancel);
  dialog.append(title, hint, video, status, actions, nativeInput);
  document.body.append(dialog);
  let stream = null, session = 0, pendingFile = null, selectedAt = null;
  function stop() {
    session++;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null; video.srcObject = null;
  }
  function reset() {
    stop(); pendingFile = null; selectedAt = null;
    nativeInput.value = '';
  }
  async function start() {
    stop();
    const token = session;
    video.hidden = false; capture.hidden = false; capture.disabled = true;
    retry.hidden = true; native.hidden = false;
    status.textContent = 'Opening camera…';
    if (!navigator.mediaDevices?.getUserMedia) {
      video.hidden = true;
      status.textContent = 'Live preview is unavailable. Use the device camera instead.';
      retry.hidden = false; return;
    }
    try {
      const request = navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }, audio: false
      }).then(incoming => {
        if (token !== session || !dialog.open) {
          incoming.getTracks().forEach(t => t.stop());
          throw new Error('Camera request cancelled.');
        }
        return incoming;
      });
      const incoming = await withTimeout(request, 12000);
      if (token !== session || !dialog.open) { incoming.getTracks().forEach(t => t.stop()); return; }
      stream = incoming; video.srcObject = stream;
      await withTimeout(video.play(), 12000);
      if (token !== session) return;
      capture.disabled = !video.videoWidth;
      status.textContent = 'Camera ready. Capture to request your location.';
    } catch (error) {
      if (token !== session) return;
      stop(); video.hidden = true;
      status.textContent = error.message === 'Camera request timed out.'
        ? 'The camera did not respond. Try the device camera or retry the preview.'
        : 'Live camera access is unavailable. Try the device camera or retry the preview.';
      retry.hidden = false;
    }
  }
  function openLive() {
    reset();
    if (!dialog.open) dialog.showModal();
    start();
  }
  function openDevice() {
    reset();
    if (!dialog.open) dialog.showModal();
    video.hidden = true; capture.hidden = true; retry.hidden = true;
    native.hidden = false;
    status.textContent = 'Open the device camera, take a photo, then allow location access.';
  }
  function pickNative() {
    nativeInput.value = '';
    nativeInput.click();
  }
  async function attach(file, metadata, token) {
    if (token !== session || !dialog.open) return;
    dialog.close();
    if (await onCapture(file, metadata)) notice('GPS photo captured. Review the preview and location before submitting.');
  }
  async function locateNative() {
    if (!pendingFile) return;
    const token = session, file = pendingFile, time = selectedAt;
    capture.disabled = true;
    status.textContent = 'Requesting a fresh location fix…';
    try {
      const position = await freshPosition();
      const metadata = buildCaptureMetadata(position, time, 'device-camera-gps');
      await attach(file, metadata, token);
    } catch (error) {
      if (token !== session || !dialog.open) return;
      status.textContent = error.message || 'Location request failed. Please retry.';
      capture.disabled = false;
    }
  }
  $('gps-camera').addEventListener('click', () => {
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (mobile) openDevice();
    else openLive();
  });
  native.addEventListener('click', pickNative);
  nativeInput.addEventListener('change', () => {
    const file = nativeInput.files?.[0];
    if (!file) return;
    stop();
    pendingFile = file; selectedAt = new Date().toISOString();
    if (!dialog.open) dialog.showModal();
    video.hidden = true; native.hidden = true; retry.hidden = true;
    capture.hidden = false; capture.disabled = false;
    capture.textContent = 'Retry location';
    locateNative();
  });
  retry.addEventListener('click', start);
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { reset(); capture.textContent = 'Capture with GPS'; });
  window.addEventListener('pagehide', reset);
  capture.addEventListener('click', async () => {
    if (pendingFile) { locateNative(); return; }
    const token = session, capturedAt = new Date().toISOString();
    capture.disabled = true;
    status.textContent = 'Requesting a fresh GPS fix…';
    try {
      const [file, position] = await Promise.all([jpegFrame(video), freshPosition()]);
      const metadata = buildCaptureMetadata(position, capturedAt);
      await attach(file, metadata, token);
    } catch (error) {
      if (token !== session || !dialog.open) return;
      status.textContent = error.message || 'Capture failed. Please retry.';
      capture.disabled = false;
    }
  });
}

