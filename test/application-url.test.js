import assert from 'node:assert/strict';
import test from 'node:test';
import { applicationUrl, applicationIdentity } from '../extension/application-url.js';

test('custom SambaNova careers links resolve to the verified Greenhouse embedded application', () => {
  const id = 'greenhouse:sambanovasystems:6271382004';
  const url = applicationUrl('https://sambanova.ai/sambanova-available-positions/?gh_jid=6271382004', id);
  assert.equal(url.href, 'https://job-boards.greenhouse.io/embed/job_app?for=sambanovasystems&token=6271382004');
  assert.notEqual(applicationIdentity(url), applicationIdentity(applicationUrl('https://sambanova.ai/?gh_jid=6271382005', 'greenhouse:sambanovasystems:6271382005')));
  assert.equal(applicationUrl('https://sambanova.ai/?gh_jid=6271382005', id), undefined);
  assert.equal(applicationUrl('https://sambanova.ai/?gh_jid=6271382004', 'lever:sambanova:6271382004'), undefined);
  assert.equal(applicationUrl('https://job-boards.greenhouse.io/sambanovasystems/jobs/6271382004', id).pathname, '/sambanovasystems/jobs/6271382004');
});
