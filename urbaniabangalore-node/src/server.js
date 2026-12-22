import { app } from './app.js';
import { env } from './config/env.js';
if (env.isProd && env.jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 chars in production');
import { startReminders } from './utils/reminders.js';
app.listen(env.port, () => { console.log(`Urbania API on :${env.port}`); startReminders(); });
