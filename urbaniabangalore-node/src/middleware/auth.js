import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http.js';
import { one } from '../config/db.js';

export const signToken = (u) => jwt.sign({ sub: u.id, role: u.role }, env.jwtSecret, { expiresIn: env.jwtExpires });

export async function requireAdmin(req, _res, next) {
  try {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Bearer ')) throw new HttpError(401, 'Authentication required');
    let p;
    try { p = jwt.verify(h.slice(7), env.jwtSecret); } catch { throw new HttpError(401, 'Invalid or expired token'); }
    const user = await one('SELECT id,name,email,role,is_active FROM admin_users WHERE id=?', [p.sub]);
    if (!user || !user.is_active) throw new HttpError(401, 'Account disabled');
    req.admin = user;
    next();
  } catch (e) { next(e); }
}

// Roles ranked: super_admin > manager > staff
const rank = { staff: 1, manager: 2, super_admin: 3 };
export const requireRole = (min) => (req, _res, next) =>
  rank[req.admin?.role] >= rank[min] ? next() : next(new HttpError(403, 'Insufficient permissions'));
