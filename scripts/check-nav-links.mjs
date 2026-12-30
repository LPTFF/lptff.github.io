import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = path.join(root, 'src/views/home/tools/websiteGroups.json');
const concurrency = 8;
const timeoutMs = 8000;
const fallbackStatuses = new Set([403, 405, 501]);
const restrictedStatuses = new Set([401, 403, 429]);
const jsonOutput = process.argv.includes('--json');
const strictOutput = process.argv.includes('--strict');

const groups = JSON.parse(await fs.readFile(dataPath, 'utf8'));
const entries = groups.flatMap(group =>
  group.list.map(site => ({ category: group.category, ...site }))
);

function resultFor(entry, result) {
  return { category: entry.category, name: entry.name, url: entry.url, ...result };
}

async function probe(entry) {
  if (entry.selfHosted && !/^https:\/\//i.test(entry.url)) {
    return resultFor(entry, { kind: 'skipped', status: null, error: '站内路径无需外链探活' });
  }
  if (!/^https:\/\//i.test(entry.url)) {
    return resultFor(entry, { kind: 'failed', status: null, error: 'URL 必须使用 https://' });
  }

  const request = async method => {
    const response = await fetch(entry.url, {
      method,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'navigation-link-audit/1.0' },
    });
    return { status: response.status, method };
  };

  try {
    let response = await request('HEAD');
    if (fallbackStatuses.has(response.status)) response = await request('GET');
    if (response.status >= 200 && response.status < 400) {
      return resultFor(entry, { kind: 'ok', status: response.status, method: response.method });
    }
    if (restrictedStatuses.has(response.status)) {
      return resultFor(entry, { kind: 'restricted', status: response.status, method: response.method });
    }
    return resultFor(entry, { kind: 'failed', status: response.status, method: response.method, error: `HTTP ${response.status}` });
  } catch (error) {
    return resultFor(entry, {
      kind: 'failed',
      status: null,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

const results = [];
let nextIndex = 0;
async function worker() {
  while (true) {
    const index = nextIndex++;
    if (index >= entries.length) return;
    results[index] = await probe(entries[index]);
  }
}
await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, worker));

const summary = {
  total: results.length,
  ok: results.filter(item => item.kind === 'ok').length,
  restricted: results.filter(item => item.kind === 'restricted').length,
  skipped: results.filter(item => item.kind === 'skipped').length,
  failed: results.filter(item => item.kind === 'failed').length,
};
const report = {
  summary,
  restricted: results.filter(item => item.kind === 'restricted'),
  failures: results.filter(item => item.kind === 'failed'),
  skipped: results.filter(item => item.kind === 'skipped'),
};

if (jsonOutput) {
  console.log(JSON.stringify(report, null, 2));
}

console.log(`导航链接探活：总数 ${summary.total}，OK ${summary.ok}，受限 ${summary.restricted}，跳过站内 ${summary.skipped}，异常 ${summary.failed}`);
for (const item of [...report.restricted, ...report.failures]) {
  const detail = item.status ? `HTTP ${item.status}` : item.error;
  console.log(`- ${item.category} / ${item.name} / ${item.url} / ${detail}`);
}

if (strictOutput && (summary.restricted > 0 || summary.failed > 0)) {
  process.exitCode = 1;
}
