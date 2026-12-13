import assert from 'node:assert/strict';
import test from 'node:test';
import { extractSkills, filterJob } from '../scripts/filter.js';

const base = {
  title: 'Frontend Engineer',
  location: 'Bengaluru',
  description: '0–1 years of professional experience. Familiarity with React.',
  remote: false,
};

for (const [name, changes, expected] of [
  ['accepts zero to one year in India', {}, 'approved'],
  ['accepts a range with an eligible minimum', { description: '0 to 2 years of experience.' }, 'approved'],
  ['accepts a stated minimum of one year', { description: 'A minimum of 1 year of experience.' }, 'approved'],
  ['accepts tech internships', { title: 'Backend Intern', description: 'Build APIs.' }, 'approved'],
  ['accepts graduate roles', { title: 'New Grad Backend Engineer', description: 'Build APIs.' }, 'approved'],
  ['accepts graduate engineer titles', { title: 'Graduate Data Engineer', description: 'Build pipelines.' }, 'approved'],
  ['categorizes a graduate software role by explicit backend responsibilities', { title: 'Graduate Software Engineer', description: 'Design REST APIs.' }, 'approved'],
  ['reviews a generic graduate software role without category evidence', { title: 'Graduate Software Engineer', description: 'Write maintainable code.' }, 'review'],
  ['accepts fresher eligibility in the description', { description: 'Freshers are welcome to apply.' }, 'approved'],
  ['accepts remote India', { location: 'Remote (India)', remote: true }, 'approved'],
  ['accepts an explicitly worldwide remote role', { location: 'Worldwide', remote: true }, 'approved'],
  ['accepts explicit remote eligibility in the description', { location: 'Remote', remote: true, description: '0–1 years of experience. This role is remote in India.' }, 'approved'],
  ['rejects on-site roles outside India', { location: 'London, UK' }, 'rejected'],
  ['rejects US-only remote roles', { location: 'Remote – US only', remote: true }, 'rejected'],
  ['rejects an explicit India exclusion', { location: 'Remote', remote: true, description: 'Hiring worldwide except India.' }, 'rejected'],
  ['rejects a two-year experience requirement', { description: 'You must have at least 2 years of React experience.' }, 'rejected'],
  ['rejects a two-year minimum from a labeled experience field', { description: 'Years of experience: 2-4' }, 'rejected'],
  ['rejects a hard requirement stated in the title', { title: 'QA Engineer – 3+ years experience' }, 'rejected'],
  ['reviews a walk-in for a date that already passed', { title: 'Walk-In Interview - QA Engineer - 13th August 2020', publishedAt: '2020-08-01' }, 'review'],
  ['rejects third-party recruiting posts', { description: '0–1 years of experience. This role is for one of our clients.' }, 'rejected'],
  ['rejects a work duration stated without the word experience', { title: 'Frontend Intern', description: 'Three years developing with React.' }, 'rejected'],
  ['rejects a two-year range minimum written in words', { description: 'Two to four years of professional experience.' }, 'rejected'],
  ['rejects 24 months of experience', { description: '24 months of experience required.' }, 'rejected'],
  ['rejects a higher requirement after a fresher range', { description: '0–1 years of experience, but 3 years of experience with Java is required.' }, 'rejected'],
  ['rejects internships with hard experience requirements', { title: 'Frontend Intern', description: '2+ years of experience required.' }, 'rejected'],
  ['accepts roles with only optional additional experience', { description: '0–1 years of experience required. Three years of React experience preferred.' }, 'approved'],
  ['accepts roles with a preferred qualifications section', { description: '0–1 years of experience required.\nPreferred qualifications\nThree years of React experience.' }, 'approved'],
  ['ignores company age', { title: 'Frontend Intern', description: 'We have 10 years in business. Build software.' }, 'approved'],
  ['reviews remote roles with unknown eligibility', { location: 'Remote', remote: true }, 'review'],
  ['reviews regional remote roles without explicit India eligibility', { location: 'APAC', remote: true }, 'review'],
  ['reviews a missing location', { location: '' }, 'review'],
  ['reviews entry-level jobs with unclear experience', { title: 'Junior Frontend Developer', description: 'Build interfaces.' }, 'review'],
  ['reviews a minimum between one and two years', { description: '18 months of React experience required.' }, 'review'],
  ['reviews jobs with no description', { title: 'Backend Intern', description: '' }, 'review'],
  ['reviews internships outside tech categories', { title: 'Sales Intern', description: 'Build relationships with customers.' }, 'review'],
  ['reviews non-tech internships within a tech company', { title: 'Talent  Acquisition Internship', team: 'AI Operations', description: 'Schedule interviews.' }, 'review'],
]) {
  test(name, () => {
    const result = filterJob({ ...base, ...changes });
    assert.equal(result.status, expected);
    assert.ok(result.reason);
  });
}

for (const term of ['Senior', 'Sr.', 'Lead', 'Staff', 'Principal', 'Manager']) {
  test(`rejects the title term ${term}`, () => {
    assert.equal(filterJob({ ...base, title: `${term} Frontend Engineer` }).status, 'rejected');
  });
}

test('extracts skills without treating JavaScript as Java', () => {
  assert.deepEqual(extractSkills('JavaScript, C++, C#, React and Node.js.'), ['JavaScript', 'C++', 'C#', 'React', 'Node.js']);
});
