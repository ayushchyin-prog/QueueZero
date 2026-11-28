import EmbeddedPostgres from 'embedded-postgres';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const legacyDataDir = path.join(os.homedir(), '.gemini', 'antigravity', 'scratch', 'smart-canteen', '.pgdata');
const defaultDataDir = path.join(rootDir, '.pgdata');
const dataDir = process.env.LOCAL_PGDATA || (fs.existsSync(legacyDataDir) ? legacyDataDir : defaultDataDir);

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'canteen_user',
  password: 'canteen_password',
  port: 5432,
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});

async function start() {
  try {
    await pg.initialise();
  } catch (err) {
    // Already initialised if .pgdata exists
    if (!String(err?.message || err).includes('already')) {
      console.log('Checking existing Postgres data directory...');
    }
  }

  await pg.start();
  try {
    await pg.createDatabase('smart_canteen');
    console.log('Created database smart_canteen');
  } catch {
    // Database already exists
  }

  console.log('PostgreSQL running on postgresql://canteen_user:canteen_password@localhost:5432/smart_canteen');

  const stop = async () => {
    console.log('Stopping PostgreSQL...');
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());

  // Keep process alive
  setInterval(() => {}, 60000);
}

start().catch((err) => {
  console.error('Failed to start local PostgreSQL:', err);
  process.exit(1);
});
