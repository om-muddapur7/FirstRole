import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/profile-import.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { fillProfileBlanks, profileFromResume } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

test('extracts contact details and clearly labelled education from a résumé', () => {
  const { fields: result } = profileFromResume([
    'Curriculum Vitae', 'Nisha Shah', 'Email: nisha@example.test', 'Phone: +91 91234 56789',
    'Location: Pune', 'linkedin.com/in/nisha-shah', 'GitHub: https://github.com/nisha', 'Education',
    'BTech, Example College, 2022–2026', 'Graduation year: 2026', 'Experience', 'Intern',
  ].join('\n'));
  assert.equal(result.firstName, 'Nisha');
  assert.equal(result.lastName, 'Shah');
  assert.equal(result.email, 'nisha@example.test');
  assert.equal(result.phone, '+91 91234 56789');
  assert.equal(result.city, 'Pune');
  assert.equal(result.linkedIn, 'https://linkedin.com/in/nisha-shah');
  assert.equal(result.gitHub, 'https://github.com/nisha');
  assert.equal(result.graduationYear, '2026');
  assert.equal(result.experience, 'Intern');
  assert.doesNotMatch(result.education, /Intern/);
});

test('leaves ambiguous dates empty and ignores lookalike URLs', () => {
  const { fields: result } = profileFromResume('Software Engineer\nnotgithub.com/nisha\nEducation\n2022–2026\nProjects\nExample');
  assert.equal(result.firstName, '');
  assert.equal(result.graduationYear, undefined);
  assert.equal(result.gitHub, undefined);
});

test('reads embedded links, handles bare portfolio domains and keeps extra URLs', () => {
  const result = profileFromResume('Nisha Shah\nnisha@example.test\nWebsite | nisha.dev\nGitHub: github.com/nisha/work\nSkills: Node.js, React.js', [
    { label: 'Portfolio', url: 'https://nisha.design/work' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/nisha-shah/' },
    { label: 'Download CV', url: 'https://drive.google.com/file/example' },
    { label: 'Unsafe', url: 'javascript:alert(1)' },
  ]);
  assert.equal(result.fields.portfolio, 'https://nisha.design/work');
  assert.equal(result.fields.linkedIn, 'https://www.linkedin.com/in/nisha-shah/');
  assert.equal(result.fields.gitHub, 'https://github.com/nisha');
  assert.equal(result.fields.resumeLink, 'https://drive.google.com/file/example');
  assert(result.links.includes('https://nisha.dev/'));
  assert(result.links.includes('https://github.com/nisha/work'));
  assert.equal(result.links.length, 5);
});

test('autofill preserves existing values and fills blanks', () => {
  const draft = { firstName: 'Original', email: 'student@example.test', city: ' ', phone: '' };
  assert.deepEqual(fillProfileBlanks(draft, { firstName: 'New', email: 'other@example.test', city: ' Pune ' }),
    { firstName: 'Original', email: 'student@example.test', city: 'Pune', phone: '' });
});

test('imports structured education, work and credential details without guessing missing days', () => {
  const { fields } = profileFromResume([
    'Name: Nisha Shah', 'Education', 'BTech in Computer Science, Example College', 'Graduation year: 2026',
    'Experience', 'Frontend Intern at Example Studio', 'Start date: 2025-06-01', 'End date: August 2025',
    'Certifications', 'Certificate: Web Development', 'Issuer: Example Academy', 'Issue date: 2025-02-30',
    'Credential link: https://example.org/verify/123', 'Skills', 'React, TypeScript',
  ].join('\n'));
  assert.equal(fields.degree, 'BTech');
  assert.equal(fields.major, 'Computer Science');
  assert.equal(fields.institution, 'Example College');
  assert.equal(fields.experienceCompany, 'Example Studio');
  assert.equal(fields.experienceRole, 'Frontend Intern');
  assert.equal(fields.experienceStart, '2025-06-01');
  assert.equal(fields.experienceEnd, '2025-08');
  assert.equal(fields.certificateName, 'Web Development');
  assert.equal(fields.certificateIssuer, 'Example Academy');
  assert.equal(fields.certificateDate, undefined);
  assert.equal(fields.certificateUrl, 'https://example.org/verify/123');
  assert.equal(fields.portfolio, undefined);
  assert.equal(fields.skills, 'React, TypeScript');
});

test('reads aligned degree and internship rows plus a combined certifications heading', () => {
  const { fields, experiences, certificates } = profileFromResume([
    'Education', 'Bachelor of Engineering in Information Technology   Aug 2021 – 2025',
    'Example University – Pune, India   CGPA: 9 / 10', 'Higher Secondary   Example School (2021)',
    'Experience', 'Example Studio   |   QA Intern – Remote   Sep 2024 – Feb 2025',
    '• Wrote integration tests.', 'Publication & Certifications',
    '• Publication: An example paper (2024)', '• Cloud Fundamentals (2025)', '• Testing Basics',
  ].join('\n'));
  assert.equal(fields.major, 'Information Technology');
  assert.equal(fields.institution, 'Example University');
  assert.equal(fields.graduationYear, '2025');
  assert.equal(fields.experienceCompany, 'Example Studio');
  assert.equal(fields.experienceRole, 'QA Intern');
  assert.equal(fields.experienceStart, '2024-09');
  assert.equal(fields.experienceEnd, '2025-02');
  assert.equal(fields.certificateName, 'Cloud Fundamentals');
  assert.equal(fields.certificateDate, undefined);
  assert.equal(fields.additionalCertificates, 'Testing Basics');
  assert.deepEqual(experiences.map(({ company, start, end, details }) => ({ company, start, end, details })), [{
    company: 'Example Studio', start: '2024-09', end: '2025-02', details: '• Wrote integration tests.',
  }]);
  assert.deepEqual(certificates.map(({ name, date }) => ({ name, date })), [
    { name: 'Cloud Fundamentals', date: '' }, { name: 'Testing Basics', date: '' },
  ]);
});
