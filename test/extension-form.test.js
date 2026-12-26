import assert from 'node:assert/strict';
import test from 'node:test';
import { completeForm } from '../extension/form.js';
import { uploadAshbyResume } from '../extension/ashby-resume.js';

test('Greenhouse dropdown answers keep a stable key and select the employer option on retry', async (t) => {
  const greenhouseUrl = 'https://job-boards.greenhouse.io/embed/job_app?for=example&token=123';
  let selected = '';
  let expanded = false;
  let focused = false;
  const choices = ['Yes', 'No'];
  class Control {
    get value() { return this.currentValue ?? ''; }
    set value(value) { this.currentValue = value; }
    get validity() { return { valid: true }; }
    focus() { queueMicrotask(() => { focused = true; }); }
    blur() { expanded = false; focused = false; }
    dispatchEvent(event) { if (event.type === 'mouseup' && focused) this.pointerReleased = true; }
    click() { if (this.pointerReleased) expanded = true; }
  }
  const control = (id, text, value, combo = false) => Object.assign(new Control(), {
    id, type: 'text', value, labels: [{ textContent: text }], required: true, maxLength: -1,
    getAttribute: (name) => combo ? ({ role: 'combobox', 'aria-expanded': String(expanded), 'aria-controls': 'choices' })[name] : null,
    getClientRects: () => [{}], matches: (selector) => selector === 'input, textarea, select',
    closest: (selector) => combo && selector === '.select__control' ? { querySelector: () => selected ? { textContent: selected } : null } : null,
  });
  const applicant = { firstName: 'Sample', lastName: 'Applicant', email: profile.email };
  const fields = [control('first_name', 'First Name', applicant.firstName), control('last_name', 'Last Name', applicant.lastName),
    control('email', 'Email', applicant.email), control('question_123', 'Available to start?', '', true)];
  const officeOptions = ['Office A', 'N/A'].map((label, index) => Object.assign(control(`office_${index}`, label, ''), {
    name: 'office[]', type: 'checkbox', checked: false, click() { this.checked = true; },
  }));
  fields.push(...officeOptions);
  class Form {
    elements = fields;
    querySelectorAll(selector) {
      if (selector === 'input') return fields;
      if (selector.startsWith('fieldset.checkbox')) return [{ querySelectorAll: () => officeOptions,
        querySelector: () => ({ textContent: 'Preferred office? *' }) }];
      return [];
    }
  }
  const replacements = { location: new URL(greenhouseUrl), HTMLFormElement: Form, HTMLInputElement: Control,
    MouseEvent: Event, KeyboardEvent: Event, document: { forms: [new Form()],
      getElementById: () => expanded ? { querySelectorAll: () => choices.map((textContent) => ({
        textContent, click: () => { selected = textContent; fields[3].value = ''; },
      })) } : null } };
  const originals = new Map(Object.keys(replacements).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(replacements)) Object.defineProperty(globalThis, key, { value, configurable: true });
  t.after(() => { for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  } });
  t.mock.method(globalThis, 'setTimeout', (callback) => queueMicrotask(callback));
  fields[3].value = 'Yes'; // Typed search text is not a committed React Select option.
  const missing = await completeForm(greenhouseUrl, applicant, null, true);
  assert.equal(missing.status, 'Answers required');
  const [office, availability] = missing.questions;
  assert.equal(office.label, 'Preferred office?');
  assert.deepEqual(office.choices, ['Office A', 'N/A']);
  assert.deepEqual(availability.choices, choices);
  assert.deepEqual(JSON.parse(availability.key), ['text', 'available to start?', []]);
  assert.equal(await completeForm(greenhouseUrl, applicant, null, false, { [availability.key]: 'yes', [office.key]: 'N/A' }), 'ready');
  assert.deepEqual(officeOptions.map((option) => option.checked), [false, true]);
  assert.equal(selected, 'Yes');
  assert.equal(await completeForm(greenhouseUrl, applicant, null, true), 'Employer submission needs review');
});

