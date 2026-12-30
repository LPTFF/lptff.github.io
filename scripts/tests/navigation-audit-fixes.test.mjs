import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const websiteGroupsPath = path.join(root, 'src/views/home/tools/websiteGroups.json');
const websiteGroups = JSON.parse(fs.readFileSync(websiteGroupsPath, 'utf8'));
const navigationEntries = websiteGroups.flatMap(group =>
  group.list.map(site => ({ ...site, category: group.category }))
);

let matchesQuery;
let normalizeContentTag;
let contentTags;
let isStale;
let buildFreshnessState;
let getDegradedTitle;
let freshnessModulePath;

before(async () => {
  ({ matchesQuery } = await import('../../src/utils/pinyinMatch.ts'));
  ({ normalizeContentTag, contentTags } = await import('../../src/utils/contentTagCounts.ts'));
  const freshnessSource = fs.readFileSync(path.join(root, 'src/utils/collectionFreshness.ts'), 'utf8');
  const policy = JSON.parse(fs.readFileSync(path.join(root, 'extension/content-freshness.json'), 'utf8'));
  const source = freshnessSource.replace(
    /import policy from "\.\.\/\.\.\/extension\/content-freshness\.json";/,
    `const policy = ${JSON.stringify(policy)};`
  );
  freshnessModulePath = path.join(os.tmpdir(), `lptff-collection-freshness-${process.pid}.ts`);
  fs.writeFileSync(freshnessModulePath, source);
  ({ isStale, buildFreshnessState, getDegradedTitle } = await import(pathToFileURL(freshnessModulePath)));
});

after(() => {
  if (freshnessModulePath) fs.rmSync(freshnessModulePath, { force: true });
});

test('websiteGroups.json satisfies the navigation data contract', () => {
  assert.ok(Array.isArray(websiteGroups));
  assert.ok(websiteGroups.length > 0);

  for (const group of websiteGroups) {
    assert.equal(typeof group.category, 'string');
    assert.match(group.category.trim(), /[\u3400-\u9fff]/);
    assert.ok(!/^(other|frequently used)$/.test(group.category.trim().toLowerCase()));
    assert.ok(Array.isArray(group.list));

    for (const site of group.list) {
      for (const field of ['name', 'url', 'desc']) {
        assert.equal(typeof site[field], 'string');
        assert.ok(site[field].trim(), `${group.category} has an empty ${field}`);
      }
      assert.doesNotMatch(site.url, /^http:\/\//i);
      if (!site.selfHosted) assert.match(site.url, /^https:\/\//i);
    }
  }

  const normalizedUrls = new Map();
  for (const site of navigationEntries) {
    if (!/^https:\/\//i.test(site.url)) continue;
    const normalizedUrl = site.url.replace(/\/+$/, '').toLowerCase();
    const previous = normalizedUrls.get(normalizedUrl);
    assert.equal(previous, undefined, `duplicate navigation URL: ${site.url}`);
    normalizedUrls.set(normalizedUrl, site);
  }

  const names = new Map();
  for (const site of navigationEntries) {
    const entries = names.get(site.name) || [];
    entries.push(site);
    names.set(site.name, entries);
  }
  for (const [name, entries] of names) {
    if (entries.length > 1) {
      assert.equal(new Set(entries.map(entry => entry.url)).size, entries.length, `same-name entries are indistinguishable: ${name}`);
    }
  }
});

test('pinyin matching supports source text, full pinyin and initials', () => {
  assert.equal(matchesQuery('银行服务', '银行'), true);
  assert.equal(matchesQuery('银行服务', 'YINHANG'), true);
  assert.equal(matchesQuery('银行服务', 'yh'), true);
  assert.equal(matchesQuery('免费福利', '福利'), true);
  assert.equal(matchesQuery('影音工具', '影音'), true);
  assert.equal(matchesQuery('影音工具', '工具'), true);
  assert.equal(matchesQuery('银行服务', ''), true);
  assert.equal(matchesQuery('银行服务', '不存在'), false);
});

test('content tags normalize spacing, aliases and category duplicates', () => {
  assert.equal(normalizeContentTag(' AI 工具 '), 'AI工具');
  assert.equal(normalizeContentTag('免费'), '免费资源');
  assert.equal(normalizeContentTag('免费资源'), '免费资源');
  assert.deepEqual(contentTags({
    ecosystem: {
      category: 'AI工具',
      signals: [' AI 工具 ', '免费', '免费资源', '  GitHub  '],
    },
  }), ['免费资源', 'GitHub']);
});

test('freshness marks old or degraded collections stale and uses degraded titles', () => {
  const now = Date.parse('2026-12-30T00:00:00Z');
  assert.equal(isStale(now - 49 * 60 * 60 * 1000, now), true);
  assert.equal(isStale(now - 1 * 60 * 60 * 1000, now, 'degraded'), true);
  assert.equal(isStale(now - 1 * 60 * 60 * 1000, now, 'success', true), true);
  assert.equal(isStale(now - 47 * 60 * 60 * 1000, now, 'success'), false);

  assert.equal(getDegradedTitle('热门内容', '数据暂非实时', true), '数据暂非实时');
  assert.equal(getDegradedTitle('今日更新', '数据暂非实时', true), '数据暂非实时');
  assert.equal(buildFreshnessState({
    updatedAt: now - 49 * 60 * 60 * 1000,
    now,
    status: 'degraded',
  }).title, '数据暂非实时');
});
