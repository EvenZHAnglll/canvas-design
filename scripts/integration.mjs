import { build } from 'esbuild';
import { mkdtemp, cp, mkdir, rm, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import os from 'node:os';

// xvfb-run gives each run a private auth file under its temp folder. Any other
// display is the user's desktop, where the test window and clipboard are real.
const onVirtualDisplay = /\/xvfb-run\.[^/]+\/Xauthority$/.test(process.env.XAUTHORITY ?? '');
if (
  process.platform === 'linux' &&
  !onVirtualDisplay &&
  process.env.CANVAS_INTEGRATION_DESKTOP !== '1'
) {
  const xvfbRun = await findOnPath('xvfb-run');
  if (!xvfbRun) {
    console.error(
      'Refusing to open the VS Code test window on your desktop. Install xvfb-run, ' +
        'or set CANVAS_INTEGRATION_DESKTOP=1 to run on the desktop anyway.',
    );
    process.exit(1);
  }
  const rerun = spawn(xvfbRun, ['-a', process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit',
  });
  rerun.once('exit', (code) => process.exit(code ?? 1));
  await new Promise(() => {});
}

async function findOnPath(name) {
  for (const directory of (process.env.PATH ?? '').split(path.delimiter)) {
    const candidate = path.join(directory, name);
    try {
      await access(candidate, constants.X_OK);
      return candidate;
    } catch {
      /* Try the next directory. */
    }
  }
}

const root = await mkdtemp(path.join(os.tmpdir(), 'canvas-design-integration-'));
await mkdir(path.join(root, 'tests'));
await cp('examples', path.join(root, 'workspace'), { recursive: true });
await build({
  entryPoints: ['tests/vscode.integration.ts'],
  outfile: path.join(root, 'tests', 'index.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['vscode'],
});
let extensionPath = process.cwd();
if (process.env.CANVAS_INTEGRATION_VSIX) {
  const archive = path.resolve(process.env.CANVAS_INTEGRATION_VSIX);
  await promisify(execFile)('unzip', ['-q', archive, '-d', path.join(root, 'package')]);
  extensionPath = path.join(root, 'package', 'extension');
  console.log('Testing the packaged VSIX contents in a separate workspace.');
}
let executable = process.env.VSCODE_EXECUTABLE ?? 'code';
if (!process.env.VSCODE_EXECUTABLE && process.platform === 'darwin') {
  for (const name of ['Code', 'Electron']) {
    const candidate = `/Applications/Visual Studio Code.app/Contents/MacOS/${name}`;
    try {
      await access(candidate);
      executable = candidate;
      break;
    } catch {
      /* Use the CLI if the default app is absent. */
    }
  }
}
// Without these variables VS Code cannot find a Wayland desktop and uses the
// X display, which is the virtual one under xvfb-run.
const env = { ...process.env };
delete env.WAYLAND_DISPLAY;
delete env.XDG_SESSION_TYPE;
const child = spawn(
  executable,
  [
    `--user-data-dir=${path.join(root, 'profile')}`,
    `--extensions-dir=${path.join(root, 'extensions')}`,
    `--extensionDevelopmentPath=${extensionPath}`,
    `--extensionTestsPath=${path.join(root, 'tests', 'index.cjs')}`,
    '--disable-extensions',
    ...(process.platform === 'linux' ? ['--ozone-platform=x11'] : []),
    '--skip-welcome',
    '--skip-release-notes',
    path.join(root, 'workspace'),
  ],
  { env, stdio: ['inherit', 'pipe', 'inherit'] },
);
// VS Code can exit 0 without loading the tests, so count the PASS lines.
let passes = 0;
let pending = '';
child.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  const lines = (pending + chunk).split('\n');
  pending = lines.pop();
  passes += lines.filter((line) => line.startsWith('PASS:')).length;
});
let expired = false;
const timer = setTimeout(() => {
  expired = true;
  child.kill('SIGTERM');
}, 90000);
let result;
try {
  result = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 1));
  });
} finally {
  clearTimeout(timer);
  await rm(root, { recursive: true, force: true });
}
if (pending.startsWith('PASS:')) passes++;
if (expired) console.error('VS Code integration run exceeded 90 seconds.');
else if (result === 0 && passes === 0)
  console.error('No integration tests ran: VS Code exited without a PASS line.');
process.exit(expired || passes === 0 ? 1 : result);
