import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { ATTRIBUTION, OWNER, OWNERSHIP_MARKER, PROJECT } from '../src/core/attribution.js';
import { DASHBOARD_HTML } from '../src/dashboard/page.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

test('the owner is credited in the license and notice', () => {
  const license = read('LICENSE');
  const notice = read('NOTICE');
  assert.match(license, /Ello858/);
  assert.match(license, /7% of Gross Revenue/);
  assert.match(license, /Non-Commercial Use/);
  assert.match(license, /Commercial Use/);
  assert.match(notice, /Ello858/);
  assert.match(notice, /7%/);
  assert.equal(OWNER, 'Ello858');
  assert.equal(PROJECT, 'Everything Discord Bot');
  assert.equal(ATTRIBUTION, 'Everything Discord Bot by Ello858');
});

test('every source file carries the ownership header', () => {
  const files = sourceFiles(join(root, 'src'));
  assert.ok(files.length > 40, 'expected the full source tree');
  const missing = files.filter((file) => !readFileSync(file, 'utf8').includes('Ello858'));
  assert.deepEqual(missing, [], 'these files lost the owner attribution header');
});

test('the dashboard exposes visible and hidden ownership markers', () => {
  assert.ok(DASHBOARD_HTML.includes(OWNERSHIP_MARKER), 'hidden marker missing from dashboard HTML');
  assert.ok(DASHBOARD_HTML.includes('name="author" content="Ello858"'), 'author meta tag missing');
  assert.ok(DASHBOARD_HTML.includes('Made by Ello858'), 'visible footer credit missing');
});

test('package metadata and README keep the attribution', () => {
  const pkg = JSON.parse(read('package.json')) as { author?: string; license?: string };
  assert.equal(pkg.author, 'Ello858');
  assert.match(pkg.license ?? '', /LICENSE/);
  const readme = read('README.md');
  assert.match(readme, /Ello858/);
  assert.match(readme, /\[Everything Discord Bot License[^\]]*\]\(LICENSE\)/);
});
