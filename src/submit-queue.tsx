import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApplyLoginRequired, applicationLogin, fetchApplicationLinks } from './auth';
import type { ApplicationWorkspace, Profile, ProfileFieldKey } from './application-workspace';
import type { Job } from './jobs';
import type { useApplicationHistory } from './application-history';

type Question = {
  key: string; label: string; type: string; choices?: string[]; maxLength?: number; profileField?: string; jobOnly?: boolean;
};
type Result = { status: string; questions?: Question[]; needsEmployerForm?: boolean; manualQuestions?: string[]; resumeRetry?: boolean; unverifiedRetry?: boolean };
type Batch = { ids: string[]; results: Record<string, Result> };
type AnswerField = {
  id: string; question: Question; employers: string[]; profileKey?: ProfileFieldKey; answerKey?: string;
};

const sharedFields = new Map<string, ProfileFieldKey>([
  ['phone', 'phone'], ['degree', 'degree'], ['institution', 'institution'], ['major', 'major'],
  ['educationStartYear', 'educationStartYear'], ['graduationYear', 'graduationYear'],
  ['tenthPercentage', 'tenthPercentage'], ['twelfthPercentage', 'twelfthPercentage'],
  ['graduationCgpa', 'graduationCgpa'], ['linkedIn', 'linkedIn'], ['gitHub', 'gitHub'], ['portfolio', 'portfolio'],
]);

function employerScope(job: Job) {
  return job.id.split(':').slice(0, -1).join(':');
}

function fieldFor(job: Job, question: Question): AnswerField {
  const profileKey = sharedFields.get(question.profileField ?? '');
  const scope = question.jobOnly || question.type === 'checkbox' || /\b(?:this|the) (?:job|role|position|internship)\b/i.test(question.label)
    ? job.id : employerScope(job);
  const answerKey = profileKey ? undefined : JSON.stringify([scope, question.key]);
  return { id: profileKey ?? answerKey!, profileKey, answerKey, question, employers: [job.company] };
}

function readBatch(key: string): Batch {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? { ids: [], results: {} };
  } catch {
    return { ids: [], results: {} };
  }
}

