import assert from 'node:assert/strict';
import test from 'node:test';
import { submissionState } from '../extension/submission-state.js';

const url = 'https://jobs.ashbyhq.com/example/129ad76d-c5fd-4190-a5d9-688cafbe1916/application';
const email = 'applicant@example.com';
const job = { id: 'ashby:example:job', url };
const profile = { email };
const pending = 'Submission unverified · check employer tab';
const identity = email + ':' + new URL(url).origin + new URL(url).pathname;
const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
const attemptKey = 'attempt:' + Buffer.from(hash).toString('hex');

function setGlobals(t, replacements) {
  const originals = Object.keys(replacements).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, value] of Object.entries(replacements)) Object.defineProperty(globalThis, key, { value, configurable: true });
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
}

test('Ashby receipt verification distinguishes a visible receipt, rejection and an unfinished form', (t) => {
  const visible = { getClientRects: () => [{}], closest: () => null };
  const input = { ...visible, value: email };
  let rejection = '';
  let receipt = '';
  let formVisible = true;
  const form = { querySelectorAll: (selector) => selector === 'input[type=email]'
    ? [input] : rejection ? [{ ...visible, textContent: rejection }] : [] };
  setGlobals(t, {
    location: new URL(url),
    document: {
      querySelectorAll: () => formVisible ? [form] : [],
      querySelector: () => ({ innerText: receipt }),
    },
  });
  assert.equal(submissionState(url, email), 'unknown');
  rejection = 'Missing entry for required field:Resume';
  assert.equal(submissionState(url, email), 'resume-rejected');
  assert.equal(submissionState(url, 'other@example.com'), 'unknown');
  formVisible = false;
  receipt = 'Your application has been successfully submitted!';
  assert.equal(submissionState(url, email), 'submitted');
  assert.equal(submissionState(url.replace('/example/', '/another/'), email), 'unknown');
});

function workerHarness(t, previous, outcomes = ['submitted']) {
  const local = new Map(previous ? [[attemptKey, previous]] : []);
  const session = new Map();
  const tabs = new Map();
  let clicks = 0;
  let created = 0;
  if (previous?.tabId) {
    tabs.set(previous.tabId, { id: previous.tabId, url, status: 'complete' });
    session.set('paused:' + attemptKey, previous.tabId);
  }
  const storage = (map) => ({
    get: async (key) => ({ [key]: map.get(key) }),
    set: async (entries) => { for (const [key, value] of Object.entries(entries)) map.set(key, value); },
    remove: async (key) => { map.delete(key); },
  });
  setGlobals(t, {
    navigator: { locks: { request: async (_key, callback) => callback() } },
    chrome: {
      runtime: { onMessage: { addListener() {} } },
      storage: { local: storage(local), session: storage(session) },
      tabs: {
        query: async () => [...tabs.values()],
        get: async (id) => { if (!tabs.has(id)) throw new Error('Closed tab'); return tabs.get(id); },
        create: async () => { const tab = { id: 100 + ++created, url, status: 'complete' }; tabs.set(tab.id, tab); return tab; },
      },
      scripting: { executeScript: async ({ func, args }) => {
        if (func.name === 'submissionState') return [{ result: outcomes.shift() ?? 'unknown' }];
        if (args[5]) return [{ result: false }];
        if (args[3] === true) { clicks++; return [{ result: 'clicked' }]; }
        return [{ result: 'ready' }];
      } },
    },
  });
  t.mock.method(globalThis, 'setTimeout', (callback) => queueMicrotask(callback));
  return { local, clicks: () => clicks, created: () => created };
}

test('a legacy unverified submission permits a new attempt only after explicit retry authorization', async (t) => {
  const harness = workerHarness(t, pending);
  const { apply } = await import('../extension/worker.js');
  assert.deepEqual(await apply({ job, profile }), { status: 'Submission unverified', unverifiedRetry: true });
  assert.equal(harness.clicks(), 0);
  assert.equal(await apply({ job: { ...job, retryUnverified: true }, profile }), 'Submitted');
  assert.equal(harness.local.get(attemptKey), 'Submitted');
  assert.equal(await apply({ job: { ...job, retryUnverified: true }, profile }), 'Submitted');
  assert.equal(harness.created(), 1);
  assert.equal(harness.clicks(), 1);
});

test('rechecks a saved employer tab and records a previously unverified receipt without another submission', async (t) => {
  const harness = workerHarness(t, { status: pending, tabId: 55 });
  const { apply } = await import('../extension/worker.js');
  assert.equal(await apply({ job, profile }), 'Submitted');
  assert.equal(harness.clicks(), 0);
  assert.equal(harness.created(), 0);
});

test('automatically retries a rejected Ashby résumé once in the same tab', async (t) => {
  const harness = workerHarness(t, undefined, ['resume-rejected', 'submitted']);
  const { apply } = await import('../extension/worker.js');
  assert.equal(await apply({ job, profile }), 'Submitted');
  assert.equal(harness.created(), 1);
  assert.equal(harness.clicks(), 2);
});

test('stops after one automatic retry when the employer still rejects the résumé', async (t) => {
  const harness = workerHarness(t, undefined, ['resume-rejected', 'resume-rejected']);
  const { apply } = await import('../extension/worker.js');
  assert.deepEqual(await apply({ job, profile }), { status: 'Résumé upload not confirmed', resumeRetry: true });
  assert.equal(harness.clicks(), 2);
  assert.equal(harness.local.has(attemptKey), false);
});
