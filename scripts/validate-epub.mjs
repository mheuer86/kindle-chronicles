import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const args = { run: null, epub: null };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--run') args.run = argv[++i];
    else if (arg.startsWith('--run=')) args.run = arg.slice('--run='.length);
    else if (arg === '--epub') args.epub = argv[++i];
    else if (arg.startsWith('--epub=')) args.epub = arg.slice('--epub='.length);
    else throw new Error(`Unknown argument: ${arg}`);
  }

  if (!args.run && !args.epub) throw new Error('Pass --run <runDir> or --epub <file.epub>');
  return args;
}

async function pathExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function findEpub(runDir) {
  const entries = await fs.readdir(runDir);
  const matches = entries.filter((entry) => entry.endsWith('.epub'));
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one EPUB in ${runDir}, found ${matches.length}`);
  }
  return path.join(runDir, matches[0]);
}

async function xmlFilesForRun(runDir) {
  const staging = path.join(runDir, 'epub-staging');
  const required = [
    path.join(staging, 'META-INF', 'container.xml'),
    path.join(staging, 'OEBPS', 'content.opf'),
    path.join(staging, 'OEBPS', 'nav.xhtml'),
  ];

  const textDir = path.join(staging, 'OEBPS', 'text');
  const textFiles = (await fs.readdir(textDir))
    .filter((entry) => entry.endsWith('.xhtml'))
    .map((entry) => path.join(textDir, entry));

  return [...required, ...textFiles];
}

function run(command, args) {
  execFileSync(command, args, { stdio: 'pipe' });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const runDir = args.run ? path.resolve(args.run) : path.dirname(path.resolve(args.epub));
  const epubPath = args.epub ? path.resolve(args.epub) : await findEpub(runDir);
  const coverPath = path.join(runDir, 'epub-staging', 'OEBPS', 'images', 'cover.png');

  if (!(await pathExists(epubPath))) throw new Error(`EPUB not found: ${epubPath}`);
  if (!(await pathExists(coverPath))) throw new Error(`Cover PNG not found: ${coverPath}`);

  run('unzip', ['-t', epubPath]);

  const xmlFiles = await xmlFilesForRun(runDir);
  for (const file of xmlFiles) {
    run('xmllint', ['--noout', file]);
  }

  console.log(JSON.stringify({
    ok: true,
    runDir,
    epubPath,
    coverPath,
    xmlFileCount: xmlFiles.length,
  }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});

