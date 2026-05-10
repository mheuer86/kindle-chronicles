import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

async function loadEnv() {
  const envPath = path.join(projectRoot, '.env');
  const raw = await fs.readFile(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    process.env[key] = value;
  }
}

await loadEnv();

function maskEmail(value) {
  if (!value || !value.includes('@')) return value || null;
  const [local, domain] = value.split('@');
  const visibleLocal = local.length <= 2 ? `${local[0] || ''}*` : `${local.slice(0, 2)}***${local.slice(-1)}`;
  return `${visibleLocal}@${domain}`;
}

console.log(JSON.stringify({
  hasReadwiseToken: Boolean(process.env.READWISE_TOKEN),
  readwiseQueueTag: process.env.READWISE_QUEUE_TAG || null,
  hasKindleEmail: Boolean(process.env.KINDLE_EMAIL),
  kindleEmail: maskEmail(process.env.KINDLE_EMAIL),
  hasGmailSender: Boolean(process.env.GMAIL_SENDER),
  gmailSender: maskEmail(process.env.GMAIL_SENDER),
}, null, 2));
