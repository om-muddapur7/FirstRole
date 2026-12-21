// Runs in the employer tab. The URL, applicant and visible outcome must agree.
export function submissionState(expectedUrl, email) {
  const expected = new URL(expectedUrl);
  const current = new URL(location.href);
  const path = expected.pathname.replace(/\/$/, '').replace(/\/(?:apply|application)$/, '');
  if (current.origin !== expected.origin ||
      !(current.pathname.replace(/\/$/, '') === path || current.pathname.startsWith(path + '/'))) return 'unknown';

  if (path === '/embed/job_app' && (current.searchParams.get('for') !== expected.searchParams.get('for') || current.searchParams.get('token') !== expected.searchParams.get('token'))) return 'unknown';

  const visible = (element) => element.getClientRects().length > 0 && !element.closest('[hidden], [aria-hidden=true]');
  const form = [...document.querySelectorAll('form, #form[role=tabpanel]')].find((element) =>
    [...element.querySelectorAll('input[type=email]')].some(visible));
  if (form) {
    const applicant = [...form.querySelectorAll('input[type=email]')].find(visible);
    const rejection = [...form.querySelectorAll('li, [role=alert]')].find((notice) => visible(notice) &&
      /^missing entry for required field\s*:\s*\S/i.test(notice.textContent.trim()));
    if (expected.hostname === 'jobs.ashbyhq.com' && applicant.value.trim().toLowerCase() === email.trim().toLowerCase() && rejection) {
      return /r[eé]sum[eé]|\bcv\b/i.test(rejection.textContent) ? 'resume-rejected' : 'rejected';
    }
    return 'unknown';
  }

  const content = document.querySelector('#form[role=tabpanel], .application-form, main') ?? document.body;
  const receipt = /^(?:thank you for (?:applying|(?:submitting )?your application)\b|(?:your )?application (?:has been |was )?(?:successfully )?(?:submitted|received)\b|we (?:have )?received your application\b)/im;
  return receipt.test(content.innerText.trim()) ? 'submitted' : 'unknown';
}
