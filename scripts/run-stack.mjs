import net from 'net';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function checkHostPort(port, host) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(800);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

async function isPortOpen(port) {
  const [v4, v6] = await Promise.all([
    checkHostPort(port, '127.0.0.1'),
    checkHostPort(port, '::1'),
  ]);
  return v4 || v6;
}

async function waitForPort(port, retries = 30) {
  for (let i = 0; i < retries; i++) {
    if (await isPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function main() {
  const children = [];

  if (await isPortOpen(5432)) {
    console.log('[DB] PostgreSQL already listening on port 5432.');
  } else {
    console.log('[DB] Starting local PostgreSQL on port 5432...');
    const pgProc = spawn(npmCmd, ['run', 'db:local'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    children.push(pgProc);
    const ready = await waitForPort(5432, 30);
    if (!ready) {
      console.error('[DB] Timed out waiting for PostgreSQL on port 5432.');
      process.exit(1);
    }
  }

  const apiUp = await isPortOpen(5000);
  const webUp = await isPortOpen(5173);

  if (apiUp && webUp) {
    console.log('[STACK] API (http://localhost:5000) and Web (http://localhost:5173) are already running!');
    console.log('[STACK] Open http://localhost:5173 in your browser.');
    return;
  }

  console.log('[STACK] Starting API and Web servers (npm run dev)...');
  const devProc = spawn(npmCmd, ['run', 'dev'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  children.push(devProc);

  const shutdown = () => {
    for (const c of children) c.kill();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
