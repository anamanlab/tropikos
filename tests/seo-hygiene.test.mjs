import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import worker from '../src/worker.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

async function collectHtmlFiles(dir, results = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectHtmlFiles(full, results);
    } else if (entry.name.endsWith('.html')) {
      results.push(full);
    }
  }
  return results;
}

test('worker redirects /sitemap.xml to /sitemap-index.xml with 301', async () => {
  const response = await worker.fetch(new Request('https://tropikos.com.br/sitemap.xml'), {
    ASSETS: {
      async fetch() {
        throw new Error('ASSETS should not be called for /sitemap.xml redirect');
      },
    },
  });

  assert.equal(response.status, 301);
  assert.equal(response.headers.get('Location'), 'https://tropikos.com.br/sitemap-index.xml');
});

test('public/_redirects maps /sitemap.xml to /sitemap-index.xml with 301', async () => {
  const redirects = await readFile(path.join(root, 'public/_redirects'), 'utf8');
  assert.match(redirects, /^\/sitemap\.xml\s+\/sitemap-index\.xml\s+301$/m);
});

const built = await exists(path.join(dist, 'index.html'));
if (!built && process.env.CI) {
  throw new Error('dist/index.html is missing; run `pnpm build` before SEO hygiene tests.');
}
const skip = built ? false : 'Run `pnpm build` before SEO hygiene tests.';

test('every built page keeps meta description between 70 and 160 chars', async (t) => {
  if (skip) return t.skip(skip);

  const files = await collectHtmlFiles(dist);
  assert.ok(files.length >= 25, `expected at least 25 built HTML pages, got ${files.length}`);

  for (const file of files) {
    const rel = path.relative(dist, file);
    const html = await readFile(file, 'utf8');
    const match = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
    assert.ok(match, `${rel} is missing meta description`);
    const desc = match[1];
    assert.ok(
      desc.length >= 70 && desc.length <= 160,
      `${rel} meta description length ${desc.length} is outside 70..160: "${desc}"`,
    );
  }
});

test('every built page descends heading levels without skips', async (t) => {
  if (skip) return t.skip(skip);

  const files = await collectHtmlFiles(dist);
  for (const file of files) {
    const rel = path.relative(dist, file);
    const html = await readFile(file, 'utf8');
    const levels = [...html.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]));
    assert.ok(levels.length > 0 && levels[0] === 1, `${rel} should start with <h1> (got ${levels.join(',')})`);
    for (let i = 1; i < levels.length; i += 1) {
      assert.ok(
        levels[i] <= levels[i - 1] + 1,
        `${rel} skips heading level from h${levels[i - 1]} to h${levels[i]}`,
      );
    }
  }
});

test('internal page links in built HTML use canonical trailing slashes', async (t) => {
  if (skip) return t.skip(skip);

  const files = await collectHtmlFiles(dist);
  const violations = [];

  for (const file of files) {
    const rel = path.relative(dist, file);
    const html = await readFile(file, 'utf8');
    for (const match of html.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)"/gi)) {
      const href = match[1];
      if (href === '/') continue;
      // Ignore file links like /llms.txt or /sitemap-index.xml
      const last = href.split('/').pop() ?? '';
      if (last.includes('.')) continue;
      if (!href.endsWith('/')) {
        violations.push(`${rel}: href="${href}"`);
      }
    }
  }

  assert.deepEqual(violations, [], `Internal links missing trailing slash:\n${violations.join('\n')}`);
});

test('llms.txt links to its pages with Markdown links (Lighthouse agentic audit)', async () => {
  const llms = await readFile(path.join(root, 'public/llms.txt'), 'utf8');
  assert.match(llms, /^# /m, 'llms.txt needs an H1');
  const links = [...llms.matchAll(/\[[^\]]+\]\((https:\/\/[^)\s]+)\)/g)].map((m) => m[1]);
  assert.ok(links.length >= 20, `expected at least 20 Markdown links, got ${links.length}`);
  for (const href of links) {
    const url = new URL(href);
    if (url.hostname !== 'tropikos.com.br') continue;
    const last = url.pathname.split('/').pop() ?? '';
    assert.ok(
      url.pathname.endsWith('/') || last.includes('.'),
      `llms.txt link is missing the canonical trailing slash: ${href}`,
    );
  }
});

test('fingerprinted assets are served with a long immutable cache lifetime', async () => {
  const headers = await readFile(path.join(root, 'public/_headers'), 'utf8');
  assert.match(headers, /^\/_astro\/\*\s*\n\s+Cache-Control:\s*public, max-age=31536000, immutable/m);
});

test('local business schema and contato page link directly to the verified Google Business Profile', async (t) => {
  if (skip) return t.skip(skip);

  const gbpUrl = 'https://share.google/iJg16osr4a37Q8gQR';
  const homeHtml = await readFile(path.join(dist, 'index.html'), 'utf8');
  const schemas = [...homeHtml.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map(
    (m) => JSON.parse(m[1]),
  );
  const service = schemas.find((node) => node['@type'] === 'ArchitecturalService');
  const org = schemas.find((node) => node['@type'] === 'Organization');

  assert.ok(service, 'ArchitecturalService schema missing on homepage');
  assert.equal(service.hasMap, gbpUrl);
  assert.ok(service.sameAs.includes(gbpUrl), 'ArchitecturalService sameAs missing GBP URL');
  assert.ok(org?.sameAs?.includes(gbpUrl), 'Organization sameAs missing GBP URL');
  assert.equal(service.geo.latitude, -8.0309403);
  assert.equal(service.geo.longitude, -34.912053);
  assert.equal(service.address.streetAddress, 'Rua Ferreira Lopes, 334 — Sala 201, Casa Amarela');
  assert.equal(org?.address?.streetAddress, 'Rua Ferreira Lopes, 334 — Sala 201, Casa Amarela');

  const contatoHtml = await readFile(path.join(dist, 'contato', 'index.html'), 'utf8');
  assert.ok(contatoHtml.includes(`href="${gbpUrl}"`), '/contato/ map link should point to GBP');
  assert.ok(contatoHtml.includes('Sala 201'), '/contato/ should display Sala 201 matching GBP');
  assert.ok(contatoHtml.includes('Casa Amarela'), '/contato/ should display Casa Amarela matching GBP');
});
