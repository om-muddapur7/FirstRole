import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../server/apply.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { applicationLinks } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

const settings = { projectUrl: 'https://auth.example.com', publishableKey: 'public-key' };
const links = { existing: 'https://employer.example.com/apply', other: 'https://other.example.com/apply' };
const request = (token, query = 'id=existing') => new Request(`https://firstrole.example.com/api/apply?${query}`, {
  headers: token ? { Authorization: `Bearer ${token}` } : {},
});

test('a guest cannot retrieve employer links or trigger a verification lookup', async () => {
  const response = await applicationLinks(request(), settings, links, () => assert.fail('unexpected verification'));
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert(!Object.hasOwn(await response.json(), 'links'));
});

test('rejects an invalid session and a session without a confirmed email', async () => {
  const invalid = await applicationLinks(request('forged'), settings, links, async () => new Response(null, { status: 401 }));
  const unconfirmed = await applicationLinks(request('pending'), settings, links, async () => Response.json({ id: 'student' }));
  assert.equal(invalid.status, 401);
  assert.equal(unconfirmed.status, 401);
});

test('a verified student receives only the requested active employer links', async () => {
  const response = await applicationLinks(request('student-token', 'id=existing&id=missing&id=__proto__'), settings, links,
    async (url, options) => {
      assert.equal(url.href, 'https://auth.example.com/auth/v1/user');
      assert.equal(options.headers.Authorization, 'Bearer student-token');
      return Response.json({ id: 'student', email_confirmed_at: '2026-12-13T00:00:00Z' });
    });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { links: { existing: links.existing } });
});
