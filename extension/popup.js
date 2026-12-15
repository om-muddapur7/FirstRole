import { fillGreenhouse } from './greenhouse.js';

const importPanel = document.querySelector('#import');
const application = document.querySelector('#application');
const paste = document.querySelector('#profile');
const save = document.querySelector('#save');
const clear = document.querySelector('#clear');
const fill = document.querySelector('#fill');
const submit = document.querySelector('#submit');
const reviewed = document.querySelector('#reviewed');
const status = document.querySelector('#status');
const fields = [
  'firstName', 'lastName', 'email', 'phone', 'linkedIn', 'gitHub', 'portfolio',
  'city', 'major', 'educationStartYear', 'graduationYear', 'tenthPercentage', 'twelfthPercentage', 'graduationCgpa',
];
const buttons = [save, clear, fill, submit, reviewed];
reviewed.addEventListener('change', () => { submit.disabled = !reviewed.checked; });

function showProfile(loaded) {
  importPanel.hidden = loaded;
  application.hidden = !loaded;
}

async function run(action) {
  buttons.forEach((button) => { button.disabled = true; });
  status.textContent = '';
  try {
    await action();
  } catch {
    status.textContent = 'FirstRole could not complete this step. Reopen the extension and try again.';
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
    submit.disabled = !reviewed.checked;
  }
}

void run(async () => {
  const { profile } = await chrome.storage.session.get('profile');
  showProfile(Boolean(profile));
});

save.addEventListener('click', () => void run(async () => {
  let data;
  try {
    data = JSON.parse(paste.value);
  } catch {
    status.textContent = 'Use Copy autofill profile in the FirstRole queue, then paste it here.';
    return;
  }
  if (data?.format !== 'firstrole-autofill-v1' || !data.profile) {
    status.textContent = 'Use Copy autofill profile in the FirstRole queue, then paste it here.';
    return;
  }
  const profile = {};
  for (const key of fields) {
    const value = data.profile[key];
    if (typeof value === 'string' && value.length <= 500) profile[key] = value.trim();
  }
  if (!profile.firstName || !profile.lastName || !profile.email) {
    status.textContent = 'Save your first name, last name, and email in FirstRole before copying your profile.';
    return;
  }
  await chrome.storage.session.set({ profile });
  paste.value = '';
  showProfile(true);
  status.textContent = 'Profile loaded for this browser session.';
}));

clear.addEventListener('click', () => void run(async () => {
  await chrome.storage.session.remove('profile');
  showProfile(false);
  status.textContent = 'Profile cleared.';
}));

async function useApplication(send = false) {
  const { profile } = await chrome.storage.session.get('profile');
  if (!profile) return showProfile(false);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || !tab.url) {
    status.textContent = 'Open a Greenhouse job application in this tab first.';
    return;
  }
  const url = new URL(tab.url);
  if (url.protocol !== 'https:' || !/^(?:job-)?boards\.(?:eu\.)?greenhouse\.io$/.test(url.hostname)) {
    status.textContent = 'This pilot supports job forms hosted on Greenhouse.';
    return;
  }
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id }, func: fillGreenhouse, args: [profile, send, tab.url],
  });
  if (!result?.found) {
    status.textContent = 'The application form could not be identified. Open the employer’s full application page.';
    return;
  }
  if (send) {
    status.textContent = result.requested
      ? 'Submit pressed. Check the Greenhouse page for confirmation before trying again.'
      : 'Check the employer form for incomplete fields and try again.';
    return;
  }
  const outcome = result.filled ? `Filled ${result.filled} ${result.filled === 1 ? 'field' : 'fields'}.` : 'No empty supported fields were filled.';
  status.textContent = result.needsReview ? outcome + ' The form still has fields that need attention.' : outcome + ' Review the form before submitting.';
}

fill.addEventListener('click', () => void run(() => useApplication()));
submit.addEventListener('click', () => {
  if (!reviewed.checked) return;
  reviewed.checked = false;
  void run(() => useApplication(true));
});
