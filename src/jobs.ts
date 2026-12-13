export const categoryLabels = {
  frontend: 'Frontend',
  backend: 'Backend',
  'full stack': 'Full stack',
  mobile: 'Mobile',
  data: 'Data',
  QA: 'QA',
  DevOps: 'DevOps',
  design: 'Design',
  support: 'Support',
  internship: 'Internship',
} as const;

type Category = keyof typeof categoryLabels;

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  category: Category;
  description: string;
  skills: string[];
  applyUrl: string;
  publishedAt: string | null;
  firstSeen: string;
  lastSeen: string;
  filterReason: string;
  status: 'approved';
}

export interface Feed {
  updatedAt: string | null;
  jobs: Job[];
}

export const defaultFilters = { q: '', category: '', location: '', mode: '', date: '' };
export type Filters = typeof defaultFilters;

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
});
const refreshFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  timeZone: 'Asia/Kolkata', timeZoneName: 'short',
});

export function formatDate(date: string) {
  return dateFormat.format(new Date(date));
}

export function formatRefresh(date: string) {
  return refreshFormat.format(new Date(date));
}

export function postingDate(job: Job) {
  return job.publishedAt ?? job.firstSeen;
}

export function locationParts(location: string) {
  const parts = location.split(/\s+\/\s+|\s*;\s*/).map((part) => part.trim().replace(/,\s*India$/i, ''))
    .map((part) => part.replace(/^Bangalore\b/i, 'Bengaluru').replace(/^Gurgaon\b/i, 'Gurugram'))
    .filter(Boolean);
  const withoutCountry = parts.filter((part) => part !== 'India');
  return withoutCountry.length > 0 ? withoutCountry : parts;
}

export function filterJobs(jobs: Job[], filters: Filters, today = Date.now()) {
  const words = filters.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const cutoff = filters.date ? today - Number(filters.date) * 86_400_000 : -Infinity;
  return jobs.filter((job) => {
    const searchable = [job.title, job.company, job.location, categoryLabels[job.category], ...job.skills]
      .join(' ').toLowerCase();
    return words.every((word) => searchable.includes(word))
      && (!filters.category || job.category === filters.category)
      && (!filters.location || locationParts(job.location).includes(filters.location))
      && (!filters.mode || job.remote === (filters.mode === 'remote'))
      && Date.parse(postingDate(job)) >= cutoff;
  }).sort((a, b) => Date.parse(postingDate(b)) - Date.parse(postingDate(a)) || a.title.localeCompare(b.title));
}

export function readFilters(locations: string[]): Filters {
  const query = new URLSearchParams(window.location.search);
  const getOption = (key: keyof Filters, values: string[]) => {
    const value = query.get(key) ?? '';
    return values.includes(value) ? value : '';
  };
  return {
    q: query.get('q') ?? '',
    category: getOption('category', Object.keys(categoryLabels)),
    location: getOption('location', locations),
    mode: getOption('mode', ['remote', 'local']),
    date: getOption('date', ['7', '14', '30']),
  };
}

export function filterQuery(filters: Filters) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '')).toString();
  return query ? `?${query}` : '';
}

export function jobPath(job: Job) {
  return '/jobs/' + encodeURIComponent(job.id);
}

export function findJob(jobs: Job[], path: string) {
  const match = /^\/jobs\/([^/]+)\/?$/.exec(path);
  if (!match) return undefined;
  try {
    const id = decodeURIComponent(match[1]);
    return jobs.find((job) => job.id === id);
  } catch {
    return undefined;
  }
}
