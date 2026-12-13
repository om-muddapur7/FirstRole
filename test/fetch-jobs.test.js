import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeBoard } from '../scripts/boards.js';
import { refresh } from '../scripts/fetch-jobs.js';

const one = { name: 'Example A', platform: 'lever', boardId: 'example-a' };
const two = { name: 'Example B', platform: 'ashby', boardId: 'example-b' };
const initial = { updatedAt: null, boards: {} };
const dayOne = '2026-07-01T00:00:00.000Z';
const dayTwo = '2026-07-02T00:00:00.000Z';
const leverRow = {
  id: 'a', text: 'Backend Engineer', categories: { location: 'Bangalore' },
  descriptionPlain: '0–1 years of experience. Familiarity with Python.',
  applyUrl: 'https://jobs.lever.co/example-a/a/apply',
};
const ashbyRow = {
  id: 'b', title: 'Backend Intern', location: 'India', workplaceType: 'Remote',
  descriptionPlain: 'Build APIs.', applyUrl: 'https://jobs.ashbyhq.com/example-b/b/application',
};
const options = (date, request, pause = async () => {}) => ({
  now: () => new Date(date), request, pause, logger: { log() {}, error() {} },
});

test('retains failed boards, deletes postings missing from a successful board, and waits between boards', async () => {
  const events = [];
  const first = await refresh([one, two], initial, options(dayOne, async (url) => {
    events.push(url.includes('lever.co') ? 'lever' : 'ashby');
    return Response.json(url.includes('lever.co') ? [leverRow] : { jobs: [ashbyRow] });
  }, async (ms) => { events.push(ms); }));
  assert.deepEqual(events, ['lever', 1000, 'ashby']);
  assert.equal(first.publicFeed.jobs.length, 2);
  const second = await refresh([one, two], first.cache, options(dayTwo, async (url) =>
    url.includes('lever.co') ? new Response('', { status: 503 }) : Response.json({ jobs: [] })));
  assert.equal(second.failed, 1);
  assert.equal(second.publicFeed.updatedAt, dayTwo);
  assert.deepEqual(second.publicFeed.jobs.map(({ id, firstSeen, lastSeen }) => [id, firstSeen, lastSeen]),
    [['lever:example-a:a', dayOne, dayOne]]);
});

test('deduplicates tracked URLs and preserves the first-seen date across review and approval', async () => {
  const first = await refresh([one], initial, options(dayOne, async () =>
    Response.json([{ ...leverRow, descriptionPlain: 'Build APIs.' }])));
  assert.equal(first.publicFeed.jobs.length, 0);
  assert.equal(first.reviewFeed.jobs.length, 1);
  const second = await refresh([one], first.cache, options(dayTwo, async () =>
    Response.json([leverRow, { ...leverRow, id: 'duplicate', applyUrl: leverRow.applyUrl + '?utm_source=test' }])));
  assert.equal(second.reviewFeed.jobs.length, 0);
  assert.equal(second.publicFeed.jobs.length, 1);
  assert.equal(second.publicFeed.jobs[0].firstSeen, dayOne);
  assert.equal(second.publicFeed.jobs[0].lastSeen, dayTwo);
});

test('deduplicates identical reposts with different application URLs', async () => {
  const result = await refresh([one], initial, options(dayOne, async () => Response.json([
    leverRow,
    { ...leverRow, id: 'copy', applyUrl: 'https://jobs.lever.co/example-a/copy/apply' },
    { ...leverRow, id: 'other-city', applyUrl: 'https://jobs.lever.co/example-a/other-city/apply',
      categories: { location: 'Pune' } },
  ])));
  assert.equal(result.publicFeed.jobs.length, 2);
  assert.deepEqual(result.publicFeed.jobs.map((job) => job.location).sort(), ['Bangalore', 'Pune']);
});

test('an unexpected payload preserves the cached board and freshness timestamp', async () => {
  const first = await refresh([one], initial, options(dayOne, async () => Response.json([leverRow])));
  const failed = await refresh([one], first.cache, options(dayTwo, async () => Response.json({ error: 'Unavailable' })));
  assert.deepEqual(failed.cache, first.cache);
  assert.equal(failed.success, 0);
});

test('reads Greenhouse markup and keeps distinct Greenhouse application links', () => {
  const company = { name: 'Example C', platform: 'greenhouse', boardId: 'example-c' };
  const { jobs } = normalizeBoard({ jobs: [{
    id: 1, title: 'QA Intern', location: { name: 'Pune' },
    absolute_url: 'https://example.com/jobs?gh_jid=1',
    content: '&lt;p&gt;0–1 years of experience.&lt;/p&gt;&lt;p&gt;SQL &amp; Python&lt;/p&gt;',
  }] }, company);
  assert.equal(jobs[0].description, '0–1 years of experience.\n\nSQL & Python');
  assert.deepEqual(jobs[0].skills, ['Python', 'SQL']);
  assert.equal(jobs[0].applyUrl, 'https://example.com/jobs?gh_jid=1');
});

test('checks Lever requirements outside the main description', () => {
  const { jobs } = normalizeBoard([{ ...leverRow, lists: [
    { text: 'Requirements', content: '<li>2+ years of backend experience.</li>' },
  ] }], one);
  assert.match(jobs[0].description, /2\+ years of backend experience/);
});

test('uses Ashby workplace type and secondary locations', () => {
  const { jobs } = normalizeBoard({ jobs: [{
    ...ashbyRow, location: 'London', workplaceType: 'Hybrid', isRemote: true,
    secondaryLocations: [{ location: 'Pune', address: { postalAddress: { addressCountry: 'India' } } }],
  }, { ...ashbyRow, isListed: false }] }, two);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].location, 'London / Pune / India');
  assert.equal(jobs[0].remote, false);
});