const url = 'https://jobs.ashbyhq.com/example/129ad76d-c5fd-4190-a5d9-688cafbe1916/application';
const profile = { fullName: 'Sample Applicant', email: 'example@example.com' };
const resume = { name: 'resume.pdf', type: 'application/pdf', data: 'JVBERi0xLjQ=' };

function ashbyForm(t, { acceptsUpload = false, acceptsDrop = false, fileSelected = false, validationMessage, uploadError = false } = {}) {
  let attachment = '';
  let submissions = 0;
  let droppedFile;
  let uploadCount = 0;
  const field = (id, type, value) => ({
    id, type, value, validity: { valid: true },
    getAttribute: () => null, getClientRects: () => [{}],
    matches: (selector) => selector === 'input, textarea, select', closest: () => null,
  });
  class Picker {
    get files() { return this.selectedFiles; }
    set files(files) { this.selectedFiles = files; }
    dispatchEvent(event) {
      if (event.type === 'change') {
        uploadCount++;
        [droppedFile] = this.files;
        if (acceptsUpload) attachment = droppedFile.name;
      }
    }
  }
  const input = Object.assign(new Picker(), {
    ...field('_systemfield_resume', 'file', ''), required: true,
    labels: [{ textContent: 'Resume' }], files: fileSelected ? [resume] : [],
  });
  const autofillInput = { ...field('', 'file', ''), labels: [], files: [] };
  const dropzone = {
    contains: (element) => element === input,
    dispatchEvent(event) {
      assert.equal(event.type, 'drop');
      uploadCount++;
      [droppedFile] = event.dataTransfer.files;
      if (acceptsDrop) attachment = droppedFile.name;
    },
    querySelector(selector) {
      if (selector.startsWith('button.')) return { textContent: attachment ? 'Replace' : 'Upload File', disabled: false };
      return null;
    },
  };
  const resumeField = {
    contains: (element) => element === input,
    get innerText() { return attachment || 'Resume Upload File'; },
    querySelector(selector) {
      if (selector === '.ashby-application-form-input-file') return dropzone;
      if (selector.startsWith('input[type=file]')) return attachment ? null : input;
      if (selector === '.ashby-application-form-input-file-item-name') return attachment ? { textContent: attachment, getClientRects: () => [{}] } : null;
      if (selector.startsWith('button.')) return { textContent: attachment ? 'Replace' : 'Upload File', disabled: false };
      // Ashby keeps the drop zone present after a successful upload.
      if (selector.includes('dropzone')) return {};
      return null;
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
    location: new URL(url), document: { querySelector: (selector) => selector.includes(' label[') ? { closest: () => resumeField } : panel,
      body: { get innerText() { return uploadError && attachment ? attachment + ' failed to upload' : ''; } } }, HTMLFormElement: class {},
    HTMLInputElement: Picker,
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
  return { uploaded: () => droppedFile, submissions: () => submissions, uploads: () => uploadCount };
}

test('accepts the native Ashby file item even when the Replace drop zone remains visible', async (t) => {
  const form = ashbyForm(t, { acceptsUpload: true, fileSelected: true });
  assert.equal(await completeForm(url, profile, resume), 'ready');
  assert.equal(await uploadAshbyResume(url, { ...resume, size: 8 }), 'Attached');
  assert.equal(form.uploaded().name, resume.name);
  assert.equal(await form.uploaded().text(), '%PDF-1.4');
  assert.equal(await uploadAshbyResume(url, resume), 'Attached');
  assert.equal(form.uploads(), 1);
  assert.equal(await completeForm(url, profile, { name: resume.name }, true), 'clicked');
  assert.equal(form.submissions(), 1);
});

test('uses Ashby drop as a fallback when its native file picker does not attach the document', async (t) => {
  const form = ashbyForm(t, { acceptsDrop: true });
  assert.equal(await uploadAshbyResume(url, { ...resume, type: '', size: 8 }), 'Attached');
  assert.equal(form.uploads(), 2);
  assert.equal(form.uploaded().type, 'application/pdf');
  assert.equal(await completeForm(url, profile, { name: resume.name }, true), 'clicked');
});

test('a visible Ashby upload failure never counts as an accepted résumé', async (t) => {
  const form = ashbyForm(t, { acceptsUpload: true, uploadError: true });
  assert.equal(await uploadAshbyResume(url, resume), 'Upload not confirmed');
  assert.deepEqual(await completeForm(url, profile, { name: resume.name }, true), {
    status: 'Résumé upload not confirmed', resumeRetry: true,
  });
  assert.equal(form.submissions(), 0);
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

test('reads Lever card prompts and excludes location dropdown messages from question labels', async (t) => {
  const leverUrl = 'https://jobs.lever.co/example/129ad76d-c5fd-4190-a5d9-688cafbe1916/apply';
  const questionLabels = [
    'Share a link to a project you have built.',
    'Describe a challenging technical problem and how you solved it.',
    'Describe a project where you used AI.',
    'Can you work on-site for six months and when can you join?',
  ];
  const locationChoices = ['Bengaluru, Bengaluru Urban, Karnataka, IND', 'Bengaluru, Bangalore, Karnataka, IND'];
  let chosenLocation = '';
  class Control {
    get value() { return this.currentValue; }
    set value(value) { this.currentValue = value; }
    get validity() { return { valid: Boolean(this.value) }; }
    focus() {}
    dispatchEvent() {}
  }
  const field = (name, type, value, label, extra = {}) => {
    const container = {
      parentElement: { querySelector: () => ({ textContent: label + ' ✱' }) },
      querySelector: () => ({ value: chosenLocation }),
      querySelectorAll: () => name === 'location' ? locationChoices.map((textContent) => ({
        textContent, getClientRects: () => [{}], click: () => { chosenLocation = textContent; },
      })) : [],
    };
    return Object.assign(new Control(), {
      name, type, value, required: true, labels: [], maxLength: -1,
      getAttribute: () => null, getClientRects: () => [{}], matches: (selector) => selector === 'input, textarea, select',
      closest: (selector) => selector === '.application-field' ? container : null,
      ...extra,
    });
  };
  const fields = [
    field('name', 'text', profile.fullName, 'Full name'), field('email', 'email', profile.email, 'Email'),
    field('location', 'text', 'Bengaluru', 'Current location', { id: 'location-input', labels: [{ textContent: 'Current location ✱ No location found. Loading' }] }),
    field('org', 'text', '', 'Current company'),
    ...questionLabels.map((label, index) => field(`cards[example-id][field${index}]`, 'textarea', '', label)),
  ];
  class Form {
    elements = fields;
    querySelectorAll(selector) { return selector === 'input' ? fields.filter((entry) => entry.type !== 'textarea') : []; }
  }
  const replacements = { location: new URL(leverUrl), document: { forms: [new Form()] }, HTMLFormElement: Form,
    HTMLInputElement: Control, KeyboardEvent: Event };
  const originals = new Map(Object.keys(replacements).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(replacements)) Object.defineProperty(globalThis, key, { value, configurable: true });
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const result = await completeForm(leverUrl, profile, null, true);
  assert.equal(result.status, 'Answers required');
  assert.deepEqual(result.questions.map((question) => question.label), ['Current location', 'Current company', ...questionLabels]);
  assert.deepEqual(result.questions[0].choices, locationChoices);
  assert.deepEqual(JSON.parse(result.questions[0].key), ['text', 'current location', []]);
  assert.equal(result.needsEmployerForm, false);
  assert.deepEqual(result.manualQuestions, []);
  t.mock.method(globalThis, 'setTimeout', (callback) => queueMicrotask(callback));
  const answers = Object.fromEntries(result.questions.map((question, index) => [question.key, index === 0 ? locationChoices[1] : `Answer ${index}`]));
  assert.equal(await completeForm(leverUrl, profile, null, false, answers), 'ready');
  assert.equal(chosenLocation, locationChoices[1]);
  assert.deepEqual(fields.slice(3).map(({ value }) => value), ['Answer 1', 'Answer 2', 'Answer 3', 'Answer 4', 'Answer 5']);
});
