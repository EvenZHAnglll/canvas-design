import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

test('browser detection prefers Google Chrome over the snap Chromium wrapper', async () => {
  const { findChrome } = await import(
    pathToFileURL(path.resolve('scripts/chrome-executable.mjs')).href
  );
  const installed = new Set(['/usr/bin/chromium-browser', '/usr/bin/google-chrome']);
  assert.equal(
    await findChrome('linux', {}, async (file: string) => installed.has(file)),
    '/usr/bin/google-chrome',
  );
});

// The fake Chrome answers the runner's debugging calls. On Browser.close it
// leaves a helper behind, like Chrome's network process, that still writes to
// the profile after the main process has exited.
const fakeChrome = (done: string) => `#!${process.execPath}
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const profile = process.argv.find((arg) => arg.startsWith('--user-data-dir=')).split('=')[1];
let counter = 0;
let buffer = '';
function answer(message) {
  const expression = message.params?.expression ?? '';
  if (message.method === 'Target.createTarget') return { targetId: 'page' };
  if (message.method === 'Target.attachToTarget') return { sessionId: 'session' };
  if (message.method !== 'Runtime.evaluate') return {};
  if (expression.includes('"result"')) return { result: { value: 'PASS: fake' } };
  if (expression.includes('getBoundingClientRect')) return { result: { value: { x: 1, y: 1 } } };
  if (expression.includes('.map(')) return { result: { value: [++counter, counter, counter, counter] } };
  return { result: { value: true } };
}
fs.createReadStream(null, { fd: 3 }).on('data', (chunk) => {
  buffer += chunk;
  let end;
  while ((end = buffer.indexOf('\\0')) !== -1) {
    const message = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    fs.writeSync(4, JSON.stringify({ id: message.id, result: answer(message) }) + '\\0');
    if (message.method === 'Browser.close') {
      spawn(process.execPath, ['-e', \`setTimeout(() => {
        require('node:fs').mkdirSync(\${JSON.stringify(profile)} + '/Default', { recursive: true });
        require('node:fs').writeFileSync(${JSON.stringify(done)}, '');
      }, 300)\`], { stdio: ['ignore', 'ignore', 'inherit'] });
      process.exit(0);
    }
  }
});
`;

test('browser runner waits for every Chrome process before it deletes the profile', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'canvas-browser-runner-test-'));
  try {
    const done = path.join(root, 'helper-done');
    const executable = path.join(root, 'chrome');
    await writeFile(executable, fakeChrome(done));
    await chmod(executable, 0o755);
    await new Promise<void>((resolve, reject) =>
      execFile(
        process.execPath,
        [path.resolve('scripts/test-browser.mjs')],
        { env: { ...process.env, CHROME_EXECUTABLE: executable } },
        (error) => (error ? reject(error) : resolve()),
      ),
    );
    await assert.doesNotReject(access(done));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
