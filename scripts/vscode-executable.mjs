import { access } from 'node:fs/promises';

// The `code` command on PATH is a CLI that hands the window to a background
// process and exits at once, so the runner would see an empty, passing run.
const candidates = {
  darwin: [
    '/Applications/Visual Studio Code.app/Contents/MacOS/Code',
    '/Applications/Visual Studio Code.app/Contents/MacOS/Electron',
  ],
  linux: [
    '/usr/share/code/code',
    '/opt/visual-studio-code/code',
    '/snap/code/current/usr/share/code/code',
  ],
};

async function isFile(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

export async function findVsCode(platform = process.platform, env = process.env, exists = isFile) {
  if (env.VSCODE_EXECUTABLE) return env.VSCODE_EXECUTABLE;
  for (const candidate of candidates[platform] ?? []) {
    if (await exists(candidate)) return candidate;
  }
  throw new Error('VS Code was not found. Set VSCODE_EXECUTABLE to the VS Code app binary.');
}
