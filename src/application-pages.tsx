import { ArrowLeft, ArrowUpRight, Copy } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { emptyProfile, profileText, type ApplicationWorkspace, type Profile } from './application-workspace';
import { jobPath, type Job } from './jobs';

const fields: { key: keyof Profile; label: string; type?: string; autoComplete?: string; required?: boolean }[] = [
  { key: 'firstName', label: 'First name', autoComplete: 'given-name', required: true },
  { key: 'lastName', label: 'Last name', autoComplete: 'family-name', required: true },
  { key: 'email', label: 'Email address', type: 'email', autoComplete: 'email', required: true },
  { key: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel' },
  { key: 'city', label: 'City', autoComplete: 'address-level2' },
  { key: 'education', label: 'Degree and institution' },
  { key: 'graduationYear', label: 'Graduation year' },
  { key: 'experience', label: 'Experience' },
  { key: 'linkedIn', label: 'LinkedIn', type: 'url' },
  { key: 'gitHub', label: 'GitHub', type: 'url' },
  { key: 'portfolio', label: 'Portfolio', type: 'url' },
  { key: 'resumeLink', label: 'Resume link', type: 'url' },
];

export function ProfilePage({ workspace, accountLabel }: { workspace: ApplicationWorkspace; accountLabel: string }) {
  const [draft, setDraft] = useState(workspace.profile);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const saved = Object.values(workspace.profile).some(Boolean);

  function change(key: keyof Profile, value: string) {
    setDraft({ ...draft, [key]: value });
    setNotice('');
    setError('');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const profile = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim()])) as Profile;
    setNotice('');
    if (!profile.firstName || !profile.lastName || !profile.email) {
      setError('Enter your first name, last name and email address.');
      return;
    }
    if (!workspace.saveProfile(profile)) {
      setError('This browser blocked local storage. Your profile could not be saved.');
      return;
    }
    setDraft(profile);
    setError('');
    setNotice('Profile saved on this browser.');
  }

  function clear() {
    if (!window.confirm('Delete the profile saved in this browser?')) return;
    if (workspace.saveProfile({ ...emptyProfile })) {
      setDraft({ ...emptyProfile });
      setError('');
      setNotice('Profile deleted from this browser.');
    } else {
      setNotice('');
      setError('This browser blocked local storage. Your profile could not be deleted.');
    }
  }

  return (
    <main id="main" className="shell workspace-page">
      <a className="back-link" href="/"><ArrowLeft size={17} aria-hidden="true" />Back to jobs</a>
      <header className="workspace-intro">
        <h1>Your profile</h1>
        <p>Save the details you use on job applications. Your profile stays in this browser.</p>
        <a href="/login" className="login-link">{accountLabel}</a>
      </header>
      <form className="glass-panel workspace-panel profile-form" onSubmit={save}>
        <div className="profile-fields">
          {fields.map(({ key, label, type = 'text', autoComplete = 'off', required }) => (
            <label className="profile-field" key={key}>
              <span>{label}{required && <span className="required-mark" aria-hidden="true"> *</span>}</span>
              <input
                type={type}
                autoComplete={autoComplete}
                required={required}
                inputMode={key === 'graduationYear' ? 'numeric' : undefined}
                maxLength={type === 'url' ? 500 : key === 'graduationYear' ? 4 : 254}
                pattern={type === 'url' ? 'https://.+' : key === 'graduationYear' ? '[0-9]{4}' : undefined}
                title={type === 'url' ? 'Enter an HTTPS link' : undefined}
                value={draft[key]}
                onChange={(event) => change(key, event.target.value)}
              />
            </label>
          ))}
          <label className="profile-field profile-wide">
            <span>Short introduction</span>
            <textarea rows={4} maxLength={2000} value={draft.summary} onChange={(event) => change('summary', event.target.value)} />
          </label>
        </div>
        <div className="workspace-actions">
          <button type="submit" className="primary-button">Save profile</button>
          {saved && <button type="button" className="text-button" onClick={clear}>Delete profile</button>}
          {workspace.selected.length > 0 && <a href="/applications" className="queue-link">View application queue</a>}
        </div>
        {notice && <p className="workspace-feedback" role="status">{notice}</p>}
        {error && <p className="workspace-feedback form-error" role="alert">{error}</p>}
      </form>
    </main>
  );
}

