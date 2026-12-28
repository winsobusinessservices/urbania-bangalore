import { ZodError } from 'zod';
import { HttpError } from '../utils/http.js';

export const notFound = (req, res) => res.status(404).json({ success: false, message: 'Not found' });

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ success: false, message: 'Validation failed',
      errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
  }
  if (err.name === 'MulterError') return res.status(400).json({ success: false, message: err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large (max 5 MB)' : 'Upload failed: ' + err.message });
  if (err instanceof HttpError) return res.status(err.status).json({ success: false, message: err.message, details: err.details });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Duplicate value' });
  if (err.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ success: false, message: 'Referenced record does not exist' });
  console.error(err);
  res.status(500).json({ success: false, message: 'Internal server error' });
}
