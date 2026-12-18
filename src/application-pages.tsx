import { SubmitQueue } from './submit-queue';
import { useApplicationHistory } from './application-history';
import { ArrowLeft, ArrowUpRight, Copy } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AccountAvatar } from './account-avatar';
import {
  emptyCertificate, emptyExperience, emptyProfile, profileCertificates, profileExperiences, profileText,
  type ApplicationWorkspace, type Profile, type ProfileFieldKey,
} from './application-workspace';
import { mergeSkills, ProfileRecords, SkillPicker } from './profile-editors';
import { applicationLogin, ApplyLoginRequired, fetchApplicationLinks, type Session } from './auth';
import { formatDate, jobPath, type Job } from './jobs';
import { fillProfileBlanks, readResume, ResumeImportError, resumeFileTypes } from './profile-import';

type ProfileField = {
  key: ProfileFieldKey;
  label: string;
  type?: string;
  autoComplete?: string;
  required?: boolean;
  options?: readonly string[];
  placeholder?: string;
};

const profileSections: { title: string; fields: ProfileField[] }[] = [
  { title: 'Contact details', fields: [
    { key: 'firstName', label: 'First name', autoComplete: 'given-name', required: true },
    { key: 'lastName', label: 'Last name', autoComplete: 'family-name', required: true },
    { key: 'email', label: 'Email address', type: 'email', autoComplete: 'email', required: true },
    { key: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel' },
    { key: 'city', label: 'City', autoComplete: 'address-level2' },
    { key: 'state', label: 'State or union territory', autoComplete: 'address-level1' },
  ] },
  { title: 'Education', fields: [
    { key: 'degree', label: 'Degree', options: ['B.Tech', 'Bachelor of Engineering', 'B.E.', 'B.Sc.', 'BCA', 'B.Com.', 'B.A.', 'BBA', 'M.Tech', 'M.E.', 'M.Sc.', 'MCA', 'MBA', 'M.A.', 'Diploma', 'Higher Secondary', 'PhD'], placeholder: 'Choose your degree' },
    { key: 'institution', label: 'College or university' },
    { key: 'major', label: 'Major subject', options: ['Computer Science', 'Computer Science and Engineering', 'Information Technology', 'Software Engineering', 'Artificial Intelligence and Machine Learning', 'Data Science', 'Cybersecurity', 'Electronics and Communication', 'Electrical Engineering', 'Mechanical Engineering', 'Civil Engineering', 'Mathematics', 'Statistics', 'Design', 'Commerce', 'Business Administration'], placeholder: 'Choose your major' },
    { key: 'educationStartYear', label: 'Degree start year', placeholder: 'YYYY' },
    { key: 'tenthPercentage', label: '10th percentage', placeholder: '0 to 100' },
    { key: 'twelfthPercentage', label: '12th percentage', placeholder: '0 to 100' },
    { key: 'graduationCgpa', label: 'Graduation CGPA (out of 10)', placeholder: '0 to 10' },
    { key: 'graduationYear', label: 'Graduation year (actual or expected)', placeholder: 'YYYY' },
    { key: 'education', label: 'Additional education details' },
  ] },
  { title: 'Work preferences', fields: [
    { key: 'preferredLocation', label: 'Preferred work location' },
    { key: 'availability', label: 'Availability or notice period' },
    { key: 'workAuthorization', label: 'Work authorization' },
  ] },
  { title: 'Professional links', fields: [
    { key: 'linkedIn', label: 'LinkedIn', type: 'url' },
    { key: 'gitHub', label: 'GitHub', type: 'url' },
    { key: 'portfolio', label: 'Portfolio', type: 'url' },
    { key: 'resumeLink', label: 'Resume link', type: 'url' },
  ] },
];

export function ProfilePage({ workspace, session }: { workspace: ApplicationWorkspace; session: Session }) {
  const [draft, setDraft] = useState<Profile>(workspace.profile);
  const [customFields, setCustomFields] = useState<Partial<Record<ProfileFieldKey, boolean>>>({});
  const draftRef = useRef<Profile>(workspace.profile);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [refreshDetails, setRefreshDetails] = useState(false);
  const [importVersion, setImportVersion] = useState(0);
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importMessage, setImportMessage] = useState<{ text: string; error?: true } | null>(null);
  const importedLinkedInEmail = useRef<string | undefined>(undefined);
  const linkedIn = session.status === 'signed-in' ? session.linkedInProfile : undefined;
  const saved = Boolean(workspace.resume) || Object.values(workspace.profile).some((value) => Array.isArray(value) ? value.length > 0 : Boolean(value));
  const busy = importing || saving;
  const basics = [draft.firstName, draft.lastName, draft.email, draft.phone, draft.city, draft.institution,
    draft.degree, draft.major, draft.graduationYear, draft.skills, workspace.resume];
  const progress = Math.round(100 * basics.filter(Boolean).length / basics.length);
  const opened = workspace.selected.filter((id) => workspace.opened.includes(id)).length;

  function updateDraft(next: Profile) {
    draftRef.current = next;
    setDraft(next);
  }

  useEffect(() => {
    if (!linkedIn?.email || importedLinkedInEmail.current === linkedIn.email) return;
    importedLinkedInEmail.current = linkedIn.email;
    const current = draftRef.current;
    const filled = fillProfileBlanks(current, linkedIn);
    if (Object.entries(filled).every(([key, value]) => current[key as ProfileFieldKey] === value)) return;
    updateDraft(filled);
    setSaving(true);
    void workspace.saveProfile(filled).then((ok) => {
      if (!ok) setImportMessage({ error: true, text: 'LinkedIn filled this form, but the browser could not save it.' });
    }).finally(() => setSaving(false));
  }, [linkedIn, workspace.saveProfile]);

  function change(key: ProfileFieldKey, value: string) {
    updateDraft({ ...draftRef.current, [key]: value });
    setNotice('');
    setError('');
  }

  async function chooseResume(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) await importResume(file);
  }

  async function importResume(file: File) {
    setImporting(true);
    setImportMessage(null);
    try {
      const { fields, experiences, certificates, links } = await readResume(file);
      const current = draftRef.current;
      const next = fillProfileBlanks(current, fields);
      const educationKeys = ['degree', 'major', 'institution', 'graduationYear', 'educationStartYear', 'tenthPercentage', 'twelfthPercentage', 'graduationCgpa', 'education'] as const;
      if (refreshDetails) {
        for (const key of educationKeys) {
          if (fields[key]) next[key] = fields[key];
        }
      }
      const existingExperience = profileExperiences(current);
      const existingCertificates = profileCertificates(current);
      next.experiences = experiences.length && (refreshDetails || !existingExperience.length) ? experiences : existingExperience;
      next.certificates = certificates.length && (refreshDetails || !existingCertificates.length) ? certificates : existingCertificates;
      next.skills = mergeSkills(current.skills, fields.skills ?? '').join(', ');
      setCustomFields({});
      setImportVersion((value) => value + 1);
      updateDraft(next);
      const saved = await workspace.saveProfile(next, { file, name: file.name, links });
      setImportMessage(saved ? {
        text: Object.values(fields).some(Boolean)
          ? 'Résumé and detected details saved. Review the fields below.'
          : 'Résumé saved. No readable profile details were detected in this file.',
      } : { error: true, text: 'Résumé read, but browser storage could not save the file or profile.' });
    } catch (failure) {
      setImportMessage({ error: true, text: failure instanceof ResumeImportError ? failure.message : 'This résumé could not be read. Try another file.' });
    } finally {
      setImporting(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const profile: Profile = { ...draft };
    for (const key of Object.keys(emptyProfile) as ProfileFieldKey[]) profile[key] = draft[key].trim();
    profile.experiences = profileExperiences(draft).filter((entry) => Object.values(entry).some((value) => value.trim()));
    profile.certificates = profileCertificates(draft).filter((entry) => Object.values(entry).some((value) => value.trim()));
    if (profile.certificates.some(({ url }) => url && !/^https:\/\/[^\s]+$/.test(url))) {
      setError('Enter an HTTPS link for each certificate credential.');
      return;
    }
    setNotice('');
    if (!profile.firstName || !profile.lastName || !profile.email) {
      setError('Enter your first name, last name and email address.');
      return;
    }
    setSaving(true);
    const ok = await workspace.saveProfile(profile);
    setSaving(false);
    if (!ok) {
      setError('This browser blocked local storage. Your profile could not be saved.');
      return;
    }
    updateDraft(profile);
    setError('');
    setNotice('Profile saved on this browser.');
  }

  async function clear() {
    if (!window.confirm('Delete the profile and any résumé saved in this browser?')) return;
    setSaving(true);
    const ok = await workspace.saveProfile({ ...emptyProfile }, null);
    setSaving(false);
    if (ok) {
      setCustomFields({});
      setImportVersion((value) => value + 1);
      updateDraft({ ...emptyProfile });
      setImportMessage(null);
      setError('');
      setNotice('Profile deleted from this browser.');
    } else {
      setNotice('');
      setError('This browser blocked local storage. Your profile could not be deleted.');
    }
  }

  function downloadResume() {
    if (!workspace.resume) return;
    const url = URL.createObjectURL(workspace.resume.file);
    const link = document.createElement('a');
    link.href = url;
    link.download = workspace.resume.name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  async function removeResume() {
    setSaving(true);
    const ok = await workspace.saveProfile(undefined, null);
    setSaving(false);
    setImportMessage(ok ? { text: 'Résumé removed.' } : { error: true, text: 'The résumé could not be removed.' });
  }

  async function fillFromLinkedIn() {
    if (!linkedIn) return;
    const next = fillProfileBlanks(draftRef.current, linkedIn);
    updateDraft(next);
    setSaving(true);
    const ok = await workspace.saveProfile(next);
    setSaving(false);
    setImportMessage(ok ? { text: 'LinkedIn account details saved to blank fields.' }
      : { error: true, text: 'LinkedIn filled this form, but the browser could not save it.' });
  }

  return (
    <main id="main" className="shell workspace-page">
      <a className="back-link" href="/jobs"><ArrowLeft size={17} aria-hidden="true" />Back to jobs</a>
      <header className="workspace-intro profile-summary">
        <div className="profile-heading">
          {session.status === 'signed-in' && <AccountAvatar session={session} />}
          <h1>{[draft.firstName, draft.lastName].filter(Boolean).join(' ') || 'Your profile'}</h1>
        </div>
        <p>{[draft.institution, draft.graduationYear && `Class of ${draft.graduationYear}`, draft.city].filter(Boolean).join(' · ') || 'Add your education and location below.'}</p>
        <label className="profile-progress">Profile basics · {progress}%
          <progress value={progress} max={100} />
        </label>
        <p className="summary-meta">Your profile and résumé stay in this browser.</p>
        <a href="/applications" className="login-link">Application queue · {workspace.selected.length} selected · {opened} opened</a>
        <a href="/login" className="login-link">{session.status === 'signed-in' ? 'View account' : 'Log in'}</a>
      </header>
      <form className="glass-panel workspace-panel profile-form" onSubmit={save}>
        <section className="profile-import" aria-labelledby="profile-import-title">
          <h2 id="profile-import-title">Autofill your profile</h2>
          <p>Import a PDF, DOCX, or TXT résumé up to 8 MB. FirstRole saves the file and fills blank fields in this browser. Detected skills are added to your list.</p>
          <div className="workspace-actions">
            <label className="profile-field resume-file">
              <span>Résumé file</span>
              <input type="file" accept={resumeFileTypes} disabled={busy} onChange={chooseResume} />
            </label>
            {linkedIn && <button type="button" className="secondary-button" disabled={busy} onClick={fillFromLinkedIn}>Fill from LinkedIn</button>}
          </div>
          <label className="resume-replace">
            <input type="checkbox" checked={refreshDetails} disabled={busy} onChange={(event) => setRefreshDetails(event.target.checked)} />
            Replace saved education, experience and certifications where the résumé has details
          </label>
          {workspace.resume && <div className="saved-resume">
            <strong>{workspace.resume.name}</strong>
            <div className="workspace-actions">
              <button type="button" className="text-button" disabled={busy} onClick={() => {
                if (workspace.resume) void importResume(new File([workspace.resume.file], workspace.resume.name, { type: workspace.resume.file.type }));
              }}>Re-read saved résumé</button>
              <button type="button" className="text-button" disabled={busy} onClick={downloadResume}>Download résumé</button>
              <button type="button" className="text-button" disabled={busy} onClick={removeResume}>Remove résumé</button>
            </div>
            {workspace.resume.links.length > 0 && <details>
              <summary>Links found in your résumé ({workspace.resume.links.length})</summary>
              <ul>{workspace.resume.links.map((url) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{url}</a></li>)}</ul>
            </details>}
          </div>}
          {importing && <p role="status">Reading résumé…</p>}
          {importMessage && <p className={`workspace-feedback${importMessage.error ? ' form-error' : ''}`} role={importMessage.error ? 'alert' : 'status'}>{importMessage.text}</p>}
        </section>
        {profileSections.map((section) => <fieldset className="profile-fields profile-section" disabled={busy} key={section.title}>
          <legend>{section.title}</legend>
          {section.fields.map(({ key, label, type = 'text', autoComplete = 'off', required, options, placeholder }) => {
            const value = draft[key];
            const yearField = key === 'graduationYear' || key === 'educationStartYear';
            const custom = Boolean(options && (customFields[key] || (value && !options.includes(value))));
            const legacyMonth = type === 'date' && /^\d{4}-\d{2}$/.test(value);
            return (
              <div className={type === 'textarea' ? 'profile-field profile-wide' : 'profile-field'} key={key}>
                <label htmlFor={`profile-${key}`}>{label}{required && <span className="required-mark" aria-hidden="true"> *</span>}</label>
                {options && <select id={`profile-${key}`} value={custom ? 'other' : value} onChange={(event) => {
                  const next = event.target.value;
                  setCustomFields((current) => ({ ...current, [key]: next === 'other' }));
                  change(key, next === 'other' ? '' : next);
                }}>
                  <option value="">{placeholder}</option>
                  {options.map((option) => <option key={option}>{option}</option>)}
                  <option value="other">Other (enter your own)</option>
                </select>}
                {type === 'textarea' && (
                  <textarea id={`profile-${key}`} rows={3} maxLength={2000} placeholder={placeholder} value={value} onChange={(event) => change(key, event.target.value)} />
                )}
                {type !== 'textarea' && (!options || custom) && <input
                  id={options ? undefined : `profile-${key}`}
                  aria-label={options ? `Custom ${label.toLowerCase()}` : undefined}
                  type={type}
                  autoComplete={autoComplete}
                  required={required}
                  inputMode={yearField ? 'numeric' : undefined}
                  maxLength={type === 'url' ? 500 : yearField ? 4 : 254}
                  pattern={type === 'url' ? 'https://.+' : yearField ? '[0-9]{4}' : undefined}
                  title={type === 'url' ? 'Enter an HTTPS link' : undefined}
                  placeholder={options ? `Enter your ${label.toLowerCase()}` : placeholder}
                  value={legacyMonth ? '' : value}
                  onChange={(event) => change(key, event.target.value)}
                />}
                {legacyMonth && <small>Saved month: {value}. Choose a day if you know it.</small>}
              </div>
            );
          })}
        </fieldset>)}
        <fieldset className="profile-section profile-records" disabled={busy}>
          <legend>Skills</legend>
          <SkillPicker value={draft.skills} onChange={(value) => change('skills', value)} />
        </fieldset>
        <ProfileRecords key={`experience-${importVersion}`} title="Experience" itemLabel="experience"
          records={profileExperiences(draft)} empty={emptyExperience} disabled={busy}
          fields={[
            { key: 'company', label: 'Company or organization' }, { key: 'role', label: 'Role or internship title' },
            { key: 'start', label: 'Start date', type: 'date' }, { key: 'end', label: 'End date', type: 'date' },
            { key: 'duration', label: 'Duration' }, { key: 'details', label: 'Responsibilities', type: 'textarea' },
          ]}
          heading={({ role, company }) => role || company}
          subtitle={({ company, role, start, end, duration }) => [role && company, [start, end].filter(Boolean).join(' – ') || duration].filter(Boolean).join(' · ')}
          onChange={(experiences) => updateDraft({ ...draftRef.current, experiences })} />
        <ProfileRecords key={`certificates-${importVersion}`} title="Certifications" itemLabel="certification"
          records={profileCertificates(draft)} empty={emptyCertificate} disabled={busy}
          fields={[
            { key: 'name', label: 'Certificate name' }, { key: 'issuer', label: 'Issuing organization' },
            { key: 'date', label: 'Issue date', type: 'date' }, { key: 'url', label: 'Credential link', type: 'url' },
          ]}
          heading={({ name }) => name}
          subtitle={({ issuer, date }) => [issuer, date].filter(Boolean).join(' · ')}
          onChange={(certificates) => updateDraft({ ...draftRef.current, certificates })} />
        <fieldset className="profile-fields profile-section" disabled={busy}>
          <legend>About you</legend>
          <label className="profile-field profile-wide">
            <span>Short introduction</span>
            <textarea rows={4} maxLength={2000} value={draft.summary} onChange={(event) => change('summary', event.target.value)} />
          </label>
        </fieldset>
        {Object.keys(draft.applicationAnswers ?? {}).length > 0 && (
          <fieldset className="profile-section" disabled={busy}>
            <legend>Saved application answers</legend>
            <p>Answers are reused when the same employer asks the same question. Role-specific answers stay with the original listing.</p>
            {Object.entries(draft.applicationAnswers ?? {}).map(([key, answer]) => (
              <div className="profile-record" key={key}>
                <label className="profile-field">
                  <span>{answer.employer} · {answer.question}</span>
                  <textarea rows={3} maxLength={4000} value={answer.value} onChange={(event) => updateDraft({
                    ...draftRef.current,
                    applicationAnswers: { ...draftRef.current.applicationAnswers, [key]: { ...answer, value: event.target.value } },
                  })} />
                </label>
                <button type="button" className="text-button destructive" onClick={() => {
                  const applicationAnswers = { ...draftRef.current.applicationAnswers };
                  delete applicationAnswers[key];
                  updateDraft({ ...draftRef.current, applicationAnswers });
                }}>Remove answer</button>
              </div>
            ))}
          </fieldset>
        )}
        <div className="workspace-actions">
          <button type="submit" className="primary-button" disabled={busy}>Save profile</button>
          {saved && <button type="button" className="text-button destructive" disabled={busy} onClick={clear}>Delete profile</button>}
          {workspace.selected.length > 0 && <a href="/applications" className="queue-link">View application queue</a>}
        </div>
        {notice && <p className="workspace-feedback" role="status">{notice}</p>}
        {error && <p className="workspace-feedback form-error" role="alert">{error}</p>}
      </form>
    </main>
  );
}

function reserveEmployerTab() {
  try {
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    return tab;
  } catch {
    return null;
  }
}

export function ApplicationQueue({ jobs, workspace, session }: { jobs: Job[]; workspace: ApplicationWorkspace; session: Session }) {
  const readView = () => new URLSearchParams(location.search).get('view');
  const [view, setView] = useState(readView);
  const [historyFilter, setHistoryFilter] = useState('all');
  const applicationHistory = useApplicationHistory(workspace.profileKey);
  useEffect(() => {
    const sync = () => setView(readView());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  function showView(next: string | null) {
    const url = next ? '/applications?view=' + next : '/applications';
    if (location.pathname + location.search !== url) history.pushState(null, '', url);
    setView(next);
  }

  const [notice, setNotice] = useState('');
  const [manualCopy, setManualCopy] = useState(false);
  const [manualAutofillCopy, setManualAutofillCopy] = useState('');
  const [busy, setBusy] = useState(false);
  const canApply = session.status === 'signed-in';
  const showStatus = view === 'progress' && canApply;
  const showHistory = view === 'history' && canApply;
  const text = profileText(workspace.profile);
  const byId = new Map(jobs.map((job) => [job.id, job]));
  const available = workspace.selected.flatMap((id) => byId.get(id) ?? []);
  const confirmed = applicationHistory.records.filter((entry) => entry.status === 'Submitted');
  const historyRows = applicationHistory.records.filter((entry) => historyFilter === 'all' || (entry.status === 'Submitted') === (historyFilter === 'submitted'));
  const unavailable = workspace.selected.filter((id) => !byId.has(id));
  const pending = available.filter((job) => !workspace.opened.includes(job.id));
  const batch = pending.slice(0, 5);
  const { firstName, lastName, email, phone, linkedIn, gitHub, portfolio } = workspace.profile;
  const canCopyAutofill = canApply && Boolean(firstName.trim() && lastName.trim() && email.trim());

  async function copyProfile() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Profile copied. Paste the relevant details into each employer form.');
    } catch {
      setManualCopy(true);
      setNotice('Copy the details from the text box below.');
    }
  }

  async function copyAutofillProfile() {
    const payload = JSON.stringify({
      format: 'firstrole-autofill-v1',
      profile: {
        firstName, lastName, email, phone, linkedIn, gitHub, portfolio,
        city: [workspace.profile.city, workspace.profile.state].filter(Boolean).join(', '),
        major: workspace.profile.major, educationStartYear: workspace.profile.educationStartYear,
        graduationYear: workspace.profile.graduationYear, tenthPercentage: workspace.profile.tenthPercentage,
        twelfthPercentage: workspace.profile.twelfthPercentage, graduationCgpa: workspace.profile.graduationCgpa,
      },
    });
    try {
      await navigator.clipboard.writeText(payload);
      setManualAutofillCopy('');
      setNotice('Autofill profile copied. Paste it into the FirstRole Chrome extension.');
    } catch {
      setManualAutofillCopy(payload);
      setNotice('Copy the autofill profile from the text box below.');
    }
  }

  async function openJobs(batch: Job[], copy = false) {
    if (!canApply || busy) return;
    const clipboard = copy ? navigator.clipboard?.writeText(text).then(() => true, () => false) : undefined;
    const reserved = new Map<string, Window>();
    for (const job of batch) {
      const tab = reserveEmployerTab();
      if (!tab) break;
      reserved.set(job.id, tab);
    }
    if (!reserved.size) {
      const copied = await clipboard;
      if (copy && !copied) setManualCopy(true);
      setNotice(`${copied ? 'Profile copied. ' : ''}Your browser blocked the new tab. Allow pop-ups for FirstRole and try again.`);
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const copied = await clipboard;
      if (copy && !copied) setManualCopy(true);
      const links = await fetchApplicationLinks([...reserved.keys()]);
      const opened: string[] = [];
      for (const [id, tab] of reserved) {
        if (!links[id] || tab.closed) {
          tab.close();
          continue;
        }
        tab.location.replace(links[id]);
        opened.push(id);
      }
      if (opened.length) workspace.markOpened(opened);
      const outcome = `Opened ${opened.length} employer ${opened.length === 1 ? 'form' : 'forms'}.`;
      const fallback = reserved.size < batch.length ? 'Open the remaining forms one at a time.'
        : opened.length < reserved.size ? 'Some links are no longer available.' : 'Review and submit on the employer’s site.';
      setNotice([copied ? 'Profile copied.' : '', outcome, fallback].filter(Boolean).join(' '));
    } catch (error) {
      for (const tab of reserved.values()) tab.close();
      if (error instanceof ApplyLoginRequired) window.location.assign(applicationLogin());
      else setNotice('Application links could not load. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main" className="shell workspace-page">
      {view === 'history' && !canApply && session.status !== 'loading' && <section className="glass-panel workspace-panel">
        <h1>Application history</h1><p>Sign in to see your application history for this browser.</p>
        <a className="primary-button" href={applicationLogin()}>Log in</a>
      </section>}
      {canApply && <nav className="workspace-actions application-nav" aria-label="Applications">
        <button className={view === null ? 'primary-button' : 'secondary-button'} type="button" onClick={() => showView(null)}>Queue</button>
        <button className={showStatus ? 'primary-button' : 'secondary-button'} type="button" onClick={() => showView('progress')}>Progress</button>
        <button className={showHistory ? 'primary-button' : 'secondary-button'} type="button" onClick={() => showView('history')}>Application history</button>
      </nav>}
      {showHistory && <section className="glass-panel workspace-panel">
        <header className="workspace-intro">
          <h1>Application history</h1>
          <p>Track applications sent through FirstRole and their latest recorded outcomes.</p>
        </header>
        <div className="queue-stages history-summary">
          <span><strong>{confirmed.length}</strong> submitted</span>
          <span><strong>{applicationHistory.records.length - confirmed.length}</strong> pending or incomplete</span>
        </div>
        <label className="profile-field history-filter">Show applications
          <select value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)}>
            <option value="all">All applications</option><option value="submitted">Submitted</option><option value="pending">Pending or incomplete</option>
          </select>
        </label>
        <p className="workspace-feedback">Only employer-confirmed submissions count as submitted. History is saved in this browser for your signed-in account.</p>
        {applicationHistory.warning && <p role="alert" className="form-error">This browser blocked saving some application history.</p>}
        {historyRows.length ? <ul className="queue-list">
          {historyRows.map((entry) => <li className="queue-row history-row" key={entry.id}>
            <div>{byId.has(entry.id) ? <a href={jobPath(byId.get(entry.id)!)}>{entry.title}</a> : <strong>{entry.title}</strong>}
              <p>{entry.company}</p><p>{entry.submittedAt ? 'Confirmation recorded ' : 'Last recorded '}
                <time dateTime={entry.submittedAt ?? entry.updatedAt}>{formatDate(entry.submittedAt ?? entry.updatedAt)}</time></p>
            </div>
            <span className={'tag ' + (entry.status === 'Submitted' ? 'history-submitted' : '')}>{entry.status === 'Waiting' ? 'Awaiting confirmation' : entry.status}</span>
          </li>)}
        </ul> : <p className="queue-empty">{historyFilter === 'all' ? 'Your applications will appear here when you start submitting jobs.' : 'No applications match this filter.'}</p>}
      </section>}
      <div hidden={showStatus || showHistory}>
      <a className="back-link" href="/jobs"><ArrowLeft size={17} aria-hidden="true" />Back to jobs</a>
      <header className="workspace-intro">
        <h1>Application queue</h1>
        <p>Open the employer forms for your selected jobs. Use your saved details to complete and submit each form.</p>
      </header>
      </div>
      <section hidden={showHistory} className={showStatus ? '' : 'glass-panel workspace-panel'}>
        {canApply && (available.length > 0 || showStatus || showHistory) && <SubmitQueue key={workspace.profileKey} jobs={available} allJobs={jobs} workspace={workspace} progress={showStatus} onProgress={(open) => showView(open ? 'progress' : null)} record={applicationHistory.record} />}
        <div hidden={showStatus}>
        {available.length > 0 && <ol className="queue-stages">
          <li>{available.length} shortlisted</li><li>{available.length - pending.length} forms opened</li>
        </ol>}
        <div className="queue-heading">
          <div>
            <h2>{available.length} selected {available.length === 1 ? 'job' : 'jobs'}</h2>
            <p>{text ? 'Your saved profile is ready to copy.' : 'Add your details to copy them into applications.'}</p>
          </div>
          <div className="workspace-actions">
            {text ? <button type="button" className="secondary-button" onClick={copyProfile}><Copy size={16} aria-hidden="true" />Copy profile</button>
              : <a href="/profile" className="queue-link">Create profile</a>}
            {available.length > 0 && !canApply && session.status !== 'loading' &&
              <a href={applicationLogin()} className="primary-button">Log in to apply</a>}
            {canApply && pending.length > 0 && <button type="button" className="primary-button" disabled={busy} onClick={() => void openJobs(batch, Boolean(text))}>
              {busy ? 'Opening forms…' : `${text ? 'Copy profile and open' : 'Open'} ${batch.length === 1 ? 'form' : `${batch.length} forms`}`}
            </button>}
          </div>
        </div>
        {pending.length > 5 && <p className="workspace-feedback">{pending.length} forms to open. Open up to five at a time.</p>}
        {notice && <p className="workspace-feedback" role="status">{notice}</p>}
        {canApply && <details className="workspace-feedback">
          <summary>Greenhouse autofill pilot</summary>
          <p>Load your saved profile in the FirstRole Chrome extension, then open a Greenhouse form from the queue.</p>
          {canCopyAutofill
            ? <button type="button" className="secondary-button" onClick={copyAutofillProfile}>Copy autofill profile</button>
            : <a href="/profile" className="login-link">Save your name and email in Profile</a>}
          {manualAutofillCopy && canCopyAutofill && <label className="profile-field workspace-feedback">
            <span>Autofill profile</span>
            <textarea value={manualAutofillCopy} rows={3} readOnly onFocus={(event) => event.currentTarget.select()} />
          </label>}
        </details>}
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
                  <p>{job.company}{applicationHistory.records.find((entry) => entry.id === job.id)?.status === 'Submitted'
                    ? ' · Submitted' : workspace.opened.includes(job.id) ? ' · Form opened' : ''}</p>
                </div>
                <div className="workspace-actions">
                  <button type="button" className="text-button" disabled={busy} onClick={() => workspace.toggleJob(job.id)}>Remove<span className="sr-only"> {job.title}</span></button>
                  {canApply && <button type="button" className="secondary-button" disabled={busy} onClick={() => void openJobs([job])}>
                    Open form <ArrowUpRight size={16} aria-hidden="true" /><span className="sr-only"> for {job.title}</span>
                  </button>}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="queue-empty">Select jobs from the board to start a batch.</p>}
        </div>
      </section>
    </main>
  );
}
