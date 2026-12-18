import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/application-history-model.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { mergeApplication } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

const attempt = {
  id: 'ashby:example:job', title: 'Software Intern', company: 'Example', status: 'Waiting',
  firstAttemptAt: '2026-12-17T10:00:00.000Z', updatedAt: '2026-12-17T10:00:00.000Z',
};
const submittedAt = '2026-12-17T10:01:00.000Z';

test('keeps confirmed applications submitted across later retries and stale tab updates', () => {
  const confirmed = mergeApplication(attempt, { ...attempt, status: 'Submitted', updatedAt: submittedAt, submittedAt });
  const retry = mergeApplication(confirmed, { ...attempt, status: 'Waiting', updatedAt: '2026-12-18T10:00:00.000Z' });
  assert.equal(retry.status, 'Submitted');
  assert.equal(retry.submittedAt, submittedAt);
  assert.equal(retry.firstAttemptAt, attempt.firstAttemptAt);
});

test('keeps the latest recorded outcome while retaining the first attempt', () => {
  const paused = { ...attempt, status: 'Answers required', updatedAt: submittedAt };
  assert.equal(mergeApplication(paused, attempt).status, 'Answers required');
  assert.equal(mergeApplication(attempt, paused).firstAttemptAt, attempt.firstAttemptAt);
  assert.equal(mergeApplication(attempt, paused).submittedAt, undefined);
});
