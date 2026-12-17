import assert from 'node:assert/strict';
import test from 'node:test';
import { completeForm } from '../extension/form.js';

const url = 'https://jobs.ashbyhq.com/example/129ad76d-c5fd-4190-a5d9-688cafbe1916/application';
const profile = { fullName: 'Sample Applicant', email: 'example@example.com' };
const resume = { name: 'resume.pdf', type: 'application/pdf', data: 'JVBERi0xLjQ=' };

function ashbyForm(t, { acceptsUpload = false, fileSelected = false, validationMessage } = {}) {
  let attachment = '';
  let submissions = 0;
  let droppedFile;
  const field = (id, type, value) => ({
    id, type, value, validity: { valid: true },
    getAttribute: () => null, getClientRects: () => [{}],
    matches: (selector) => selector === 'input, textarea, select', closest: () => null,
  });
  const input = {
    ...field('_systemfield_resume', 'file', ''), required: true,
    labels: [{ textContent: 'Resume' }], files: fileSelected ? [resume] : [],
  };
  const autofillInput = { ...field('', 'file', ''), labels: [], files: [] };
  const dropzone = {
    contains: (element) => element === input,
    dispatchEvent(event) {
      assert.equal(event.type, 'drop');
      [droppedFile] = event.dataTransfer.files;
      if (acceptsUpload) attachment = droppedFile.name;
    },
  };
  const resumeField = {
    contains: (element) => element === input,
    get innerText() { return attachment || 'Resume Upload File'; },
    querySelector(selector) {
      if (selector === '.ashby-application-form-input-file') return dropzone;
      return attachment ? null : {};
    },
  };
  const inputs = [field('_systemfield_name', 'text', profile.fullName), field('_systemfield_email', 'email', profile.email), input, autofillInput];
  const button = {
    type: 'submit', textContent: 'Submit Application', matches: () => false,
    getClientRects: () => [{}], hasAttribute: () => false, click: () => submissions++,
  };
  const panel = {
    querySelector: (selector) => selector.startsWith('label') ? { closest: () => resumeField } : null,
    querySelectorAll(selector) {
      if (selector === 'input') return inputs;
      if (selector === 'input[type=file]') return [autofillInput, input];
      if (selector === 'li, [role=alert]') return validationMessage
        ? [{ textContent: validationMessage, getClientRects: () => [{}] }] : [];
      return [...inputs, button];
    },
  };
  t.mock.method(globalThis, 'setTimeout', (callback) => queueMicrotask(callback));
  const globals = {
    location: new URL(url), document: { querySelector: () => panel }, HTMLFormElement: class {},
    DragEvent: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
    DataTransfer: class {
      files = [];
      items = { add: (file) => this.files.push(file) };
    },
  };
  const originals = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true });
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { uploaded: () => droppedFile, submissions: () => submissions };
}

test('drops the résumé into the required Ashby field and waits for its attachment UI', async (t) => {
  const form = ashbyForm(t, { acceptsUpload: true, fileSelected: true });
  assert.equal(await completeForm(url, profile, resume), 'ready');
  assert.equal(form.uploaded().name, resume.name);
  assert.equal(await form.uploaded().text(), '%PDF-1.4');
  assert.equal(await completeForm(url, profile, { name: resume.name }, true), 'clicked');
  assert.equal(form.submissions(), 1);
});

test('a native Ashby file selection without an employer attachment cannot submit', async (t) => {
  const form = ashbyForm(t, { fileSelected: true });
  assert.deepEqual(await completeForm(url, profile, { name: resume.name }, true), {
    status: 'Résumé upload not confirmed', resumeRetry: true,
  });
  assert.equal(form.submissions(), 0);
});

test('only an explicit visible résumé rejection for the same applicant reopens an Ashby retry', async (t) => {
  const form = ashbyForm(t, { validationMessage: 'Missing entry for required field:Resume' });
  assert.equal(await completeForm(url, profile, null, false, {}, true), true);
  assert.equal(await completeForm(url, { ...profile, email: 'another@example.com' }, null, false, {}, true), false);
  assert.equal(form.submissions(), 0);
});
