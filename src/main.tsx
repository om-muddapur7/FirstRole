import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BriefcaseBusiness, Check, ChevronDown,
  Clock3, Laptop, LockKeyhole, LogIn, MapPin, Menu, Moon, Search, Sun, X,
} from 'lucide-react';
import { StrictMode, useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { AccountAvatar } from './account-avatar';
import { ApplicationQueue, ProfilePage } from './application-pages';
import { useApplicationWorkspace, type ApplicationWorkspace } from './application-workspace';
import { applicationLogin, ApplyLoginRequired, fetchApplicationLinks, useSession, type Session } from './auth';
import { Home } from './home';
import {
  categoryLabels, defaultFilters, filterJobs, filterQuery, findJob, formatDate, formatRefresh,
  jobPath, locationParts, postingDate, readFilters, type Feed, type Filters, type Job,
} from './jobs';
import { Login, Pricing, ResetPassword } from './pages';
import './styles.css';

type Theme = 'light' | 'dark';
type FeedState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; feed: Feed };

function initialTheme(): Theme {
  try {
    const stored = localStorage.getItem('firstrole-theme');
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // The setting can still be changed for the current page.
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function Brand() {
  return (
    <a href="/" className="brand" aria-label="FirstRole home">
      <img className="brand-mark" src="/firstrole-logo.png" width="35" height="35" alt="" />
      <span>FirstRole<span className="brand-period">.</span></span>
    </a>
  );
}

function Header({ path, session }: { path: string; session: Session }) {
  const [theme, setTheme] = useState(initialTheme);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const homeLink = useRef<HTMLAnchorElement>(null);
  const next = theme === 'light' ? 'dark' : 'light';
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (menuOpen) homeLink.current?.focus();
  }, [menuOpen]);

  function toggleTheme() {
    setTheme(next);
    try {
      localStorage.setItem('firstrole-theme', next);
    } catch {
      // Storage is optional on browsers with privacy restrictions.
    }
  }

  return (
    <header className="site-header" onKeyDown={(event) => {
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <div className="nav-frame">
        <Brand />
        <nav id="site-nav" className={`site-nav${menuOpen ? ' is-open' : ''}`} aria-label="Main">
          <a href="/" ref={homeLink} className="nav-link" aria-current={path === '/' ? 'page' : undefined}>Home</a>
          <a href="/jobs" className="nav-link" aria-current={path === '/jobs' ? 'page' : path.startsWith('/jobs/') || path === '/applications' ? 'location' : undefined}>Browse jobs</a>
          <a href="/pricing" className="nav-link" aria-current={path === '/pricing' ? 'page' : undefined}>Pricing</a>
          {session.status === 'signed-in' && <a href="/applications?view=history" className="nav-link" aria-current={path === '/applications' ? 'page' : undefined}>Applications</a>}
          <a href="/profile" className="nav-link" aria-current={path === '/profile' ? 'page' : undefined}>Profile</a>
        </nav>
        <div className="nav-actions">
          {session.status === 'signed-in' ? (
            <a href="/login" className="account-avatar icon-button" aria-label="Your account" title="Your account" aria-current={path === '/login' ? 'page' : undefined}>
              <AccountAvatar session={session} />
            </a>
          ) : (
            <a href="/login" className="nav-login" aria-label="Log in" aria-current={path === '/login' ? 'page' : undefined}>
              <LogIn size={18} aria-hidden="true" /><span>Log in</span>
            </a>
          )}
          <button type="button" className="icon-button" onClick={toggleTheme} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
            {theme === 'light' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
          </button>
          <button type="button" ref={menuButton} className="icon-button nav-toggle" aria-expanded={menuOpen} aria-controls="site-nav" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell footer-content">
        <div className="footer-brand">
          <Brand />
          <p>Early-career tech jobs in India.</p>
        </div>
        <nav className="footer-nav" aria-label="Footer">
          <a href="/jobs">Browse jobs</a>
          <a href="/pricing">Pricing</a>
          <a href="/applications">Application queue</a>
          <a href="/applications?view=history">Application history</a>
          <a href="/#about">About</a>
          <a href="/#features">How it works</a>
          <a href="/profile">Profile</a>
        </nav>
      </div>
    </footer>
  );
}

function CompanyMark({ company }: { company: string }) {
  const letters = company.trim().split(/\s+/);
  const initials = letters.length === 1 ? letters[0].slice(0, 1) : letters.slice(0, 2).map((part) => part[0]).join('');
  return <span className="company-mark" aria-hidden="true">{initials.toUpperCase()}</span>;
}

function Freshness({ updatedAt }: { updatedAt: string | null }) {
  return (
    <span className="freshness">
      <span className={`status-dot${updatedAt ? ' active' : ''}`} aria-hidden="true" />
      {updatedAt ? <>Updated <time dateTime={updatedAt}>{formatRefresh(updatedAt)}</time></> : 'Awaiting first refresh'}
    </span>
  );
}

function JobMeta({ job }: { job: Job }) {
  return (
    <div className="job-meta">
      <span><MapPin size={15} aria-hidden="true" />{job.location || 'Location unspecified'}</span>
      {job.remote && <span><Laptop size={15} aria-hidden="true" />Remote</span>}
    </div>
  );
}

function JobCard({ job, query, selected, toggle }: { job: Job; query: string; selected: boolean; toggle: () => void }) {
  const date = postingDate(job);
  return (
    <li className={`selectable-job${selected ? ' is-selected' : ''}`}>
      <label className="job-selector">
        <input type="checkbox" checked={selected} onChange={toggle} />
        <span className="sr-only">Select {job.title} at {job.company}</span>
      </label>
      <a href={jobPath(job) + query} className="job-card">
        <CompanyMark company={job.company} />
        <div className="min-w-0">
          <p className="company-name">{job.company}</p>
          <h3>{job.title}</h3>
          <JobMeta job={job} />
          <div className="job-tags">
            <span className={`tag${job.category === 'internship' ? ' tag-intern' : ''}`}>{categoryLabels[job.category]}</span>
            {job.skills.slice(0, 3).map((skill) => <span key={skill} className="tag tag-skill">{skill}</span>)}
          </div>
        </div>
        <div className="card-end">
          <span className="card-arrow">View &amp; apply <ArrowUpRight size={16} aria-hidden="true" /></span>
          <time dateTime={date} title={job.publishedAt ? 'Employer publication date' : 'First seen by FirstRole'}>{formatDate(date)}</time>
        </div>
      </a>
    </li>
  );
}

function FilterSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <label className="select-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
      <ChevronDown size={16} className="select-arrow" aria-hidden="true" />
    </label>
  );
}

function Board({ feed, workspace }: { feed: Feed; workspace: ApplicationWorkspace }) {
  const locations = [...new Set(feed.jobs.flatMap((job) => locationParts(job.location)))].sort((a, b) => a.localeCompare(b));
  const [filters, setFilters] = useState(() => readFilters(locations));
  const query = filterQuery(filters);
  const jobs = filterJobs(feed.jobs, filters);
  const selected = new Set(workspace.selected);
  const unselected = jobs.filter((job) => !selected.has(job.id));

  function updateFilters(next: Filters) {
    setFilters(next);
    window.history.replaceState(window.history.state, '', '/jobs' + filterQuery(next));
  }

  function updateField(key: keyof Filters, value: string) {
    updateFilters({ ...filters, [key]: value });
  }

  return (
    <main id="main" className="shell board">
      <section aria-labelledby="jobs-title" className="job-section">
        <header className="section-heading">
          <div>
            <h1 id="jobs-title">Browse jobs</h1>
            <p>Internships and early-career tech roles in India.</p>
          </div>
          <Freshness updatedAt={feed.updatedAt} />
        </header>
        <div className="filters" role="search" aria-label="Search and filter jobs">
          <div className="search-field">
            <Search size={20} aria-hidden="true" />
            <label htmlFor="job-search" className="sr-only">Search jobs</label>
            <input id="job-search" type="search" placeholder="Search by job title, company, or skill" value={filters.q} onChange={(event) => updateField('q', event.target.value)} />
            {filters.q && <button type="button" onClick={() => updateField('q', '')} aria-label="Clear search"><X size={18} aria-hidden="true" /></button>}
          </div>
          <div className="filter-grid">
            <FilterSelect label="Category" value={filters.category} options={[[ '', 'All categories'], ...Object.entries(categoryLabels)]} onChange={(value) => updateField('category', value)} />
            <FilterSelect label="Location" value={filters.location} options={[[ '', 'All locations'], ...locations.map((location): [string, string] => [location, location === 'India' ? 'India (no city listed)' : location])]} onChange={(value) => updateField('location', value)} />
            <FilterSelect label="Work mode" value={filters.mode} options={[[ '', 'Any mode'], ['remote', 'Remote'], ['local', 'On-site or hybrid']]} onChange={(value) => updateField('mode', value)} />
            <FilterSelect label="Date listed" value={filters.date} options={[[ '', 'Any time'], ['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days']]} onChange={(value) => updateField('date', value)} />
          </div>
        </div>

        {query && <div className="active-filters" aria-label="Active filters">
          {(Object.keys(filters) as (keyof Filters)[]).map((key) => {
            const value = filters[key];
            if (!value) return null;
            const label = key === 'date' ? `Last ${value} days` : value === 'local' && key === 'mode' ? 'On-site or hybrid' : value;
            return <button key={key} className="profile-chip" aria-label={`Remove ${label}`} onClick={() => updateField(key, '')}>
              {label}<X size={15} aria-hidden="true" />
            </button>;
          })}
        </div>}
        <div className="list-heading">
          <p role="status">{jobs.length} {jobs.length === 1 ? 'role' : 'roles'}{query ? ` of ${feed.jobs.length}` : ''}</p>
          <div className="workspace-actions">
          {unselected.length > 0 && <button type="button" className="secondary-button" onClick={() => workspace.selectJobs(unselected.map((job) => job.id))}>Select all {query ? 'matches' : 'jobs'}</button>}
          {query ? <button type="button" className="text-button" onClick={() => updateFilters(defaultFilters)}>Clear filters</button>
            : jobs.length > 0 && <span>Newest first</span>}
          </div>
        </div>
        {selected.size > 0 && <div className="selection-bar glass-panel">
          <p aria-live="polite">{selected.size} selected</p>
          <div className="workspace-actions">
            <button type="button" className="text-button" onClick={workspace.clearSelection}>Clear selection</button>
            {!workspace.storageWarning && <a href="/applications" className="primary-button">Review applications</a>}
          </div>
          {workspace.storageWarning && <p className="selection-warning" role="alert">Allow browser storage to review your selection.</p>}
        </div>}
        {jobs.length > 0 ? (
          <ul className="job-list">
            {jobs.map((job) => <JobCard key={job.id} job={job} query={query} selected={selected.has(job.id)} toggle={() => workspace.toggleJob(job.id)} />)}
          </ul>
        ) : (
          <Notice title={query ? 'No matching roles' : 'No roles available yet'} icon={<BriefcaseBusiness size={23} />}>
            {query ? 'Try a different search or clear your filters.' : 'Check again after the next jobs refresh.'}
          </Notice>
        )}
      </section>
    </main>
  );
}

function Notice({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <div className="notice"><span className="notice-icon" aria-hidden="true">{icon}</span><h2 className="notice-title">{title}</h2><div>{children}</div></div>;
}

function ApplyButton({ job, session }: { job: Job; session: Session }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function apply() {
    setBusy(true);
    setError('');
    try {
      const links = await fetchApplicationLinks([job.id]);
      const url = links[job.id];
      if (!url) {
        setError('This employer link is no longer available.');
        return;
      }
      window.location.assign(url);
    } catch (failure) {
      if (failure instanceof ApplyLoginRequired) window.location.assign(applicationLogin());
      else setError('The employer link could not load. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  if (session.status === 'loading') return <button className="primary-button" type="button" disabled>Checking sign-in…</button>;
  if (session.status !== 'signed-in') {
    return <a className="primary-button" href={applicationLogin()}><LockKeyhole size={17} aria-hidden="true" />Log in to apply</a>;
  }
  return (
    <>
      <button className="primary-button" type="button" onClick={apply} disabled={busy}>
        {busy ? 'Opening employer site…' : 'Apply on company site'} <ArrowUpRight size={18} aria-hidden="true" />
      </button>
      {error && <p className="workspace-feedback form-error" role="alert">{error}</p>}
    </>
  );
}

function JobDetail({ job, workspace, session }: { job: Job; workspace: ApplicationWorkspace; session: Session }) {
  const date = postingDate(job);
  const selected = workspace.selected.includes(job.id);
  return (
    <main id="main" className="shell detail">
      <a href={'/jobs' + window.location.search} className="back-link"><ArrowLeft size={17} aria-hidden="true" />Back to jobs</a>
      <article>
        <header className="detail-header">
          <div className="flex items-center gap-3">
            <CompanyMark company={job.company} />
            <div>
              <p className="company-name">{job.company}</p>
              <div className="job-meta"><span><Clock3 size={14} aria-hidden="true" />{job.publishedAt ? 'Posted' : 'First seen'} <time dateTime={date}>{formatDate(date)}</time></span></div>
            </div>
          </div>
          <h1>{job.title}</h1>
          <JobMeta job={job} />
          <div className="job-tags"><span className={`tag${job.category === 'internship' ? ' tag-intern' : ''}`}>{categoryLabels[job.category]}</span></div>
        </header>
        <div className="detail-grid">
          <aside className="detail-sidebar">
            <p className="apply-note">Apply directly with the employer</p>
            <ApplyButton job={job} session={session} />
            <button type="button" className="secondary-button batch-toggle" aria-pressed={selected} onClick={() => workspace.toggleJob(job.id)}>
              {selected ? 'Remove from batch' : 'Add to application batch'}
            </button>
            {selected && !workspace.storageWarning && <a href="/applications" className="login-link">View application queue</a>}
            {workspace.storageWarning && <p className="form-error" role="alert">This browser blocked saving your selection.</p>}
            <div className="eligibility">
              <h2><Check size={18} aria-hidden="true" />Why this role is listed</h2>
              <p>{job.filterReason}</p>
            </div>
          </aside>
          <div className="detail-body">
            {job.skills.length > 0 && <section aria-labelledby="skills-title">
              <h2 id="skills-title">Skills mentioned</h2>
              <ul className="job-tags">{job.skills.map((skill) => <li key={skill} className="tag">{skill}</li>)}</ul>
            </section>}
            <section aria-labelledby="description-title">
              <h2 id="description-title">Job description</h2>
              <div className="description">{job.description.split(/^(about (?:us|the role)|(?:key )?responsibilities|requirements|qualifications|benefits|perks|what you.ll do|what we offer):?[ \t]*\r?$/gim)
                .map((part, index) => index % 2 ? <h3 key={index}>{part}</h3> : part.trim())}</div>
            </section>
          </div>
        </div>
      </article>
    </main>
  );
}

function App() {
  const [state, setState] = useState<FeedState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const session = useSession();
  const workspace = useApplicationWorkspace(session.status === 'signed-in' ? session : undefined);
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const isHome = path === '/';
  const isBoard = path === '/jobs';
  const isPricing = path === '/pricing';
  const isLogin = path === '/login';
  const isPasswordReset = path === '/reset-password';
  const isProfile = path === '/profile';
  const isQueue = path === '/applications';

  useEffect(() => {
    if (isHome || isPricing || isLogin || isPasswordReset || isProfile) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/jobs.json', { signal: controller.signal, cache: 'no-cache' });
        if (!response.ok) throw new Error('Feed unavailable');
        const feed: Feed = await response.json();
        if (!Array.isArray(feed.jobs)) throw new Error('Invalid feed');
        if (!controller.signal.aborted) setState({ status: 'ready', feed });
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error' });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt, isHome, isPricing, isLogin, isPasswordReset, isProfile]);

  const job = state.status === 'ready' && !isBoard ? findJob(state.feed.jobs, window.location.pathname) : undefined;
  useEffect(() => {
    if (job) document.title = `${job.title} at ${job.company} | FirstRole`;
    else if (isBoard) document.title = 'Browse jobs | FirstRole';
    else if (isPricing) document.title = 'Pricing | FirstRole';
    else if (isLogin) document.title = 'Log in | FirstRole';
    else if (isPasswordReset) document.title = 'Set your password | FirstRole';
    else if (isProfile) document.title = 'Profile | FirstRole';
    else if (isQueue) document.title = 'Application queue | FirstRole';
  }, [job, isBoard, isPricing, isLogin, isPasswordReset, isProfile, isQueue]);

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header path={path} session={session} />
      {isHome ? <Home /> : isPricing ? <Pricing /> : isLogin ? <Login session={session} /> : isPasswordReset ? <ResetPassword session={session} /> : isProfile ? (
        session.status === 'loading' || !workspace.profileReady
          ? <main id="main" className="shell state-page"><p role="status">Loading your profile…</p></main>
          : <ProfilePage key={workspace.profileKey} workspace={workspace} session={session} />
      ) : state.status === 'loading' ? (
        <main id="main" className="shell state-page" aria-busy="true"><p role="status">Loading jobs…</p></main>
      ) : state.status === 'error' ? (
        <main id="main" className="shell state-page"><Notice title="Jobs could not load" icon={<BriefcaseBusiness size={23} />}>
          <button type="button" className="primary-button" onClick={() => { setState({ status: 'loading' }); setAttempt(attempt + 1); }}>Try again</button>
        </Notice></main>
      ) : isBoard ? <Board feed={state.feed} workspace={workspace} />
        : isQueue ? <ApplicationQueue key={workspace.profileKey} jobs={state.feed.jobs} workspace={workspace} session={session} />
        : job ? <JobDetail job={job} workspace={workspace} session={session} /> : (
        <main id="main" className="shell state-page"><Notice title="This job is unavailable" icon={<BriefcaseBusiness size={23} />}>
          <a href="/jobs" className="primary-button">Browse jobs <ArrowRight size={17} aria-hidden="true" /></a>
        </Notice></main>
      )}
      <SiteFooter />
    </>
  );
}

const initialUrl = new URL(window.location.href);
if (initialUrl.pathname === '/' && Object.keys(defaultFilters).some((key) => initialUrl.searchParams.has(key))) {
  // Keep filtered links shared before the job board moved to /jobs working.
  initialUrl.pathname = '/jobs';
  window.history.replaceState(window.history.state, '', initialUrl);
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
