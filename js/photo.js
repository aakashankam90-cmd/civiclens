// Read the EXIF TIFF directory inside a JPEG APP1 segment. Bounds are checked
// through DataView errors; malformed or unsupported metadata is ignored.
export async function readExif(file) {
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return {};
    let p = 2;
    while (p + 4 < v.byteLength) {
      if (v.getUint8(p) !== 255) break;
      const marker = v.getUint8(p + 1), size = v.getUint16(p + 2);
      if (size < 2 || marker === 0xda) break;
      if (marker === 0xe1 && v.getUint32(p + 4) === 0x45786966) {
        const base = p + 10, le = v.getUint16(base) === 0x4949;
        const u16 = n => v.getUint16(n, le), u32 = n => v.getUint32(n, le);
        const entries = offset => {
          const start = base + offset, count = u16(start), result = new Map();
          for (let i = 0; i < count; i++) {
            const e = start + 2 + i * 12;
            result.set(u16(e), { type: u16(e + 2), count: u32(e + 4), pos: e + 8 });
          }
          return result;
        };
        const first = entries(u32(base + 4));
        const ptr = entry => base + u32(entry.pos);
        const ascii = entry => {
          if (!entry) return '';
          const start = entry.count <= 4 ? entry.pos : ptr(entry);
          return Array.from({length: Math.min(entry.count, 100)}, (_, i) => String.fromCharCode(v.getUint8(start+i))).join('').replace(/\0/g, '');
        };
        const exif = first.has(0x8769) ? entries(u32(first.get(0x8769).pos)) : new Map();
        const gps = first.has(0x8825) ? entries(u32(first.get(0x8825).pos)) : new Map();
        const coord = (tag, ref) => {
          const e = gps.get(tag);
          if (!e) return null;
          const start = ptr(e);
          const parts = [0, 1, 2].map(i => u32(start+i*8) / u32(start+i*8+4));
          return (parts[0] + parts[1]/60 + parts[2]/3600) * (/[SW]/i.test(ascii(gps.get(ref))) ? -1 : 1);
        };
        return { date: ascii(exif.get(0x9003) || first.get(0x0132)), lat: coord(2, 1), lng: coord(4, 3) };
      }
      p += 2 + size;
    }
  } catch { /* Metadata is optional. */ }
  return {};
}

export async function loadPhoto(file) {
  if (file.type && !file.type.startsWith('image/')) throw new Error('Choose an image file.');
  const metadata = await readExif(file);
  let image, release = () => {};
  try {
    if (!globalThis.createImageBitmap) throw new Error('Bitmap decoding unavailable');
    image = await createImageBitmap(file);
    release = () => image.close();
  } catch {
    // Some mobile camera formats can be decoded by an image element only.
    const url = URL.createObjectURL(file);
    release = () => URL.revokeObjectURL(url);
    try {
      image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('This photo format could not be opened.'));
        image.src = url;
      });
    } catch (error) { release(); throw error; }
  }
  const canvas = document.createElement('canvas');
  try {
    const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error('This photo has no usable dimensions.');
    const scale = Math.min(1, 800 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally { release(); }
  return { canvas, metadata };
}

export function blurAt(canvas, x, y) {
  const ctx = canvas.getContext('2d'), radius = Math.max(18, canvas.width * 0.055);
  const left = Math.max(0, Math.floor(x - radius)), top = Math.max(0, Math.floor(y - radius));
  const width = Math.min(canvas.width - left, Math.ceil(radius * 2));
  const height = Math.min(canvas.height - top, Math.ceil(radius * 2));
  const small = document.createElement('canvas');
  small.width = 5; small.height = 5;
  small.getContext('2d').drawImage(canvas, left, top, width, height, 0, 0, 5, 5);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, 5, 5, left, top, width, height);
  ctx.imageSmoothingEnabled = true;
}
