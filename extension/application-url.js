export function applicationUrl(value, jobId) {
  let url;
  try { url = new URL(value); } catch { return; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return;
  const path = url.pathname.replace(/\/$/, '');
  if (/^(job-)?boards\.(eu\.)?greenhouse\.io$/.test(url.hostname) && /^\/[\w-]+\/jobs\/\d+$/.test(path)) return url;

  // Employer-owned Greenhouse pages may embed the form and redirect the hosted job URL.
  const greenhouse = /^greenhouse:([\w-]+):(\d+)$/.exec(jobId ?? '');
  if (greenhouse && url.searchParams.getAll('gh_jid').length === 1 &&
      url.searchParams.get('gh_jid') === greenhouse[2]) {
    const embedded = new URL('https://job-boards.greenhouse.io/embed/job_app');
    embedded.searchParams.set('for', greenhouse[1]);
    embedded.searchParams.set('token', greenhouse[2]);
    return embedded;
  }

  if (!/^\/[\w.-]+\/[\da-f-]{36}(\/apply|\/application)?$/i.test(path)) return;
  const base = path.replace(/\/(apply|application)$/, '');
  if (['jobs.lever.co', 'jobs.eu.lever.co'].includes(url.hostname)) url.pathname = base + '/apply';
  else if (url.hostname === 'jobs.ashbyhq.com') url.pathname = base + '/application';
  else return;
  return url;
}

export function applicationIdentity(url) {
  return url.origin + url.pathname.replace(/\/$/, '') +
    (url.pathname === '/embed/job_app' ? url.search : '');
}