function openEmployer(url: string) {
  let tab: Window | null = null;
  try {
    const destination = new URL(url);
    if (destination.protocol !== 'https:' || destination.username || destination.password) return false;
    tab = window.open('', '_blank');
    if (!tab) return false;
    tab.opener = null;
    tab.location.replace(destination.href);
    return true;
  } catch {
    tab?.close();
    return false;
  }
}

export function ApplicationQueue({ jobs, workspace }: { jobs: Job[]; workspace: ApplicationWorkspace }) {
  const [notice, setNotice] = useState('');
  const [manualCopy, setManualCopy] = useState(false);
  const text = profileText(workspace.profile);
  const byId = new Map(jobs.map((job) => [job.id, job]));
  const available = workspace.selected.flatMap((id) => byId.get(id) ?? []);
  const unavailable = workspace.selected.filter((id) => !byId.has(id));
  const pending = available.filter((job) => !workspace.opened.includes(job.id));

  async function copyProfile() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Profile copied. Paste the relevant details into each employer form.');
    } catch {
      setManualCopy(true);
      setNotice('Copy the details from the text box below.');
    }
  }

  function openJobs(batch: Job[]) {
    const opened: string[] = [];
    for (const job of batch) {
      if (!openEmployer(job.applyUrl)) break;
      opened.push(job.id);
    }
    if (opened.length) workspace.markOpened(opened);
    const skipped = batch.length - opened.length;
    const outcome = opened.length ? `Opened ${opened.length} employer ${opened.length === 1 ? 'form' : 'forms'}.` : '';
    setNotice([outcome, skipped ? 'Some forms could not open in new tabs. Open the remaining forms one at a time.' : 'Review the form and submit on the employer’s site.'].filter(Boolean).join(' '));
  }

  return (
    <main id="main" className="shell workspace-page">
      <a className="back-link" href="/"><ArrowLeft size={17} aria-hidden="true" />Back to jobs</a>
      <header className="workspace-intro">
        <h1>Application queue</h1>
        <p>Open the employer forms for your selected jobs. Use your saved details to complete and submit each form.</p>
      </header>
      <section className="glass-panel workspace-panel">
        <div className="queue-heading">
          <div>
            <h2>{available.length} selected {available.length === 1 ? 'job' : 'jobs'}</h2>
            <p>{text ? 'Your saved profile is ready to copy.' : 'Add your details to copy them into applications.'}</p>
          </div>
          <div className="workspace-actions">
            {text ? <button type="button" className="secondary-button" onClick={copyProfile}><Copy size={16} aria-hidden="true" />Copy profile</button>
              : <a href="/profile" className="queue-link">Create profile</a>}
            {pending.length > 0 && <button type="button" className="primary-button" onClick={() => openJobs(pending)}>Open {pending.length === 1 ? 'employer form' : `${pending.length} employer forms`}</button>}
          </div>
        </div>
        {notice && <p className="workspace-feedback" role="status">{notice}</p>}
        {manualCopy && <label className="profile-field workspace-feedback">
          <span>Application details</span>
          <textarea value={text} readOnly rows={5} onFocus={(event) => event.currentTarget.select()} />
        </label>}
        {workspace.storageWarning && <p className="workspace-feedback form-error" role="alert">Changes are available on this page. This browser blocked saving them.</p>}
        {unavailable.length > 0 && <p className="workspace-feedback">
          {unavailable.length} {unavailable.length === 1 ? 'job is' : 'jobs are'} no longer listed.
          {' '}<button type="button" className="text-button" onClick={() => workspace.removeUnavailable(unavailable)}>Remove unavailable jobs</button>
        </p>}
        {available.length > 0 ? (
          <ul className="queue-list">
            {available.map((job) => (
              <li className="queue-row" key={job.id}>
                <div>
                  <a href={jobPath(job)}>{job.title}</a>
                  <p>{job.company}{workspace.opened.includes(job.id) && ' · Form opened'}</p>
                </div>
                <div className="workspace-actions">
                  <button type="button" className="text-button" onClick={() => workspace.toggleJob(job.id)}>Remove<span className="sr-only"> {job.title}</span></button>
                  <button type="button" className="secondary-button" onClick={() => openJobs([job])}>
                    Open form <ArrowUpRight size={16} aria-hidden="true" /><span className="sr-only"> for {job.title}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="queue-empty">Select jobs from the board to start a batch.</p>}
      </section>
    </main>
  );
}
