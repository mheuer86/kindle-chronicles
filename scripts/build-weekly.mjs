import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

const BLOCK_END_RE = /<\/(p|div|section|article|header|footer|blockquote|h[1-6]|ul|ol|pre)>/gi;
const BREAK_RE = /<br\s*\/?>/gi;
const SCRIPTY_RE = /<(script|style|noscript|iframe|svg|form|button)\b[^>]*>[\s\S]*?<\/\1>/gi;
const READWISE_EMBED_RE = /<article\b[^>]*class=["'][^"']*\brw-embed\b[^"']*["'][^>]*>[\s\S]*?<\/article>/gi;
const CONTENT_BLOCK_RE = /<(figure|picture|p|blockquote|ul|ol|pre|h[1-6])\b[^>]*>[\s\S]*?<\/\1>|<img\b[^>]*\/?>/gi;
const IMG_TAG_RE = /<img\b[^>]*\/?>/gi;
const FIGCAPTION_RE = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i;
const LI_RE = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
const ATTR_RE = /\s([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const TAG_RE = /<[^>]+>/g;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const IMAGE_MEDIA_TYPES = new Map([
  ['image/jpeg', { ext: 'jpg', mediaType: 'image/jpeg' }],
  ['image/jpg', { ext: 'jpg', mediaType: 'image/jpeg' }],
  ['image/png', { ext: 'png', mediaType: 'image/png' }],
  ['image/gif', { ext: 'gif', mediaType: 'image/gif' }],
]);

const ENTITY_MAP = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  hellip: '...',
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
  copy: '(c)',
  reg: '(r)',
  trade: '(tm)',
};

function parseArgs(argv) {
  const args = {
    dryRun: false,
    fromEdition: null,
    limit: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--from-edition') args.fromEdition = argv[++i];
    else if (arg.startsWith('--from-edition=')) args.fromEdition = arg.slice('--from-edition='.length);
    else if (arg === '--limit') args.limit = Number(argv[++i]);
    else if (arg.startsWith('--limit=')) args.limit = Number(arg.slice('--limit='.length));
    else throw new Error(`Unknown argument: ${arg}`);
  }

  if (args.limit !== null && (!Number.isInteger(args.limit) || args.limit < 1)) {
    throw new Error('--limit must be a positive integer');
  }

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

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} missing from .env`);
  return value;
}

async function fetchReadwiseArticles({ token, tag, limit }) {
  const articles = [];
  let pageCursor = null;

  do {
    const url = new URL('https://readwise.io/api/v3/list/');
    url.searchParams.set('category', 'article');
    url.searchParams.set('tag', tag);
    url.searchParams.set('limit', String(Math.min(100, limit ? limit - articles.length : 100)));
    url.searchParams.set('withHtmlContent', 'true');
    if (pageCursor) url.searchParams.set('pageCursor', pageCursor);

    const response = await fetch(url, {
      headers: { Authorization: `Token ${token}` },
    });

    const body = await response.text();
    if (!response.ok) {
      throw new Error(`Readwise list failed (${response.status}): ${body.slice(0, 300)}`);
    }

    const data = JSON.parse(body);
    articles.push(...(data.results || []));
    pageCursor = data.nextPageCursor;
  } while (pageCursor && (!limit || articles.length < limit));

  return limit ? articles.slice(0, limit) : articles;
}

function decodeHtmlEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (match, entity) => {
    if (entity.startsWith('#x')) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    if (entity.startsWith('#')) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    return ENTITY_MAP[entity.toLowerCase()] ?? match;
  });
}

function htmlToParagraphs(html) {
  const text = decodeHtmlEntities(
    (html || '')
      .replace(SCRIPTY_RE, ' ')
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<\/li>/gi, '\n')
      .replace(BREAK_RE, '\n')
      .replace(BLOCK_END_RE, '\n\n')
      .replace(TAG_RE, ' '),
  );

  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/[ \t\r\f\v]+/g, ' ').trim())
    .filter(Boolean);
}

function parseAttributes(tag) {
  const attributes = {};
  for (const match of tag.matchAll(ATTR_RE)) {
    const [, rawName, doubleQuoted, singleQuoted, unquoted] = match;
    const value = doubleQuoted ?? singleQuoted ?? unquoted ?? '';
    attributes[rawName.toLowerCase()] = decodeHtmlEntities(value);
  }
  return attributes;
}

function textFromHtml(html, { preserveLines = false } = {}) {
  const text = decodeHtmlEntities(
    (html || '')
      .replace(SCRIPTY_RE, ' ')
      .replace(IMG_TAG_RE, ' ')
      .replace(BREAK_RE, '\n')
      .replace(/<li\b[^>]*>/gi, '\n')
      .replace(/<\/li>/gi, '\n')
      .replace(TAG_RE, ' '),
  );

  if (preserveLines) {
    return text
      .split(/\n+/)
      .map((line) => line.replace(/[ \t\r\f\v]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
  }

  return text.replace(/\s+/g, ' ').trim();
}

function sourceFromSrcset(srcset) {
  if (!srcset) return '';
  const candidates = srcset
    .split(',')
    .map((candidate) => candidate.trim().split(/\s+/)[0])
    .filter(Boolean);
  return candidates.at(-1) || '';
}

function sourceFromDataAttrs(value) {
  if (!value) return '';
  try {
    const data = JSON.parse(decodeHtmlEntities(value));
    return data.src || data.srcNoWatermark || '';
  } catch {
    return '';
  }
}

function absoluteHttpUrl(value, baseUrl) {
  if (!value) return '';
  try {
    const url = baseUrl ? new URL(value, baseUrl) : new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.toString();
  } catch {
    return '';
  }
}

function imageFromTag(tag, baseUrl) {
  const attributes = parseAttributes(tag);
  const source = sourceFromDataAttrs(attributes['data-attrs'])
    || attributes.src
    || sourceFromSrcset(attributes.srcset);
  const src = absoluteHttpUrl(source, baseUrl);
  if (!src) return null;
  return {
    type: 'image',
    src,
    alt: attributes.alt || '',
    caption: '',
  };
}

function imagesFromHtml(html, baseUrl) {
  return [...(html || '').matchAll(IMG_TAG_RE)]
    .map((match) => imageFromTag(match[0], baseUrl))
    .filter(Boolean);
}

function imageBlockFromFigure(html, baseUrl) {
  const image = imagesFromHtml(html, baseUrl)[0];
  if (!image) return null;
  const captionMatch = html.match(FIGCAPTION_RE);
  return {
    ...image,
    caption: captionMatch ? textFromHtml(captionMatch[1]) : image.caption,
  };
}

function listBlockFromHtml(tagName, html) {
  const items = [...html.matchAll(LI_RE)]
    .map((match) => textFromHtml(match[1]))
    .filter(Boolean);
  if (items.length === 0) return null;
  return {
    type: 'list',
    ordered: tagName === 'ol',
    items,
  };
}

function htmlToContentBlocks(html, baseUrl) {
  const cleaned = (html || '')
    .replace(SCRIPTY_RE, ' ')
    .replace(READWISE_EMBED_RE, ' ');
  const blocks = [];

  for (const match of cleaned.matchAll(CONTENT_BLOCK_RE)) {
    const raw = match[0];
    const tagName = raw.match(/^<([a-z0-9]+)/i)?.[1].toLowerCase();
    if (!tagName) continue;

    if (tagName === 'figure' || tagName === 'picture') {
      const image = imageBlockFromFigure(raw, baseUrl);
      if (image) blocks.push(image);
      continue;
    }

    if (tagName === 'img') {
      const image = imageFromTag(raw, baseUrl);
      if (image) blocks.push(image);
      continue;
    }

    if (tagName === 'ul' || tagName === 'ol') {
      const list = listBlockFromHtml(tagName, raw);
      if (list) blocks.push(list);
      continue;
    }

    if (tagName === 'blockquote') {
      const text = textFromHtml(raw, { preserveLines: true });
      if (text) blocks.push({ type: 'quote', text });
      continue;
    }

    if (tagName === 'pre') {
      const text = textFromHtml(raw, { preserveLines: true });
      if (text) blocks.push({ type: 'pre', text });
      continue;
    }

    if (/^h[1-6]$/.test(tagName)) {
      const text = textFromHtml(raw);
      const level = Math.min(3, Math.max(2, Number(tagName.slice(1))));
      if (text) blocks.push({ type: 'heading', level, text });
      continue;
    }

    const images = imagesFromHtml(raw, baseUrl);
    const text = textFromHtml(raw);
    if (text) blocks.push({ type: 'paragraph', text });
    blocks.push(...images);
  }

  return blocks;
}

function paragraphsFromContentBlocks(blocks) {
  return blocks.flatMap((block) => {
    if (block.type === 'paragraph' || block.type === 'heading' || block.type === 'quote' || block.type === 'pre') {
      return block.text ? [block.text] : [];
    }
    if (block.type === 'list') return block.items || [];
    if (block.type === 'image' && block.caption) return [block.caption];
    return [];
  });
}

function withoutDuplicateTitle(blocks, title) {
  if (blocks.length === 0) return blocks;
  const first = blocks[0];
  if (!['heading', 'paragraph'].includes(first.type)) return blocks;
  if (first.text.trim().toLowerCase() !== String(title || '').trim().toLowerCase()) return blocks;
  return blocks.slice(1);
}

function stripHtml(html) {
  return htmlToParagraphs(html).join(' ');
}

function estimateMinutes(doc, paragraphs) {
  if (Number.isFinite(doc.reading_time) && doc.reading_time > 0) return Math.round(doc.reading_time);
  if (Number.isFinite(doc.word_count) && doc.word_count > 0) return Math.max(1, Math.round(doc.word_count / 230));
  const words = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 230));
}

function normalizeArticle(doc) {
  const contentBlocks = withoutDuplicateTitle(
    htmlToContentBlocks(doc.html_content || '', doc.source_url || doc.url || ''),
    doc.title,
  );
  const paragraphs = contentBlocks.length
    ? paragraphsFromContentBlocks(contentBlocks)
    : htmlToParagraphs(doc.html_content || '');
  return {
    id: doc.id,
    title: doc.title || 'Untitled Article',
    author: doc.author || '',
    siteName: doc.site_name || doc.source || '',
    sourceUrl: doc.source_url || doc.url || '',
    publishedDate: doc.published_date || '',
    savedAt: doc.saved_at || '',
    location: doc.location || '',
    tags: Object.fromEntries(
      Object.entries(doc.tags || {}).map(([key, value]) => [key, value?.name || key]),
    ),
    summary: doc.summary ? stripHtml(doc.summary) : '',
    wordCount: doc.word_count || null,
    readingMinutes: estimateMinutes(doc, paragraphs),
    contentBlocks,
    paragraphs,
  };
}

function topicFor(article) {
  const haystack = `${article.title} ${article.summary} ${article.siteName} ${Object.values(article.tags).join(' ')}`.toLowerCase();

  if (/\b(ai|agent|agents|claude|openai|llm|model|models|code|engineering|software|vibe)\b/.test(haystack)) {
    return 'AI, Tools, and Engineering';
  }

  if (/\b(product|design|manager|team|teams|work|focus|1:1|consistency|leadership|employee)\b/.test(haystack)) {
    return 'Product, Work, and Practice';
  }

  if (/\b(policy|politics|europe|defense|culture|society|future)\b/.test(haystack)) {
    return 'Culture, Systems, and the Future';
  }

  if (/\b(relationship|dating|partner|intimacy|laugh|love)\b/.test(haystack)) {
    return 'Life, Relationships, and Reflection';
  }

  return 'Essays and Open Loops';
}

function isoWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return { year: d.getUTCFullYear(), week };
}

function createEdition(articles) {
  const now = new Date();
  const { year, week } = isoWeek(now);
  const sectionMap = new Map();

  for (const article of articles) {
    const topic = topicFor(article);
    if (!sectionMap.has(topic)) sectionMap.set(topic, []);
    sectionMap.get(topic).push(article);
  }

  const sections = [...sectionMap.entries()].map(([title, items]) => ({
    title,
    articles: items,
  }));

  const totalMinutes = articles.reduce((sum, article) => sum + article.readingMinutes, 0);
  const topSections = sections.slice(0, 3).map((section) => section.title.toLowerCase());

  return {
    id: crypto.randomUUID(),
    title: 'Kindle Chronicles',
    subtitle: `This Week in ${sections.map((section) => section.title.split(',')[0]).slice(0, 3).join(' / ') || 'Saved Reading'}`,
    issueLabel: `WW${String(week).padStart(2, '0')} / ${year}`,
    generatedAt: now.toISOString(),
    articleCount: articles.length,
    totalMinutes,
    introBullets: topSections.length
      ? topSections.map((title) => `A thread on ${title}.`)
      : ['A compact edition from the current Readwise queue.'],
    sections,
  };
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function slug(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'item';
}

function xhtmlDocument(title, body) {
  return `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <title>${escapeXml(title)}</title>
  <meta charset="utf-8" />
  <link rel="stylesheet" type="text/css" href="../styles.css" />
</head>
<body>
${body}
</body>
</html>
`;
}

function navDocument(edition, spineItems) {
  const entries = spineItems
    .filter((item) => item.navTitle)
    .map((item) => `      <li><a href="${escapeXml(item.href)}">${escapeXml(item.navTitle)}</a></li>`)
    .join('\n');

  return `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en">
<head>
  <title>${escapeXml(edition.title)} TOC</title>
  <meta charset="utf-8" />
  <link rel="stylesheet" type="text/css" href="styles.css" />
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>${escapeXml(edition.title)}</h1>
    <ol>
${entries}
    </ol>
  </nav>
</body>
</html>
`;
}

function renderContentBlock(block) {
  if (block.type === 'heading') {
    const tagName = block.level === 3 ? 'h3' : 'h2';
    return `<${tagName}>${escapeXml(block.text)}</${tagName}>`;
  }

  if (block.type === 'paragraph') {
    return `<p>${escapeXml(block.text)}</p>`;
  }

  if (block.type === 'quote') {
    return `<blockquote>${escapeXml(block.text)}</blockquote>`;
  }

  if (block.type === 'pre') {
    return `<pre>${escapeXml(block.text)}</pre>`;
  }

  if (block.type === 'list') {
    const tagName = block.ordered ? 'ol' : 'ul';
    const items = (block.items || [])
      .map((item) => `<li>${escapeXml(item)}</li>`)
      .join('');
    return `<${tagName}>${items}</${tagName}>`;
  }

  if (block.type === 'image' && block.href) {
    const caption = block.caption ? `\n      <figcaption>${escapeXml(block.caption)}</figcaption>` : '';
    return `<figure class="article-image">
      <img src="${escapeXml(block.href)}" alt="${escapeXml(block.alt || block.caption || 'Article image')}" />${caption}
    </figure>`;
  }

  return '';
}

function renderContentBlocks(blocks) {
  return blocks.map(renderContentBlock).filter(Boolean).join('\n    ');
}

function articleBody(article) {
  const meta = [
    article.author,
    article.siteName,
    article.publishedDate,
    `${article.readingMinutes} min`,
  ].filter(Boolean).join(' · ');

  const content = Array.isArray(article.contentBlocks) && article.contentBlocks.length
    ? renderContentBlocks(article.contentBlocks)
    : '';
  const paragraphs = Array.isArray(article.paragraphs) && article.paragraphs.length
    ? article.paragraphs
    : ['Readwise returned no readable article body for this item.'];

  return `  <article class="article">
    <header>
      <p class="kicker">${escapeXml(article.siteName || 'Article')}</p>
      <h1>${escapeXml(article.title)}</h1>
      <p class="meta">${escapeXml(meta)}</p>
      ${article.sourceUrl ? `<p class="source"><a href="${escapeXml(article.sourceUrl)}">Original source</a></p>` : ''}
      ${article.summary ? `<blockquote>${escapeXml(article.summary)}</blockquote>` : ''}
    </header>
    ${content || paragraphs.map((paragraph) => `<p>${escapeXml(paragraph)}</p>`).join('\n    ')}
  </article>`;
}

function articleFileName(sectionIndex, articleIndex, article) {
  return `article-${sectionIndex + 1}-${articleIndex + 1}-${slug(article.title)}.xhtml`;
}

function articleHref(sectionIndex, articleIndex, article) {
  return `text/${articleFileName(sectionIndex, articleIndex, article)}`;
}

function sectionBody(section, sectionIndex) {
  const items = section.articles.map((article, articleIndex) => {
    const details = [
      article.author,
      article.siteName,
      `${article.readingMinutes} min`,
    ].filter(Boolean).join(' · ');

    return `      <li><a href="${escapeXml(articleFileName(sectionIndex, articleIndex, article))}">${escapeXml(article.title)}</a>${details ? `<br /><span class="section-meta">${escapeXml(details)}</span>` : ''}</li>`;
  }).join('\n');

  return `  <section class="divider">
    <p class="part">Part ${sectionIndex + 1}</p>
    <h1>${escapeXml(section.title)}</h1>
    <p class="section-count">${section.articles.length} articles</p>
    <ol class="section-toc">
${items}
    </ol>
  </section>`;
}

function issueWeekText(issueLabel) {
  const match = /^WW(\d+)\s*\/\s*(\d{4})$/.exec(issueLabel);
  if (!match) return issueLabel;
  return `Week ${Number(match[1])} / ${match[2]}`;
}

function coverArgs(edition) {
  const topics = edition.sections.map((section) => section.title.split(',')[0]).slice(0, 4);
  const topicText = topics.join(' · ') || 'Saved Reading';
  return {
    title: edition.title,
    weekText: issueWeekText(edition.issueLabel),
    issueLabel: edition.issueLabel,
    topics: topicText,
    articleCount: edition.articleCount,
    totalMinutes: edition.totalMinutes,
  };
}

function renderCoverPng(edition, imageDir) {
  const coverPath = path.join(imageDir, 'cover.png');
  const args = coverArgs(edition);
  execFileSync('python3', [
    path.join(projectRoot, 'scripts', 'render-cover.py'),
    '--out', coverPath,
    '--title', args.title,
    '--week', args.weekText,
    '--issue', args.issueLabel,
    '--topics', args.topics,
    '--articles', String(args.articleCount),
    '--minutes', String(args.totalMinutes),
  ], { cwd: projectRoot, stdio: 'ignore' });
  return coverPath;
}

function imageMediaInfo(contentType, imageUrl) {
  const mimeType = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (IMAGE_MEDIA_TYPES.has(mimeType)) return IMAGE_MEDIA_TYPES.get(mimeType);
  if (mimeType.startsWith('image/')) return null;

  try {
    const ext = path.extname(new URL(imageUrl).pathname).toLowerCase().replace(/^\./, '');
    if (ext === 'jpg' || ext === 'jpeg') return IMAGE_MEDIA_TYPES.get('image/jpeg');
    if (ext === 'png') return IMAGE_MEDIA_TYPES.get('image/png');
    if (ext === 'gif') return IMAGE_MEDIA_TYPES.get('image/gif');
  } catch {
    return null;
  }

  return null;
}

async function downloadImageAsset(src, imageDir, imageCache, imageManifest) {
  if (imageCache.has(src)) return imageCache.get(src);

  let response;
  try {
    response = await fetch(src, {
      headers: {
        Accept: 'image/jpeg,image/png,image/gif,*/*;q=0.5',
      },
    });
  } catch (error) {
    console.warn(`Skipping image fetch failure: ${src} (${error.message})`);
    imageCache.set(src, null);
    return null;
  }

  if (!response.ok) {
    console.warn(`Skipping image fetch failure: ${src} (${response.status})`);
    imageCache.set(src, null);
    return null;
  }

  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
    console.warn(`Skipping oversized image: ${src}`);
    imageCache.set(src, null);
    return null;
  }

  const mediaInfo = imageMediaInfo(response.headers.get('content-type'), src);
  if (!mediaInfo) {
    console.warn(`Skipping unsupported image type: ${src}`);
    imageCache.set(src, null);
    return null;
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) {
    console.warn(`Skipping oversized image: ${src}`);
    imageCache.set(src, null);
    return null;
  }

  const hash = crypto.createHash('sha1').update(src).digest('hex').slice(0, 12);
  const fileName = `article-${hash}.${mediaInfo.ext}`;
  const href = `images/${fileName}`;
  const asset = {
    id: `image-${hash}`,
    href,
    bodyHref: `../${href}`,
    mediaType: mediaInfo.mediaType,
  };

  await fs.writeFile(path.join(imageDir, fileName), bytes);
  imageManifest.push(asset);
  imageCache.set(src, asset);
  return asset;
}

async function prepareArticleImages(article, imageDir, imageCache, imageManifest) {
  if (!Array.isArray(article.contentBlocks) || article.contentBlocks.length === 0) return article;

  const contentBlocks = [];
  for (const block of article.contentBlocks) {
    if (block.type !== 'image') {
      contentBlocks.push(block);
      continue;
    }

    const asset = await downloadImageAsset(block.src, imageDir, imageCache, imageManifest);
    if (asset) contentBlocks.push({ ...block, href: asset.bodyHref });
  }

  return { ...article, contentBlocks };
}

function css() {
  return `body {
  font-family: serif;
  line-height: 1.45;
  margin: 0 5%;
}

h1, h2, h3 {
  line-height: 1.15;
  page-break-after: avoid;
}

a {
  color: inherit;
}

.cover {
  margin: 0;
  text-align: center;
}

.cover-image {
  display: block;
  height: auto;
  margin: 0 auto;
  max-width: 100%;
  page-break-after: always;
  width: 100%;
}

.cover .label,
.kicker {
  font-size: 0.85em;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.cover h1 {
  font-size: 2.2em;
  margin: 1em 0 0.35em;
}

.cover .issue {
  font-size: 1.25em;
  margin-top: 2em;
}

.cover .stats,
.meta,
.source {
  color: #555;
  font-size: 0.9em;
}

.intro ul,
.toc ol {
  padding-left: 1.4em;
}

.divider {
  margin-top: 18%;
}

.divider .part {
  font-size: 0.9em;
  letter-spacing: 0.1em;
  text-align: center;
  text-transform: uppercase;
}

.divider h1,
.divider .section-count {
  text-align: center;
}

.section-toc {
  margin-top: 2em;
  padding-left: 1.4em;
}

.section-toc li {
  line-height: 1.18;
  margin-bottom: 0.55em;
}

.section-meta {
  color: #555;
  font-size: 0.82em;
}

.article blockquote {
  border-left: 0.2em solid #999;
  color: #444;
  margin: 1.5em 0;
  padding-left: 1em;
}

.article-image {
  margin: 1.5em 0;
  page-break-inside: avoid;
  text-align: center;
}

.article-image img {
  display: block;
  height: auto;
  margin: 0 auto;
  max-width: 100%;
}

.article-image figcaption {
  color: #555;
  font-size: 0.85em;
  margin-top: 0.4em;
}

.article pre {
  white-space: pre-wrap;
}
`;
}

async function writeFileEnsured(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, 'utf8');
}

async function buildEpub(edition, runDir) {
  const staging = path.join(runDir, 'epub-staging');
  const oebps = path.join(staging, 'OEBPS');
  const imageDir = path.join(oebps, 'images');
  const textDir = path.join(oebps, 'text');
  const epubPath = path.join(runDir, `kindle-chronicles-${slug(edition.issueLabel)}.epub`);
  const spineItems = [];
  const imageCache = new Map();
  const imageManifest = [];

  await fs.rm(staging, { recursive: true, force: true });
  await fs.mkdir(imageDir, { recursive: true });
  await fs.mkdir(textDir, { recursive: true });
  await fs.mkdir(path.join(staging, 'META-INF'), { recursive: true });

  await fs.writeFile(path.join(staging, 'mimetype'), 'application/epub+zip', 'utf8');
  await writeFileEnsured(
    path.join(staging, 'META-INF', 'container.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>
`,
  );
  await writeFileEnsured(path.join(oebps, 'styles.css'), css());
  renderCoverPng(edition, imageDir);

  const coverHref = 'text/cover.xhtml';
  spineItems.push({ id: 'cover', href: coverHref, navTitle: 'Cover' });
  await writeFileEnsured(
    path.join(oebps, coverHref),
    xhtmlDocument(
      edition.title,
      `  <section class="cover">
    <img class="cover-image" src="../images/cover.png" alt="${escapeXml(edition.title)} ${escapeXml(issueWeekText(edition.issueLabel))}" />
  </section>`,
    ),
  );

  const introHref = 'text/intro.xhtml';
  spineItems.push({ id: 'intro', href: introHref, navTitle: 'Intro' });
  await writeFileEnsured(
    path.join(oebps, introHref),
    xhtmlDocument(
      'Intro',
      `  <section class="intro">
    <h1>${escapeXml(edition.title)}</h1>
    <p>${escapeXml(edition.issueLabel)} · ${edition.articleCount} articles · ${edition.totalMinutes} minutes</p>
    <h2>This week focused on</h2>
    <ul>
      ${edition.introBullets.map((bullet) => `<li>${escapeXml(bullet)}</li>`).join('\n      ')}
    </ul>
  </section>`,
    ),
  );

  edition.sections.forEach((section, sectionIndex) => {
    const sectionHref = `text/section-${sectionIndex + 1}.xhtml`;
    spineItems.push({
      id: `section-${sectionIndex + 1}`,
      href: sectionHref,
      navTitle: `Part ${sectionIndex + 1}: ${section.title}`,
    });
  });

  for (let sectionIndex = 0; sectionIndex < edition.sections.length; sectionIndex += 1) {
    const section = edition.sections[sectionIndex];
    const sectionHref = `text/section-${sectionIndex + 1}.xhtml`;
    await writeFileEnsured(
      path.join(oebps, sectionHref),
      xhtmlDocument(section.title, sectionBody(section, sectionIndex)),
    );

    for (let articleIndex = 0; articleIndex < section.articles.length; articleIndex += 1) {
      const article = section.articles[articleIndex];
      const itemId = `article-${sectionIndex + 1}-${articleIndex + 1}`;
      const href = articleHref(sectionIndex, articleIndex, article);
      const preparedArticle = await prepareArticleImages(article, imageDir, imageCache, imageManifest);
      spineItems.push({ id: itemId, href, navTitle: article.title });
      await writeFileEnsured(path.join(oebps, href), xhtmlDocument(article.title, articleBody(preparedArticle)));
    }
  }

  await writeFileEnsured(path.join(oebps, 'nav.xhtml'), navDocument(edition, spineItems));

  const manifestItems = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />',
    '<item id="css" href="styles.css" media-type="text/css" />',
    '<item id="cover-image" href="images/cover.png" media-type="image/png" properties="cover-image" />',
    ...imageManifest.map((image) => `<item id="${escapeXml(image.id)}" href="${escapeXml(image.href)}" media-type="${escapeXml(image.mediaType)}" />`),
    ...spineItems.map((item) => `<item id="${escapeXml(item.id)}" href="${escapeXml(item.href)}" media-type="application/xhtml+xml" />`),
  ].join('\n    ');

  const spine = spineItems.map((item) => `<itemref idref="${escapeXml(item.id)}" />`).join('\n    ');

  await writeFileEnsured(
    path.join(oebps, 'content.opf'),
    `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="pub-id">urn:uuid:${escapeXml(edition.id)}</dc:identifier>
    <dc:title>${escapeXml(edition.title)} - ${escapeXml(edition.issueLabel)}</dc:title>
    <dc:language>en</dc:language>
    <dc:creator>Kindle Chronicles</dc:creator>
    <meta name="cover" content="cover-image" />
    <meta property="dcterms:modified">${escapeXml(edition.generatedAt.replace(/\.\d{3}Z$/, 'Z'))}</meta>
  </metadata>
  <manifest>
    ${manifestItems}
  </manifest>
  <spine>
    ${spine}
  </spine>
</package>
`,
  );

  await fs.rm(epubPath, { force: true });
  execFileSync('/usr/bin/zip', ['-X0', epubPath, 'mimetype'], { cwd: staging, stdio: 'ignore' });
  execFileSync('/usr/bin/zip', ['-Xr9D', epubPath, 'META-INF', 'OEBPS'], { cwd: staging, stdio: 'ignore' });

  return epubPath;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.fromEdition) {
    const editionPath = path.resolve(process.cwd(), args.fromEdition);
    const edition = JSON.parse(await fs.readFile(editionPath, 'utf8'));
    const runDir = path.dirname(editionPath);
    const epubPath = args.dryRun ? null : await buildEpub(edition, runDir);

    console.log(JSON.stringify({
      ok: true,
      dryRun: args.dryRun,
      fromEdition: editionPath,
      runDir,
      epubPath,
      articleCount: edition.articleCount,
      totalMinutes: edition.totalMinutes,
      sections: edition.sections.map((section) => ({
        title: section.title,
        articleCount: section.articles.length,
      })),
    }, null, 2));
    return;
  }

  await loadEnv();

  const token = requiredEnv('READWISE_TOKEN');
  const tag = process.env.READWISE_QUEUE_TAG || 'tokindle';
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const runDir = path.join(projectRoot, 'runs', runId);

  await fs.mkdir(runDir, { recursive: true });

  const rawArticles = await fetchReadwiseArticles({ token, tag, limit: args.limit });
  if (rawArticles.length === 0) {
    throw new Error(`No Readwise articles found for tag "${tag}". Refusing to build an empty issue.`);
  }

  const articles = rawArticles.map(normalizeArticle);
  const edition = createEdition(articles);

  await writeFileEnsured(path.join(runDir, 'articles.json'), JSON.stringify(articles, null, 2));
  await writeFileEnsured(path.join(runDir, 'edition.json'), JSON.stringify(edition, null, 2));

  let epubPath = null;
  if (!args.dryRun) {
    epubPath = await buildEpub(edition, runDir);
  }

  const summary = {
    ok: true,
    dryRun: args.dryRun,
    tag,
    runDir,
    epubPath,
    articleCount: edition.articleCount,
    totalMinutes: edition.totalMinutes,
    sections: edition.sections.map((section) => ({
      title: section.title,
      articleCount: section.articles.length,
    })),
  };

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
