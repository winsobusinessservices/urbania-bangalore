import 'dotenv/config';

const req = (k, d) => {
  const v = process.env[k] ?? d;
  if (v === undefined) throw new Error(`Missing env ${k}`);
  return v;
};

export const env = {
  port: Number(req('PORT', 8083)),
  isProd: process.env.NODE_ENV === 'production',
  db: {
    host: req('DB_HOST', 'localhost'),
    port: Number(req('DB_PORT', 3306)),
    user: req('DB_USER', 'root'),
    password: req('DB_PASSWORD', ''),
    database: req('DB_NAME', 'urbania_bangalore'),
    // MySQL 8 (caching_sha2_password) needs this when the server's password cache is empty and the link has no TLS.
    // Safe on this machine (traffic never leaves it); for a remote DB use TLS, or set DB_ALLOW_PUBLIC_KEY_RETRIEVAL=1 knowingly.
    allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(req('DB_HOST', 'localhost')) || process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
  },
  jwtSecret: req('JWT_SECRET', process.env.NODE_ENV === 'production' ? undefined : 'dev-secret'),
  jwtExpires: req('JWT_EXPIRES_IN', '8h'),
  corsOrigins: req('CORS_ORIGINS', 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
  googleKey: process.env.GOOGLE_MAPS_SERVER_KEY || '',
  // Without a Google key we can only estimate straight-line distance. That is never done silently:
  // it is off in production unless explicitly enabled, and every such route is flagged approximate.
  allowApproxRoutes: (process.env.ALLOW_APPROX_ROUTES ?? (process.env.NODE_ENV === 'production' ? 'false' : 'true')) === 'true',
};
