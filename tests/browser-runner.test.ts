import test from 'node:test';
import assert from 'node:assert/strict';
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
