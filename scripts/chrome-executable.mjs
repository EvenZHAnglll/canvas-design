import { access } from 'node:fs/promises';

// Ubuntu's chromium-browser starts the snap, which never returns from a
// headless run, so it comes last.
const candidates = {
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
  linux: [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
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

export async function findChrome(platform = process.platform, env = process.env, exists = isFile) {
  if (env.CHROME_EXECUTABLE) return env.CHROME_EXECUTABLE;
  for (const candidate of candidates[platform] ?? []) {
    if (await exists(candidate)) return candidate;
  }
  throw new Error('Chrome/Chromium is required. Set CHROME_EXECUTABLE to its executable path.');
}
