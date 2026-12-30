import { createServer } from 'node:http';
import pg from 'pg';
import { readConfig } from './config.js';
import { migrate } from './migrate.js';
import { createApp } from './app.js';

const config = readConfig();
const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
pool.on('error', (err) => console.error('Database connection lost:', err.message));
await migrate(pool);

const { handler, auth } = createApp({ pool, config });
const server = createServer(handler);
server.listen(config.port, () => console.log(`AutoMemo on port ${config.port}, SMS: ${config.smsMode}`));

const clean = () => auth.cleanUp().catch((err) => console.error('Clean-up failed:', err.message));
clean();
setInterval(clean, 3_600_000).unref();

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(async () => { await pool.end(); process.exit(0); }));
}
