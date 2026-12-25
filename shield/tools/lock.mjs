// Writes the same lock into every page: the browser itself refuses to load code from, or send data to, anyone else's server.
// Run after changing a page:  node shield/tools/lock.mjs      (--check only reports, for tests)
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const PAGES = ['index.html', 'app.html', 'origin.html', 'lab/index.html', 'show/index.html', 'guard.html', 'guard/index.html', 'record/index.html', 'decoy/index.html', 'bulletin/index.html', 'rival/index.html'];
const root = fileURLToPath(new URL('../', import.meta.url));
const TAG = /\n<meta http-equiv="Content-Security-Policy"[^>]*>\n<meta name="referrer" content="no-referrer">/;

export function locked(html) {
  html = html.replace(TAG, '');
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  const rules = [
    "default-src 'none'",
    ["script-src 'self'", ...hashes].join(' '),
    "style-src 'self' 'unsafe-inline'",      // styles cannot send data, because images and fonts are held to our own site too
    "img-src 'self' data: blob:", "media-src 'self' data: blob:", "font-src 'self'",
    "connect-src 'self'", "worker-src 'self'", "manifest-src 'self'", "form-action 'none'", "base-uri 'none'"];
  return html.replace(/<meta charset="utf-8">/i, m => `${m}\n<meta http-equiv="Content-Security-Policy" content="${rules.join('; ')}">\n<meta name="referrer" content="no-referrer">`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let stale = 0;
  for (const p of PAGES) {
    const was = readFileSync(root + p, 'utf8'), now = locked(was);
    if (was === now) continue;
    stale++;
    if (process.argv.includes('--check')) console.log(`${p}: the lock is missing or out of date`);
    else { writeFileSync(root + p, now); console.log(`${p}: locked`); }
  }
  if (stale && process.argv.includes('--check')) process.exit(1);
}
