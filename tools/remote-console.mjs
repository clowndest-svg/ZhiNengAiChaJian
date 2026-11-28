import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { acquireRuntimeLock } from '../src/runtime-lock.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const dir = path.join(root, 'data', 'remote-console');
const disabled = path.join(dir, 'disabled');
const stateFile = path.join(dir, 'state.json');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let stopping = false;
let child;
function save(state) {
  fs.writeFileSync(stateFile + '.tmp', JSON.stringify({ at: new Date().toISOString(), pid: process.pid, ...state }));
  fs.renameSync(stateFile + '.tmp', stateFile);
}
function stop() { stopping = true; child?.kill(); }
export async function main() {
  if (process.env.BIZHI_TEST_MODE === '1') throw new Error('Remote access cannot start in test mode');
  if (fs.existsSync(disabled)) return;
  const release = acquireRuntimeLock(dir);
  const config = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
  if (!/^[\w.-]+$/.test(config.host) || !/^[\w-]+$/.test(config.user)) throw new Error('Invalid SSH host/user');
  const args = ['-N', '-T', '-i', path.join(dir, 'id_ed25519'),
    '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=yes',
    '-o', `UserKnownHostsFile=${path.join(dir, 'known_hosts')}`, '-o', 'ExitOnForwardFailure=yes',
    '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3',
    '-o', 'TCPKeepAlive=yes', '-o', 'ForwardAgent=no',
    '-R', '127.0.0.1:17789:127.0.0.1:7788', '-R', '127.0.0.1:15100:127.0.0.1:5099',
    `${config.user}@${config.host}`];
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  const watcher = setInterval(() => { if (fs.existsSync(disabled)) stop(); }, 1000);
  let failures = 0;
  try {
    while (!stopping) {
      const startedAt = Date.now();
      save({ state: 'connecting', failures });
      let errorText = '';
      const code = await new Promise(resolve => {
        child = spawn(config.sshPath || 'ssh.exe', args, { cwd: root, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
        child.stderr.on('data', data => { errorText = (errorText + data.toString()).slice(-1500); });
        child.once('spawn', () => save({ state: 'running', sshPid: child.pid, failures }));
        child.once('error', error => { errorText = error.message; resolve(-1); });
        child.once('exit', resolve);
      });
      child = null;
      if (stopping) break;
      failures = Date.now() - startedAt > 60000 ? 1 : failures + 1;
      const delay = Math.min(60000, 5000 * 2 ** Math.min(failures - 1, 4));
      save({ state: 'reconnecting', code, failures, retryAt: new Date(Date.now() + delay).toISOString(), error: errorText.trim() });
      for (let left = delay; left > 0 && !stopping; left -= 1000) await sleep(Math.min(left, 1000));
    }
  } finally {
    clearInterval(watcher); child?.kill();
    save({ state: 'stopped' }); release();
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
