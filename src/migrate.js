import { readdir, readFile } from 'node:fs/promises';

const DIR = new URL('../migrations/', import.meta.url);

export async function migrate(pool) {
  const db = await pool.connect();
  try {
    await db.query('SELECT pg_advisory_lock(727001)');
    await db.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await db.query('SELECT name FROM migrations')).rows.map((r) => r.name));
    for (const name of (await readdir(DIR)).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await db.query('BEGIN');
      try {
        await db.query(await readFile(new URL(name, DIR), 'utf8'));
        await db.query('INSERT INTO migrations (name) VALUES ($1)', [name]);
        await db.query('COMMIT');
      } catch (err) {
        await db.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await db.query('SELECT pg_advisory_unlock(727001)').catch(() => {});
    db.release();
  }
}
