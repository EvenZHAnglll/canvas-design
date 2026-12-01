import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const runner = path.resolve('scripts/integration.mjs');

// The fake VS Code records its arguments and display variables, then prints
// the given output and exits 0 like a finished test run.
async function runWithFakeVsCode(output: string, env: NodeJS.ProcessEnv = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'canvas-runner-test-'));
  try {
    const record = path.join(root, 'record.json');
    const executable = path.join(root, 'code');
    await writeFile(
      executable,
      `#!${process.execPath}
require('node:fs').writeFileSync(${JSON.stringify(record)}, JSON.stringify({
  argv: process.argv.slice(2),
  wayland: process.env.WAYLAND_DISPLAY ?? null,
  session: process.env.XDG_SESSION_TYPE ?? null,
}));
process.stdout.write(${JSON.stringify(output)});
`,
    );
    await chmod(executable, 0o755);
    const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>(
      (resolve) => {
        execFile(
          process.execPath,
          [runner],
          {
            env: {
              ...process.env,
              XAUTHORITY: '/tmp/xvfb-run.fake/Xauthority',
              ...env,
              VSCODE_EXECUTABLE: executable,
            },
          },
          (error, stdout, stderr) =>
            resolve({ code: error ? ((error.code as number) ?? 1) : 0, stdout, stderr }),
        );
      },
    );
    let started: { argv: string[]; wayland: string | null; session: string | null } | undefined;
    try {
      started = JSON.parse(await readFile(record, 'utf8'));
    } catch {
      started = undefined;
    }
    return { ...result, started };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('integration runner fails when VS Code exits without running any test', async () => {
  const result = await runWithFakeVsCode('');
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /no integration tests ran/i);
});

test('integration runner starts VS Code without the Wayland session variables', async () => {
  const result = await runWithFakeVsCode('PASS: fake\n', {
    WAYLAND_DISPLAY: 'wayland-0',
    XDG_SESSION_TYPE: 'wayland',
  });
  assert.equal(result.code, 0);
  assert.deepEqual(
    { wayland: result.started?.wayland, session: result.started?.session },
    { wayland: null, session: null },
  );
});

test(
  'integration runner forces VS Code onto the X11 display on Linux',
  { skip: process.platform !== 'linux' },
  async () => {
    const result = await runWithFakeVsCode('PASS: fake\n');
    assert.ok(result.started?.argv.includes('--ozone-platform=x11'));
  },
);

test(
  'integration runner refuses to open VS Code on the desktop when xvfb-run is missing',
  { skip: process.platform !== 'linux' },
  async () => {
    const result = await runWithFakeVsCode('PASS: fake\n', {
      XAUTHORITY: '/run/user/1000/.Xauthority',
      PATH: '/nonexistent',
    });
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /xvfb-run/);
    assert.equal(result.started, undefined);
  },
);

test(
  'integration runner reruns itself under xvfb-run when it starts on the desktop',
  { skip: process.platform !== 'linux' },
  async () => {
    const bin = await mkdtemp(path.join(os.tmpdir(), 'canvas-runner-bin-'));
    try {
      // The fake xvfb-run drops its -a flag and sets the auth file a real one sets.
      await writeFile(
        path.join(bin, 'xvfb-run'),
        '#!/bin/sh\nshift\nXAUTHORITY=/tmp/xvfb-run.fake/Xauthority exec "$@"\n',
      );
      await chmod(path.join(bin, 'xvfb-run'), 0o755);
      const result = await runWithFakeVsCode('PASS: fake\n', {
        XAUTHORITY: '/run/user/1000/.Xauthority',
        PATH: `${bin}:/usr/bin:/bin`,
      });
      assert.equal(result.code, 0);
      assert.ok(result.started);
    } finally {
      await rm(bin, { recursive: true, force: true });
    }
  },
);

test('VS Code detection picks the Linux app binary, not the code CLI that exits at once', async () => {
  const { findVsCode } = await import(
    pathToFileURL(path.resolve('scripts/vscode-executable.mjs')).href
  );
  const installed = new Set(['/usr/bin/code', '/usr/share/code/code']);
  assert.equal(
    await findVsCode('linux', {}, async (file: string) => installed.has(file)),
    '/usr/share/code/code',
  );
});
