import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { env } from '../src/config/env.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const { database, ...conn } = env.db;

async function connect() {
  // 1) normal case: database already exists and the user can use it
  try {
    return await mysql.createConnection({ ...conn, database, multipleStatements: true });
  } catch (e) {
    if (e.code !== 'ER_BAD_DB_ERROR') throw e;
  }
  // 2) database missing: try to create it (needs CREATE privilege)
  const c = await mysql.createConnection({ ...conn, multipleStatements: true });
  try {
    await c.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } catch (e) {
    if (e.code === 'ER_DBACCESS_DENIED_ERROR' || e.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error(`\nUser "${conn.user}" cannot create database "${database}".\nRun this once as a MySQL admin (root), then re-run the migration:\n\n` +
        `  CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\n` +
        `  GRANT ALL PRIVILEGES ON \`${database}\`.* TO '${conn.user}'@'localhost';\n  FLUSH PRIVILEGES;\n`);
      process.exit(1);
    }
    throw e;
  }
  await c.query(`USE \`${database}\``);
  return c;
}

const c = await connect();
await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(190) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
const [done] = await c.query('SELECT name FROM schema_migrations');
const applied = new Set(done.map((r) => r.name));

for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  if (applied.has(f)) continue;
  console.log('applying', f);
  await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
  await c.query('INSERT INTO schema_migrations (name) VALUES (?)', [f]);
}
console.log('migrations up to date');
await c.end();
