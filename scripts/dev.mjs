#!/usr/bin/env node
/**
 * One-command demo environment: backend API, authority dashboard and the
 * victim/relay app. Each child is prefixed so the output stays readable.
 */
import { spawn } from 'node:child_process';
import process from 'node:process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const services = [
  { name: 'api', args: ['run', 'dev', '--workspace', 'backend'], color: 36 },
  { name: 'dash', args: ['run', 'dev', '--workspace', 'dashboard'], color: 35 },
  { name: 'app', args: ['run', 'dev', '--workspace', 'app'], color: 33 },
];

const palette = (code) => (text) => `\u001b[${code}m${text}\u001b[0m`;
const children = [];
let shuttingDown = false;

function prefixStream(stream, label, write) {
  let buffer = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim() === '') continue;
      write(`${label} ${line}\n`);
    }
  });
}

for (const service of services) {
  const paint = palette(service.color);
  const child = spawn(npm, service.args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '1' },
    shell: process.platform === 'win32',
  });
  const label = paint(`[${service.name}]`);
  prefixStream(child.stdout, label, (line) => process.stdout.write(line));
  prefixStream(child.stderr, label, (line) => process.stderr.write(line));

  child.on('exit', (code) => {
    if (shuttingDown) return;
    console.error(`${label} exited with code ${code ?? 0}`);
    shutdown(code ?? 1);
  });

  children.push(child);
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 150);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log(`
  SOS Bridge demo
  ───────────────────────────────────────────────
  API        http://localhost:4000
  Dashboard  http://localhost:5173
  App        http://localhost:5174
  ───────────────────────────────────────────────
  Ctrl+C stops all three services.
`);
