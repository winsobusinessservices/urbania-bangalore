import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const make = (windowMin, max, message) => rateLimit({
  windowMs: windowMin * 60_000, max, standardHeaders: true, legacyHeaders: false,
  skip: () => !env.isProd && process.env.DISABLE_RATE_LIMIT === '1', // for automated tests only; ignored in production
  message: { success: false, message },
});
export const apiLimiter = make(1, 240, 'Too many requests, slow down');
export const loginLimiter = make(15, 10, 'Too many login attempts, try again later');
export const bookingLimiter = make(60, 15, 'Too many booking requests, try again later');
export const estimateLimiter = make(1, 60, 'Too many estimate requests');
export const autocompleteLimiter = make(1, 120, 'Too many searches, slow down');
