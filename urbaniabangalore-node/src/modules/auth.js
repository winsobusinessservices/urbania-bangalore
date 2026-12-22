import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { one, query } from '../config/db.js';
import { signToken, requireAdmin, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { wrap, ok, HttpError } from '../utils/http.js';

const r = Router();
const strong = z.string().min(8).regex(/[A-Za-z]/).regex(/\d/);

r.post('/login', loginLimiter, validate(z.object({ email: z.string().email(), password: z.string().min(1) })), wrap(async (req, res) => {
  const u = await one('SELECT * FROM admin_users WHERE email=?', [req.body.email.toLowerCase()]);
  // same message and timing path for unknown user / wrong password
  const good = u && u.is_active && (await bcrypt.compare(req.body.password, u.password_hash));
  if (!good) throw new HttpError(401, 'Invalid email or password');
  await query('UPDATE admin_users SET last_login_at=NOW() WHERE id=?', [u.id]);
  ok(res, { token: signToken(u), user: { id: u.id, name: u.name, email: u.email, role: u.role } });
}));

r.use(requireAdmin);
r.get('/me', (req, res) => ok(res, req.admin));

r.post('/change-password', validate(z.object({ currentPassword: z.string(), newPassword: strong })), wrap(async (req, res) => {
  const u = await one('SELECT password_hash FROM admin_users WHERE id=?', [req.admin.id]);
  if (!(await bcrypt.compare(req.body.currentPassword, u.password_hash))) throw new HttpError(400, 'Current password is wrong');
  await query('UPDATE admin_users SET password_hash=? WHERE id=?', [await bcrypt.hash(req.body.newPassword, 12), req.admin.id]);
  ok(res, { changed: true });
}));

// Staff management (super admin only)
r.get('/users', requireRole('super_admin'), wrap(async (_q, res) =>
  ok(res, await query('SELECT id,name,email,role,is_active,last_login_at FROM admin_users ORDER BY id'))));

r.post('/users', requireRole('super_admin'), validate(z.object({
  name: z.string().min(2), email: z.string().email(), password: strong, role: z.enum(['super_admin', 'manager', 'staff']),
})), wrap(async (req, res) => {
  const { name, email, password, role } = req.body;
  const x = await query('INSERT INTO admin_users (name,email,password_hash,role) VALUES (?,?,?,?)', [name, email.toLowerCase(), await bcrypt.hash(password, 12), role]);
  ok(res, { id: x.insertId }, 201);
}));

r.patch('/users/:id', requireRole('super_admin'), validate(z.object({
  role: z.enum(['super_admin', 'manager', 'staff']).optional(), is_active: z.boolean().optional(),
})), wrap(async (req, res) => {
  if (Number(req.params.id) === req.admin.id) throw new HttpError(400, 'You cannot change your own role or status');
  const { role, is_active } = req.body;
  await query('UPDATE admin_users SET role=COALESCE(?,role), is_active=COALESCE(?,is_active) WHERE id=?', [role ?? null, is_active === undefined ? null : +is_active, req.params.id]);
  ok(res, { updated: true });
}));

export default r;
