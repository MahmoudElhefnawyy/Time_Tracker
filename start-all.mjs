import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const services = [
  { name: 'BACKEND', color: '\x1b[36m', cwd: path.join(rootDir, 'backend'), args: ['run', 'dev'] },
  { name: 'DASHBOARD', color: '\x1b[34m', cwd: path.join(rootDir, 'dashboard'), args: ['run', 'dev'] },
  { name: 'MOBILE', color: '\x1b[32m', cwd: path.join(rootDir, 'mobile'), args: ['run', 'web'] },
];

const reset = '\x1b[0m';
const children = [];

function prefixStream(stream, label, color) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) {
        console.log(`${color}[${label}]${reset} ${line}`);
      }
    }
  });
}

console.log('Starting OrderKing Time Tracker (Backend :4000, Dashboard :5173, Mobile Web :8081)...\n');

for (const svc of services) {
  const child = spawn(npmCmd, svc.args, {
    cwd: svc.cwd,
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  prefixStream(child.stdout, svc.name, svc.color);
  prefixStream(child.stderr, svc.name, svc.color);

  child.on('exit', (code) => {
    console.log(`${svc.color}[${svc.name}]${reset} exited with code ${code ?? 0}`);
  });

  children.push(child);
}

function shutdown() {
  console.log('\nStopping all services...');
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGINT');
    }
  }
  setTimeout(() => process.exit(0), 500);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
