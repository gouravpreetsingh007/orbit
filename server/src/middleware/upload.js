import crypto from 'node:crypto';
import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from '../utils/httpError.js';
import { saveFile, deleteFile } from '../services/storage.js';

const ALLOWED = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['image/heic', '.heic'],
  ['application/pdf', '.pdf'],
]);

const parse = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 5 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) return cb(null, true);
    cb(new HttpError(415, 'Invoices must be an image (JPG, PNG, WEBP, GIF, HEIC) or a PDF'));
  },
});

/** Parses up to `max` files from `field` and stores them in the database. Each file gets a `filename`. */
export const upload = {
  array: (field, max) => [
    parse.array(field, max),
    async (req, _res, next) => {
      const saved = [];
      try {
        for (const f of req.files || []) {
          f.filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ALLOWED.get(f.mimetype)}`;
          await saveFile(f.filename, f.buffer, f.mimetype);
          saved.push(f.filename);
          f.buffer = undefined;
        }
        next();
      } catch (err) {
        await Promise.all(saved.map(deleteFile));
        next(err);
      }
    },
  ],
};

export const removeFile = deleteFile;
