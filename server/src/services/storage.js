/**
 * Invoice file storage inside MongoDB (GridFS bucket "invoices").
 * Keeps receipts in the same database as everything else, so a hosted server with a
 * throwaway disk (like Render's free tier) never loses them, and no extra account is needed.
 * Files saved by older versions on disk (server/uploads) are still served as a fallback.
 */
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { config } from '../config.js';

let bucket;
const getBucket = () => (bucket ||= new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'invoices' }));

export function saveFile(filename, buffer, mimeType) {
  return new Promise((resolve, reject) => {
    const stream = getBucket().openUploadStream(filename, { metadata: { mimeType } });
    stream.on('error', reject).on('finish', resolve);
    stream.end(buffer);
  });
}

export async function deleteFile(filename) {
  const name = path.basename(filename);
  try {
    const files = await getBucket().find({ filename: name }, { projection: { _id: 1 } }).toArray();
    await Promise.all(files.map((f) => getBucket().delete(f._id)));
  } catch { /* already gone */ }
  await fs.promises.unlink(path.join(config.uploadDir, name)).catch(() => {});
}

/** A readable stream for the file, or null if it can't be found anywhere. */
export async function openFile(filename) {
  const name = path.basename(filename);
  const found = await getBucket().find({ filename: name }, { limit: 1, projection: { _id: 1 } }).toArray();
  if (found.length) return getBucket().openDownloadStream(found[0]._id);
  const disk = path.join(config.uploadDir, name);
  return fs.existsSync(disk) ? fs.createReadStream(disk) : null;
}
