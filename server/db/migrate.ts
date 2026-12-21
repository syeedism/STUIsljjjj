import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrate() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.log('DATABASE_URL not set — skipping Neon PostgreSQL migration (in-memory preview mode).');
    return;
  }

  const sqlPath = path.resolve(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(sqlPath, 'utf8');

  const pool = new pg.Pool({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
      ? false
      : { rejectUnauthorized: true },
    max: 3,
  });

  try {
    console.log('Applying HourDrop Studio schema to Neon PostgreSQL...');
    await pool.query(schemaSql);
    console.log('Migration complete.');
  } finally {
    await pool.end();
  }
}

runMigrate().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
