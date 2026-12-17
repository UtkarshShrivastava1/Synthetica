import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.resolve(__dirname, '..', 'ai_worker');

const isWindows = process.platform === 'win32';
const pythonBin = isWindows
  ? path.join(workerDir, 'venv', 'Scripts', 'python.exe')
  : path.join(workerDir, 'venv', 'bin', 'python');

const child = spawn(pythonBin, ['run.py'], {
  cwd: workerDir,
  stdio: 'inherit',
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

child.on('error', (err) => {
  console.error(`[run-worker] Failed to start Python worker (${pythonBin}):`, err.message);
  process.exit(1);
});
