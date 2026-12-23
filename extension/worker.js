import { completeForm } from './form.js';
import { submissionState } from './submission-state.js';
import { uploadAshbyResume } from './ashby-resume.js';

import { applicationUrl, applicationIdentity } from './application-url.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pending = 'Submission unverified · check employer tab';
const resumeRetry = { status: 'Résumé upload not confirmed', resumeRetry: true };
const unverified = { status: 'Submission unverified', unverifiedRetry: true };

const historyPrefix = (account) => typeof account === 'string' && /^account:[a-zA-Z0-9-]{1,100}$/.test(account)
  ? 'application-history:' + account + ':' : undefined;

async function saveHistory(account, job, status) {
  const prefix = historyPrefix(account);
  if (!prefix || ![job?.id, job?.title, job?.company, status].every((value) => typeof value === 'string' && value.length > 0 && value.length < 500)) return;
  const key = prefix + job.id;
  await navigator.locks.request(key, async () => {
    const previous = (await chrome.storage.local.get(key))[key];
    if (previous?.submittedAt) return;
    const updatedAt = new Date().toISOString();
    const { id, title, company } = job;
    await chrome.storage.local.set({ [key]: {
      id, title, company, status, firstAttemptAt: previous?.firstAttemptAt ?? updatedAt, updatedAt,
      ...(status === 'Submitted' ? { submittedAt: updatedAt } : {}),
    } });
  });
}

async function readHistory(account) {
  const prefix = historyPrefix(account);
  if (!prefix) return [];
  return Object.entries(await chrome.storage.local.get(null)).filter(([key]) => key.startsWith(prefix)).map(([, record]) => record);
}

async function rejectedResumeTab(url, profile) {
  if (url.hostname !== 'jobs.ashbyhq.com') return;
  const tabs = await chrome.tabs.query({ url: url.href });
  const checked = await Promise.all(tabs.map(async (tab) => {
    if (tab.url !== url.href || tab.status !== 'complete') return;
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id }, func: completeForm, args: [url.href, profile, null, false, {}, true],
    }).catch(() => [{}]);
    return result === true ? tab : undefined;
  }));
  const rejected = checked.filter(Boolean);
  return rejected.length === 1 ? rejected[0] : undefined;
}

async function checkSubmission(tabId, url, profile) {
  if (!tabId) return 'unknown';
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab || tab.status !== 'complete') return 'unknown';
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId }, func: submissionState, args: [url.href, profile.email],
  }).catch(() => [{}]);
  return result ?? 'unknown';
}

export async function apply({ job, profile, resume, answers }, progressTabId) {
  const url = applicationUrl(job.url, job.id);
  if (!url) return 'Open manually · unsupported form';
  const identity = profile.email.trim().toLowerCase() + ':' + applicationIdentity(url);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
  const key = 'attempt:' + Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return navigator.locks.request(key, async () => {
    const pausedKey = 'paused:' + key;
    const pausedId = (await chrome.storage.session.get(pausedKey))[pausedKey];
    const previous = (await chrome.storage.local.get(key))[key];
    if (previous === 'Submitted') return previous;
    let rejected;
    let freshRetry = false;
    if (previous === pending || previous?.status === pending) {
      if (previous?.tabId && pausedId === previous.tabId) {
        const outcome = await checkSubmission(previous.tabId, url, profile);
        if (outcome === 'submitted') {
          await chrome.storage.local.set({ [key]: 'Submitted' });
          return 'Submitted';
        }
        if (outcome === 'rejected' || outcome === 'resume-rejected') rejected = await chrome.tabs.get(previous.tabId).catch(() => null);
      } else {
        rejected = await rejectedResumeTab(url, profile);
      }
      if (!rejected && job.retryUnverified !== true) return unverified;
      freshRetry = !rejected;
      // A visible rejection or the applicant's explicit retry decision releases the previous hold.
      await chrome.storage.local.remove(key);
    } else if (previous) return previous;
    const pausedTab = pausedId ? await chrome.tabs.get(pausedId).catch(() => null) : null;
    const greenhouse = /^(job-)?boards\.(eu\.)?greenhouse\.io$/.test(url.hostname);
    const progressTab = greenhouse && progressTabId ? await chrome.tabs.get(progressTabId).catch(() => null) : null;
    const tab = rejected?.url === url.href ? rejected
      : !freshRetry && pausedTab?.url === url.href ? pausedTab : await chrome.tabs.create({ url: url.href, active: false });
    await chrome.storage.session.set({ [pausedKey]: tab.id });
    const activateForm = Boolean(progressTab?.active);
    if (activateForm) await chrome.tabs.update(tab.id, { active: true });
    try {
      let resumeRetried = false;
      let identityRetried = false;
      const formWorld = greenhouse ? 'MAIN' : 'ISOLATED';
      attempts: for (let attempt = 0; attempt < 40; attempt++) {
        await wait(500);
        const current = await chrome.tabs.get(tab.id);
        if (current.status !== 'complete') continue;
        if (current.url !== url.href) return 'Review redirected page';
        const [{ result }] = await chrome.scripting.executeScript({
          target: { tabId: tab.id }, world: formWorld, func: completeForm, args: [url.href, profile, resume, false, answers],
        });
        if (!result) continue;
        if (result !== 'ready') return result;
        if (url.hostname === 'jobs.ashbyhq.com' && resume) {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id }, world: 'MAIN', func: uploadAshbyResume, args: [url.href, resume],
          }).catch(() => []);
        }
        await chrome.storage.local.set({ [key]: { status: pending, tabId: tab.id } });
        const [{ result: sent }] = await chrome.scripting.executeScript({
          target: { tabId: tab.id }, world: formWorld, func: completeForm, args: [url.href, profile, resume && { name: resume.name }, true, answers],
        });
        if (sent !== 'clicked') {
          await chrome.storage.local.remove(key);
          if (sent === 'Review identity fields' && !identityRetried) {
            identityRetried = true;
            await wait(1500);
            continue attempts;
          }
          return sent || 'Review employer form';
        }
        for (let check = 0; check < 35; check++) {
          await wait(1000);
          const outcome = await checkSubmission(tab.id, url, profile);
          if (outcome === 'submitted') {
            await chrome.storage.local.set({ [key]: 'Submitted' });
            await chrome.storage.session.remove(pausedKey);
            return 'Submitted';
          }
          if (outcome === 'resume-rejected' || outcome === 'rejected') {
            await chrome.storage.local.remove(key);
            if (!resumeRetried) {
              resumeRetried = true;
              continue attempts;
            }
            return outcome === 'resume-rejected' ? resumeRetry : 'Review incomplete form';
          }
        }
        return unverified;
      }
      return 'Review employer form';
    } finally {
      if (activateForm && (await chrome.tabs.get(tab.id).catch(() => null))?.active) {
        await chrome.tabs.update(progressTabId, { active: true }).catch(() => {});
      }
    }
  });
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url) return;
  const origin = new URL(sender.url);
  if (origin.pathname !== '/applications' || !['https://firstrole-om-muddapur7.pages.dev', 'http://localhost:5173', 'http://localhost:5174'].includes(origin.origin)) return;
  if (message.historyAccount) {
    readHistory(message.historyAccount).then((records) => respond({ records }), () => respond({ records: [] }));
    return true;
  }
  (async () => {
    await saveHistory(message.account, message.job, 'Waiting').catch(() => {});
    const result = await apply(message, sender.tab?.id).catch(() => 'Check employer tab');
    const outcome = typeof result === 'string' ? { status: result } : result;
    await saveHistory(message.account, message.job, outcome.status).catch(() => {});
    respond(outcome);
  })();
  return true;
});
