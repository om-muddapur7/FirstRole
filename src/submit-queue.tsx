import { useState } from 'react';
import { fetchApplicationLinks } from './auth';
import type { ApplicationWorkspace } from './application-workspace';
import type { Job } from './jobs';

export function SubmitQueue({ jobs, workspace }: { jobs: Job[]; workspace: ApplicationWorkspace }) {
  const [results, setResults] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [running, setRunning] = useState(false);
  const { firstName, lastName, email, phone, degree, institution, city, state, major, educationStartYear,
    graduationYear, tenthPercentage, twelfthPercentage, graduationCgpa, linkedIn, gitHub, portfolio } = workspace.profile;

  async function start() {
    if (running) return;
    setRunning(true);
    setMessage('Preparing applications…');
    const request = crypto.randomUUID();
    try {
      const links = await fetchApplicationLinks(jobs.map((job) => job.id));
      const targets = jobs.filter((job) => links[job.id]).map(({ id }) => ({ id, url: links[id] }));
      if (!targets.length) throw new Error();
      const file = workspace.resume;
      const data = file && await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file.file);
      });
      const profile = { firstName, lastName, fullName: firstName + ' ' + lastName, email, phone, degree, institution,
        city: [city, state].filter(Boolean).join(', '), major, educationStartYear, graduationYear, tenthPercentage,
        twelfthPercentage, graduationCgpa, linkedIn, gitHub, portfolio };
      const timeout = window.setTimeout(() => finish('Reload the FirstRole extension and refresh this page.'), 4000);
      function finish(text: string) {
        clearTimeout(timeout);
        window.removeEventListener('message', receive);
        setMessage(text);
        setRunning(false);
      }
      function receive(event: MessageEvent) {
        const result = event.data;
        if (event.source !== window || event.origin !== location.origin || result?.request !== request || result.type !== 'firstrole-result') return;
        if (result.ready) {
          clearTimeout(timeout);
          setMessage('Processing applications. Keep this page open.');
        } else if (result.done) finish('Queue processed. Review any outstanding items in the employer tabs.');
        else if (typeof result.status === 'string') setResults((current) => ({ ...current, [result.id]: result.status }));
      }
      window.addEventListener('message', receive);
      setResults(Object.fromEntries(jobs.map(({ id }) => [id, links[id] ? 'Waiting' : 'Listing unavailable'])));
      window.postMessage({ type: 'firstrole-start', request, jobs: targets, profile,
        resume: file && { name: file.name, type: file.file.type, data } }, location.origin);
    } catch {
      setRunning(false);
      setMessage('Could not prepare your applications. Check your sign-in and saved résumé.');
    }
  }

  return <section className="profile-section">
    <h2>One-click applications</h2>
    <p>Send your saved profile and résumé to the selected employers through the FirstRole Chrome extension. Greenhouse, Lever and Ashby forms with missing answers pause for you.</p>
    {firstName && lastName && email && workspace.resume
      ? <button type="button" className="primary-button" id="submit-firstrole-queue" disabled={running} onClick={start}>
          {running ? 'Processing…' : `Submit applications for ${jobs.length} selected jobs`}
        </button>
      : <a className="login-link" href="/profile">Save your name, email and résumé first</a>}
    <p role="status">{message}</p>
    <ul>{jobs.map((job) => results[job.id] && <li key={job.id}>{job.company} · {job.title} — {results[job.id]}</li>)}</ul>
  </section>;
}
