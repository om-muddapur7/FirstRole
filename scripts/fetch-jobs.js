import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { boardKey, canonicalApplyUrl, fetchBoard, validateCompanies } from './boards.js';
import { filterJob } from './filter.js';

const interval = 1000;
const projectDir = new URL('../', import.meta.url);
const byNewest = (a, b) => b.firstSeen.localeCompare(a.firstSeen) || a.id.localeCompare(b.id);

function mergeBoard(jobs, previous, timestamp) {
  const previousById = new Map(previous.map((job) => [job.id, job]));
  const previousByUrl = new Map(previous.map((job) => [canonicalApplyUrl(job.applyUrl), job]));
  const ids = new Set();
  const urls = new Set();
  const current = [];
  for (const job of jobs) {
    const url = canonicalApplyUrl(job.applyUrl);
    if (ids.has(job.id) || urls.has(url)) continue;
    ids.add(job.id);
    urls.add(url);
    const result = filterJob(job);
    if (result.status === 'rejected') continue;
    const old = previousById.get(job.id) ?? previousByUrl.get(url);
    const { status, reason, category = null } = result;
    current.push({
      ...job, category, status, filterReason: reason,
      firstSeen: old?.firstSeen ?? timestamp, lastSeen: timestamp,
    });
  }
  return current;
}

function uniqueListings(jobs) {
  const listings = new Map();
  for (const job of jobs.toSorted(byNewest)) {
    const key = canonicalApplyUrl(job.applyUrl);
    const existing = listings.get(key);
    if (!existing || (existing.status === 'review' && job.status === 'approved')) listings.set(key, job);
  }
  const rank = (job) => job.status === 'approved' ? 0 : 1;
  const fingerprints = new Set();
  return [...listings.values()].sort((a, b) => rank(a) - rank(b) || byNewest(a, b)).filter((job) => {
    const fingerprint = [job.company, job.title, job.location, job.description]
      .map((value) => value.toLowerCase().trim().replace(/\s+/g, ' ')).join('\u0000');
    if (fingerprints.has(fingerprint)) return false;
    fingerprints.add(fingerprint);
    return true;
  }).sort(byNewest);
}

export function buildFeeds(cache) {
  const jobs = uniqueListings(Object.values(cache.boards).flat());
  return {
    publicFeed: { updatedAt: cache.updatedAt, jobs: jobs.filter((job) => job.status === 'approved') },
    reviewFeed: { updatedAt: cache.updatedAt, jobs: jobs.filter((job) => job.status === 'review') },
  };
}

export async function refresh(companies, previous, options = {}) {
  validateCompanies(companies);
  const { request = fetch, pause = wait, now = () => new Date(), logger = console, verify = false } = options;
  const boards = {};
  let success = 0;

  for (const [index, company] of companies.entries()) {
    if (index > 0) await pause(interval);
    const key = boardKey(company);
    const old = previous.boards[key] ?? [];
    try {
      const { count, jobs } = await fetchBoard(company, request, undefined, pause);
      if (verify && count === 0) throw new Error('The board returned zero postings.');
      boards[key] = verify ? old : mergeBoard(jobs, old, now().toISOString());
      success += 1;
      logger.log(`${company.name}: ${count} source postings`);
    } catch (error) {
      boards[key] = old;
      const detail = error.cause?.code ? ` (${error.cause.code})` : '';
      logger.error(`${company.name}: ${error.message}${detail}. Kept ${old.length} cached listings.`);
    }
  }
  const updatedAt = success > 0 ? now().toISOString() : previous.updatedAt;
  const cache = { updatedAt, boards };
  return {
    success,
    failed: companies.length - success,
    cache,
    ...buildFeeds(cache),
  };
}

async function readCache(url) {
  try {
    const cache = JSON.parse(await readFile(url, 'utf8'));
    if (!cache?.boards || typeof cache.boards !== 'object' || Array.isArray(cache.boards)
        || Object.values(cache.boards).some((jobs) => !Array.isArray(jobs))) {
      throw new Error('The board cache is invalid.');
    }
    return cache;
  } catch (error) {
    if (error.code === 'ENOENT') return { updatedAt: null, boards: {} };
    throw error;
  }
}

async function writeJson(url, value) {
  const temp = new URL(`.${randomUUID()}.tmp`, url);
  try {
    await writeFile(temp, JSON.stringify(value, null, 2) + '\n', 'utf8');
    await rename(temp, url);
  } finally {
    await rm(temp, { force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--verify')) {
    throw new Error('Run npm run fetch:jobs, or npm run verify:boards to check the boards.');
  }
  const verify = args[0] === '--verify';
  const companies = JSON.parse(await readFile(new URL('companies.json', projectDir), 'utf8'));
  const cacheUrl = new URL('data/board-cache.json', projectDir);
  const previous = verify ? { updatedAt: null, boards: {} } : await readCache(cacheUrl);
  const result = await refresh(companies, previous, { verify });
  if (verify) {
    console.log(`Verified ${result.success} of ${companies.length} boards with postings.`);
    if (result.failed) process.exitCode = 1;
    return;
  }
  if (result.success === 0) {
    console.error('Every board failed. Existing files were left in place.');
    process.exitCode = 1;
    return;
  }

  await mkdir(new URL('data/', projectDir), { recursive: true });
  await writeJson(cacheUrl, result.cache);
  await writeJson(new URL('data/review.json', projectDir), result.reviewFeed);
  await writeJson(new URL('data/jobs.json', projectDir), result.publicFeed);
  console.log(`Updated ${result.success} boards, ${result.failed} failed. ${result.publicFeed.jobs.length} public jobs and ${result.reviewFeed.jobs.length} for review.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
