/**
 * Shrinks big photos before upload (long side 2000px, JPEG), so receipts stay sharp but small.
 * Hosts like Vercel cap a request at about 4.5 MB, and phone photos are often bigger than that.
 * PDFs and small images are sent as they are; anything the browser can't decode is left alone.
 */
const MAX_SIDE = 2000;

export async function shrinkImage(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 900 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return file;
  }
}

/** Largest total upload that fits in one request on every host Orbit supports. */
export const MAX_UPLOAD_TOTAL = 4 * 1024 * 1024;
