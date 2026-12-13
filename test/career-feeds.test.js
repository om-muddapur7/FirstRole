import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchBoard } from '../scripts/boards.js';
import { filterJob } from '../scripts/filter.js';

test('reads Amazon India portal pages at least one second apart and keeps required qualifications', async () => {
  const actions = [];
  const company = { platform: 'amazon', boardId: 'amazon-india', name: 'Amazon' };
  const board = await fetchBoard(company, async (url) => {
    const query = new URL(url).searchParams;
    assert.equal(query.get('country'), 'IND');
    const offset = query.get('offset');
    actions.push(offset);
    return Response.json({ hits: 2, jobs: [{
      id_icims: offset, title: 'Software Engineer Intern', job_path: `/en/jobs/${offset}/software-engineer-intern`,
      country_code: 'IND', location: 'Bengaluru', basic_qualifications: '2 years of experience required.',
      description: 'Build backend systems.',
    }] });
  }, undefined, async (ms) => { actions.push(ms); });
  assert.deepEqual(actions, ['0', 1000, '1']);
  assert.equal(board.count, 2);
  assert.equal(board.jobs[0].applyUrl, 'https://www.amazon.jobs/en/jobs/0/software-engineer-intern');
  assert.equal(filterJob(board.jobs[0]).status, 'rejected');
});

test('loads India SmartRecruiters postings and qualifies a structured internship', async () => {
  const company = { platform: 'smartrecruiters', boardId: 'ExampleEmployer', name: 'Example Employer' };
  const actions = [];
  const { jobs } = await fetchBoard(company, async (url) => {
    actions.push(url);
    if (url.includes('?')) {
      assert.equal(new URL(url).searchParams.get('country'), 'in');
      return Response.json({ totalFound: 1, content: [{ id: 'example', name: 'Data Engineering', experienceLevel: { label: 'Internship' } }] });
    }
    return Response.json({
      name: 'Data Engineering', applyUrl: 'https://jobs.smartrecruiters.com/ExampleEmployer/example',
      location: { country: 'in', city: 'Pune' }, experienceLevel: { label: 'Internship' },
      jobAd: { sections: { jobDescription: { title: 'Job Description', text: '<p>Build data pipelines.</p>' } } },
    });
  }, undefined, async (ms) => { actions.push(ms); });
  assert.equal(actions.length, 3);
  assert.equal(actions[1], 1000);
  assert.equal(jobs[0].location, 'Pune, India');
  assert.equal(filterJob(jobs[0]).status, 'approved');
});

test('uses the Workable application URL and published India locations', async () => {
  const company = { platform: 'workable', boardId: 'example', name: 'Example Employer' };
  const applyUrl = 'https://apply.workable.com/j/example/apply';
  const { jobs } = await fetchBoard(company, async (url) => {
    assert.equal(new URL(url).searchParams.get('details'), 'true');
    return Response.json({ jobs: [{
      shortcode: 'example', title: 'Backend Intern', application_url: applyUrl,
      description: '<p>Build REST APIs.</p>', locations: [{ city: 'Pune', countryCode: 'IN' }],
    }] });
  });
  assert.equal(jobs[0].applyUrl, applyUrl);
  assert.equal(filterJob(jobs[0]).status, 'approved');
});

test('keeps published Recruitee details and excludes an offer after its closing date', async () => {
  const company = { platform: 'recruitee', boardId: 'example', name: 'Example Employer' };
  const row = { id: 1, title: 'Backend Intern', careers_url: 'https://example.recruitee.com/o/backend-intern',
    description: '<p>Build REST APIs.</p>', requirements: '<p>0–1 years of experience.</p>',
    location: 'Pune, India', hybrid: true, remote: true };
  const { count, jobs } = await fetchBoard(company, async () =>
    Response.json({ offers: [row, { ...row, id: 2, close_at: '2000-01-01' }] }));
  assert.equal(count, 2);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].remote, false);
  assert.match(jobs[0].description, /0–1 years/);
});

test('reads official Accenture job-page metadata and skips missing postings', async () => {
  const company = { platform: 'accenture', boardId: 'AIOC-S100_en', name: 'Accenture' };
  const { jobs } = await fetchBoard(company, async (url) => {
    assert.equal(new URL(url).hostname, 'www.accenture.com');
    const posting = { '@type': 'JobPosting', title: 'Web Developer New Associate',
      jobLocation: [{ address: { addressLocality: 'Pune', addressCountry: 'IN' } }],
      description: '<p>Build pages with HTML and CSS.</p>',
      experienceRequirements: { monthsOfExperience: '0-12' },
    };
    return new Response(`<script type="application/ld+json">${JSON.stringify(posting)}</script>`);
  }, undefined, async () => {});
  assert.equal(jobs.length, 1);
  assert.equal(filterJob(jobs[0]).status, 'approved');
  const closed = await fetchBoard(company, async () => new Response('', { status: 302,
    headers: { Location: '/in-en/careers/jobsearch' } }));
  assert.equal(closed.count, 0);
});