export function SubmitQueue({ jobs, allJobs, workspace, progress, onProgress, record }: {
  jobs: Job[]; allJobs: Job[]; workspace: ApplicationWorkspace; progress: boolean; onProgress: (open: boolean) => void;
  record: ReturnType<typeof useApplicationHistory>['record'];
}) {
  const cacheKey = 'firstrole-application-progress:' + workspace.profileKey;
  const [batch, setBatch] = useState(() => readBatch(cacheKey));
  const [message, setMessage] = useState('');
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retryConsent, setRetryConsent] = useState<string[]>([]);
  const unsubscribe = useRef<(() => void) | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const profile: Profile = workspace.profile;
  const eligible = profile.firstName && profile.lastName && profile.email && workspace.resume;

  useEffect(() => {
    // Recover the most recent batch saved by older versions in this tab.
    const previous = readBatch(cacheKey);
    for (const id of previous.ids) {
      const result = previous.results[id];
      const job = allJobs.find((entry) => entry.id === id);
      if (job && result && result.status !== 'Waiting') record(job, result.status, undefined, true);
    }
  }, [cacheKey, record, allJobs]);

  useEffect(() => {
    if (progress) heading.current?.focus();
  }, [progress]);

  useEffect(() => {
    try { sessionStorage.setItem(cacheKey, JSON.stringify(batch)); } catch { /* Progress is still available on this page. */ }
  }, [batch, cacheKey]);

  useEffect(() => () => unsubscribe.current?.(), []);

  const batchJobs = batch.ids.flatMap((id) => allJobs.find((job) => job.id === id) ?? []);
  const values = Object.values(batch.results);
  const submitted = values.filter(({ status }) => status === 'Submitted').length;
  const processed = values.filter(({ status }) => status !== 'Waiting').length;
  const resumeRetries = batchJobs.filter((job) => {
    const result = batch.results[job.id];
    return result?.resumeRetry && !result.questions?.length && !result.needsEmployerForm;
  });
  const questionRetries = batchJobs.filter((job) => batch.results[job.id]?.manualQuestions?.length);
  const unverifiedRetries = batchJobs.filter((job) => {
    const result = batch.results[job.id];
    return result?.unverifiedRetry || result?.status === 'Check employer tab' || result?.status.startsWith('Submission unverified');
  });
  const fields = new Map<string, AnswerField>();
  for (const job of batchJobs) {
    for (const question of batch.results[job.id]?.questions ?? []) {
      const field = fieldFor(job, question);
      const existing = fields.get(field.id);
      if (existing) {
        existing.employers = [...new Set([...existing.employers, job.company])];
      } else {
        fields.set(field.id, field);
      }
    }
  }

  async function start(targetJobs: Job[], savedProfile: Profile, newBatch: boolean, retryUnverified: string[] = []) {
    setRunning(true);
    onProgress(true);
    setMessage('Preparing applications…');
    const request = crypto.randomUUID();
    const ids = targetJobs.map((job) => job.id);
    for (const job of targetJobs) record(job, 'Waiting');
    setBatch((current) => ({
      ids: newBatch ? ids : current.ids,
      results: { ...(newBatch ? {} : current.results), ...Object.fromEntries(ids.map((id) => [id, { status: 'Waiting' }])) },
    }));
    try {
      const links = await fetchApplicationLinks(ids);
      const targets = targetJobs.flatMap((job) => {
        const url = links[job.id];
        if (!url) return [];
        const answers: Record<string, string> = {};
        for (const [key, answer] of Object.entries(savedProfile.applicationAnswers ?? {})) {
          const [scope, question] = JSON.parse(key) as [string, string];
          if (scope === employerScope(job) || scope === job.id) answers[question] = answer.value;
        }
        return [{ id: job.id, title: job.title, company: job.company, url, answers, retryUnverified: retryUnverified.includes(job.id) }];
      });
      for (const job of targetJobs) if (!links[job.id]) record(job, 'Listing unavailable');
      setBatch((current) => ({ ...current, results: {
        ...current.results, ...Object.fromEntries(ids.filter((id) => !links[id]).map((id) => [id, { status: 'Listing unavailable' }])),
      } }));
      if (!targets.length) {
        setMessage('The selected application links are unavailable.');
        setRunning(false);
        return;
      }
      const file = workspace.resume;
      const data = file && await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file.file);
      });
      const { firstName, lastName, email, phone, degree, institution, city, state, major, educationStartYear,
        graduationYear, tenthPercentage, twelfthPercentage, graduationCgpa, linkedIn, gitHub, portfolio } = savedProfile;
      function interrupt(text: string) {
        for (const job of targetJobs) if (!received.has(job.id)) record(job, 'Check employer tab');
        setBatch((current) => ({ ...current, results: Object.fromEntries(Object.entries(current.results).map(([id, result]) =>
          [id, ids.includes(id) && result.status === 'Waiting' ? { status: 'Check employer tab' } : result],
        )) }));
        finish(text);
      }
      const received = new Set(ids.filter((id) => !links[id]));
      let timeout = window.setTimeout(() => interrupt('Reload the FirstRole extension, then refresh this page.'), 4000);
      const clean = () => { clearTimeout(timeout); window.removeEventListener('message', receive); };
      unsubscribe.current = clean;
      function finish(text: string) {
        clean();
        unsubscribe.current = undefined;
        setMessage(text);
        setRunning(false);
      }
      function receive(event: MessageEvent) {
        const result = event.data;
        if (event.source !== window || event.origin !== location.origin || result?.request !== request || result.type !== 'firstrole-result') return;
        clearTimeout(timeout);
        timeout = window.setTimeout(() => interrupt('The extension stopped responding. Check the employer tabs.'), 120000);
        if (result.ready) {
          setMessage('Processing applications. Keep this page open.');
        } else if (result.done) {
          finish('Batch finished.');
        } else if (ids.includes(result.id) && typeof result.status === 'string') {
          const { status, questions, needsEmployerForm, manualQuestions, resumeRetry, unverifiedRetry } = result;
          received.add(result.id);
          const job = targetJobs.find((entry) => entry.id === result.id);
          if (job) record(job, status);
          setBatch((current) => ({ ...current, results: {
            ...current.results, [result.id]: { status, questions, needsEmployerForm, manualQuestions, resumeRetry, unverifiedRetry },
          } }));
        }
      }
      window.addEventListener('message', receive);
      window.postMessage({
        type: 'firstrole-start', request, jobs: targets, account: workspace.profileKey,
        profile: { firstName, lastName, fullName: firstName + ' ' + lastName, email, phone, degree, institution,
          city: [city, state].filter(Boolean).join(', '), major, educationStartYear, graduationYear, tenthPercentage,
          twelfthPercentage, graduationCgpa, linkedIn, gitHub, portfolio },
        resume: file && { name: file.name, type: file.file.type, size: file.file.size, data },
      }, location.origin);
    } catch (failure) {
      if (failure instanceof ApplyLoginRequired) {
        window.location.assign(applicationLogin());
        return;
      }
      setBatch((current) => ({ ...current, results: Object.fromEntries(Object.entries(current.results).map(([id, result]) =>
        [id, ids.includes(id) && result.status === 'Waiting' ? { status: 'Could not start' } : result],
      )) }));
      setRunning(false);
      for (const job of targetJobs) record(job, 'Could not start');
      setMessage('Could not prepare your applications. Check your sign-in and saved résumé.');
    }
  }

  async function saveAnswers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || running) return;
    const data = new FormData(event.currentTarget);
    const provided = [...fields.values()].flatMap((field) => {
      const value = String(data.get(field.id) ?? '').trim();
      return value ? [{ field, value }] : [];
    });
    if (!provided.length) {
      setMessage('Enter at least one answer to save.');
      return;
    }
    setSaving(true);
    let updated: Profile = profile;
    const ok = await workspace.saveProfile((previous) => {
      updated = { ...previous, applicationAnswers: { ...previous.applicationAnswers } };
      for (const { field, value } of provided) {
        if (field.profileKey) updated[field.profileKey] = value;
        else if (field.answerKey) updated.applicationAnswers![field.answerKey] = {
          employer: field.employers[0], question: field.question.label, value,
        };
      }
      return updated;
    });
    setSaving(false);
    if (!ok) {
      setMessage('Your answers could not be saved. Try again before continuing.');
      return;
    }
    const supplied = new Set(provided.map(({ field }) => field.id));
    const ready = batchJobs.filter((job) => {
      const questions = batch.results[job.id]?.questions ?? [];
      return questions.length && questions.every((question) => supplied.has(fieldFor(job, question).id));
    });
    if (ready.length) await start(ready, updated, false);
    else setMessage('Answers saved. Complete the remaining questions to continue.');
  }

  if (!progress) return <section className="profile-section">
    <h2>One-click applications</h2>
    <p>Send your saved profile and résumé through the FirstRole Chrome extension on supported Greenhouse, Lever and Ashby forms.</p>
    {eligible ? <button type="button" className="primary-button" id="submit-firstrole-queue" disabled={running} onClick={() => void start(jobs, profile, true)}>
      {running ? 'Processing…' : `Submit applications for ${jobs.length} selected jobs`}
    </button> : <a className="login-link" href="/profile">Save your name, email and résumé first</a>}
    {batch.ids.length > 0 && <button type="button" className="secondary-button" onClick={() => onProgress(true)}>View application progress</button>}
  </section>;

  return <section className="application-progress" aria-labelledby="progress-title">
    <button type="button" className="back-link" onClick={() => onProgress(false)}>← Back to application queue</button>
    <header className="workspace-intro">
      <h1 id="progress-title" ref={heading} tabIndex={-1}>Application progress</h1>
      <p role="status">{message || (batch.ids.length ? 'Review the latest batch below.' : 'Start an application batch from the queue.')}</p>
    </header>
    {batch.ids.length > 0 && <div className="profile-summary">
      <label className="profile-progress"> {submitted} of {batch.ids.length} submitted
        <progress value={submitted} max={batch.ids.length} />
      </label>
      <p>{processed} of {batch.ids.length} processed</p>
      <ul className="queue-list">
        {batch.ids.map((id) => {
          const job = batchJobs.find((entry) => entry.id === id);
          const result = batch.results[id];
          return <li className="queue-row" key={id}>
            <span>{job ? `${job.company} · ${job.title}` : 'Listing no longer available'}</span>
            <strong>{result?.status.startsWith('Submission unverified') ? 'Submission unverified'
              : !running && result?.status === 'Waiting' ? 'Check employer tab' : result?.status ?? 'Waiting'}</strong>
          </li>;
        })}
      </ul>
    </div>}
    {fields.size > 0 && <form className="glass-panel workspace-panel application-answers" onSubmit={saveAnswers}>
      <h2>Extra information required</h2>
      <p>Phone and other profile details can be reused across employers. Employer questions are saved for the same employer and question.</p>
      <fieldset disabled={running || saving}>
        {[...fields.values()].map(({ id, question, employers, profileKey, answerKey }, index) => {
          const inputId = `application-answer-${index}`;
          const value = profileKey ? profile[profileKey] : profile.applicationAnswers?.[answerKey!]?.value ?? '';
          return <div className="profile-field" key={id}>
            <label htmlFor={inputId}>{question.label}</label>
            <small>{employers.join(', ')}</small>
            {question.type === 'checkbox' ? <input id={inputId} name={id} type="checkbox" value="Confirm" defaultChecked={value === 'Confirm'} />
              : question.choices ? <select id={inputId} name={id} defaultValue={question.choices.find((choice) => choice.trim().toLowerCase() === value.trim().toLowerCase()) ?? ''}>
              <option value="">Choose an answer</option>
              {question.choices.map((choice) => <option key={choice}>{choice}</option>)}
            </select> : question.type === 'textarea' || question.label.length > 55
              ? <textarea id={inputId} name={id} rows={3} defaultValue={value} maxLength={question.maxLength ?? 4000} />
              : <input id={inputId} name={id} type={question.type} defaultValue={value} step={question.type === 'number' ? 'any' : undefined} maxLength={question.maxLength ?? 4000} />}
          </div>;
        })}
        <button id="submit-firstrole-queue" className="primary-button" type="submit" disabled={!eligible}>
          {saving ? 'Saving…' : 'Save answers and retry ready jobs'}
        </button>
      </fieldset>
    </form>}
    {resumeRetries.length > 0 && <div className="glass-panel workspace-panel application-answers">
      <h2>Résumé upload needs a retry</h2>
      <p>FirstRole is waiting for the employer form to confirm the attachment. Retry with your saved résumé.</p>
      <button type="button" className="primary-button" data-firstrole-submit disabled={running || saving || !eligible}
        onClick={() => void start(resumeRetries, profile, false)}>Retry résumé upload</button>
    </div>}
    {unverifiedRetries.length > 0 && <div className="glass-panel workspace-panel application-answers">
      <h2>Unconfirmed applications</h2>
      <p>FirstRole will check for an employer confirmation or a rejected submission and automatically retry when the employer confirms a failure.</p>
      <p>If the earlier result is unavailable, select the applications you authorize FirstRole to try again. A repeat application may reach the employer.</p>
      <fieldset disabled={running || saving}>
        {unverifiedRetries.map((job) => <label key={job.id} className="profile-field">
          <span>{job.company} · {job.title}</span>
          <span className="workspace-actions unverified-consent"><input type="checkbox" checked={retryConsent.includes(job.id)}
            onChange={(event) => setRetryConsent((current) => event.target.checked ? [...current, job.id] : current.filter((id) => id !== job.id))} />
            <span>Retry if the earlier result cannot be verified</span></span>
        </label>)}
        <button type="button" className="primary-button" data-firstrole-submit disabled={running || saving || !eligible}
          onClick={() => { const allowed = retryConsent; setRetryConsent([]); void start(unverifiedRetries, profile, false, allowed); }}>Check and retry applications</button>
      </fieldset>
    </div>}
    {questionRetries.length > 0 && (
      <div className="glass-panel workspace-panel application-answers">
        <h2>Employer requirements FirstRole could not complete</h2>
        <ul>
          {questionRetries.flatMap((job) => (batch.results[job.id]?.manualQuestions ?? []).map((label) =>
            <li key={JSON.stringify([job.id, label])}>{job.company} · {/^cards\[/.test(label) ? 'Employer question needs to be rechecked' : label}</li>,
          ))}
        </ul>
        <button type="button" className="primary-button" data-firstrole-submit disabled={running || saving || !eligible}
          onClick={() => void start(questionRetries, profile, false)}>Check missing questions again</button>
      </div>
    )}
    {!running && values.some(({ status, needsEmployerForm }) =>
      needsEmployerForm || /review|check employer|incomplete|attachment/i.test(status)) && (
      <p className="workspace-feedback">Some employers require steps FirstRole cannot complete. Their applications are still pending.</p>
    )}
  </section>;
}
