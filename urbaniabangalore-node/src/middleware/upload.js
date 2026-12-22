import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { HttpError } from '../utils/http.js';
import { fileURLToPath } from 'node:url';

export const uploadDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'uploads');
const okTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_r, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + path.extname(f.originalname).toLowerCase()),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: (_r, f, cb) => cb(okTypes.has(f.mimetype) ? null : new HttpError(400, 'Only JPG, PNG or WEBP images are allowed'), okTypes.has(f.mimetype)),
});
export const publicUrl = (f) => `/uploads/${f.filename}`;
