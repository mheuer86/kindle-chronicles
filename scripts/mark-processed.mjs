import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    apply: false,
    processedTag: 'kindleProcessed',
    queueTag: null,
    run: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') args.apply = true;
    else if (arg === '--run') args.run = argv[++i];
    else if (arg.startsWith('--run=')) args.run = arg.slice('--run='.length);
    else if (arg === '--queue-tag') args.queueTag = argv[++i];
    else if (arg.startsWith('--queue-tag=')) args.queueTag = arg.slice('--queue-tag='.length);
    else if (arg === '--processed-tag') args.processedTag = argv[++i];
    else if (arg.startsWith('--processed-tag=')) args.processedTag = arg.slice('--processed-tag='.length);
    else throw new Error(`Unknown argument: ${arg}`);
  }

  if (!args.run) throw new Error('Pass --run <runDir>');
  return args;
}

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

function normalizedTag(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function plannedTags(article, { queueTag, processedTag }) {
  const queueCandidates = new Set([
    normalizedTag(queueTag),
    normalizedTag('toKindle'),
    normalizedTag('tokindle'),
  ]);

  const existingNames = Object.entries(article.tags || {}).map(([key, name]) => String(name || key));
  const kept = existingNames.filter((name) => !queueCandidates.has(normalizedTag(name)));
  return unique([...kept, processedTag]);
}

async function bulkUpdateDocuments({ token, updates }) {
  const response = await fetch('https://readwise.io/api/v3/bulk_update/', {
    method: 'PATCH',
    headers: {
      Authorization: `Token ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ documents: updates }),
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Readwise bulk update failed (${response.status}): ${text.slice(0, 500)}`);
  }

  return text ? JSON.parse(text) : {};
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  await loadEnv();

  const runDir = path.resolve(projectRoot, args.run);
  const editionPath = path.join(runDir, 'edition.json');
  const edition = JSON.parse(await fs.readFile(editionPath, 'utf8'));
  const queueTag = args.queueTag || process.env.READWISE_QUEUE_TAG || 'tokindle';
  const processedTag = args.processedTag;

  const articles = edition.sections.flatMap((section) => section.articles);
  const documents = articles.map((article) => ({
    id: article.id,
    title: article.title,
    tags: plannedTags(article, { queueTag, processedTag }),
  }));

  const plan = {
    apply: args.apply,
    runDir,
    editionPath,
    queueTag,
    processedTag,
    documentCount: documents.length,
    documents,
  };

  await fs.writeFile(path.join(runDir, 'processed-plan.json'), JSON.stringify(plan, null, 2), 'utf8');

  if (!args.apply) {
    console.log(JSON.stringify({
      ok: true,
      dryRun: true,
      documentCount: documents.length,
      planPath: path.join(runDir, 'processed-plan.json'),
      sample: documents.slice(0, 5),
    }, null, 2));
    return;
  }

  const token = process.env.READWISE_TOKEN;
  if (!token) throw new Error('READWISE_TOKEN missing from .env');

  const updates = documents.map(({ id, tags }) => ({ id, tags }));
  const result = await bulkUpdateDocuments({ token, updates });
  await fs.writeFile(path.join(runDir, 'processed-result.json'), JSON.stringify(result, null, 2), 'utf8');

  console.log(JSON.stringify({
    ok: true,
    dryRun: false,
    documentCount: documents.length,
    resultPath: path.join(runDir, 'processed-result.json'),
  }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});

