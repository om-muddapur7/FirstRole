import { setTimeout as wait } from 'node:timers/promises';

const earlyTitle = /\b(?:interns?|internship|apprentice(?:ship)?|graduate|new grad|campus|early career|entry level|trainee|university talent)\b/i;
const juniorTitle = /\b(?:junior|associate|engineer i|engineer 1|developer i|developer 1|sde i|level 1|l1)\b/i;
const technicalTitle = /\b(?:software|engineer|developer|analytics|data|technical support|qa|quality assurance|design|systems|technology|its? support|cloud|it)\b/i;
const senior = /\b(?:senior|sr|lead|staff|principal|manager|director)\b/i;

function detailCandidate(title, employmentType = '') {
  return !senior.test(title) && (earlyTitle.test(title + ' ' + employmentType)
    || (juniorTitle.test(title) && technicalTitle.test(title)));
}

function readPages(request, signal, pause) {
  let requested = false;
  return async (url, { html = false } = {}) => {
    if (requested) await pause(1000);
    requested = true;
    const response = await request(url, {
      headers: { Accept: html ? 'text/html' : 'application/json' },
      signal: signal ?? AbortSignal.timeout(20_000),
      redirect: html ? 'manual' : 'error',
    });
    if (html && (response.status === 404 || response.status === 410)) return null;
    if (html && response.status >= 300 && response.status < 400) {
      const location = response.headers.get('Location');
      const destination = location ? new URL(location, url) : null;
      if (destination?.origin === new URL(url).origin && /\/careers\/jobsearch\/?$/i.test(destination.pathname)) return null;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return html ? response.text() : response.json();
  };
}

async function readAllPages(readPage, rowKey, totalKey) {
  const rows = [];
  const seen = new Set();
  let expected;
  do {
    const page = await readPage(rows.length);
    const batch = page?.[rowKey];
    const total = page?.[totalKey];
    if (!Array.isArray(batch) || !Number.isSafeInteger(total) || total < 0
        || (expected !== undefined && total !== expected) || rows.length + batch.length > total
        || (batch.length === 0 && rows.length < total)) {
      throw new Error('Incomplete career portal results.');
    }
    expected = total;
    for (const row of batch) {
      const key = row?.id ?? row?.id_icims ?? row?.externalPath;
      if (key === undefined || seen.has(key)) throw new Error('Career portal results changed during pagination.');
      seen.add(key);
    }
    rows.push(...batch);
  } while (rows.length < expected);
  return rows;
}

function experienceLabel(value) {
  return typeof value === 'string' ? value : value?.label ?? value?.name ?? '';
}

function normalizeCountry(country) {
  return /^(?:in|ind)$/i.test(country ?? '') ? 'India' : country;
}

async function amazonJobs(read) {
  const origin = 'https://www.amazon.jobs';
  const readPage = (offset) => {
    const params = new URLSearchParams({ country: 'IND', offset: String(offset), result_limit: '100' });
    for (const category of ['software-development', 'operations-it-support-engineering', 'data-science', 'design', 'machine-learning-science']) {
      params.append('category[]', category);
    }
    return read(`${origin}/en/search.json?${params}`);
  };
  const rows = await readAllPages(readPage, 'jobs', 'hits');
  return rows.map((row) => ({
    id: row.id_icims ?? row.id,
    title: row.title,
    url: typeof row.job_path === 'string' && row.job_path.startsWith('/en/jobs/')
      ? origin + row.job_path : undefined,
    location: [row.location ?? row.city, normalizeCountry(row.country_code ?? row.country)]
      .filter(Boolean).join(' / '),
    description: [row.description, 'Qualifications', row.basic_qualifications, 'Preferred qualifications', row.preferred_qualifications]
      .filter(Boolean).join('\n\n'),
    team: row.job_category,
    employmentType: row.is_intern ? 'Internship' : row.job_schedule_type,
    published: row.posted_date,
  }));
}

async function smartRecruitersJobs(boardId, read) {
  const base = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(boardId)}/postings`;
  const readPage = (offset) => read(`${base}?country=in&limit=100&offset=${offset}`);
  const rows = await readAllPages(readPage, 'content', 'totalFound');
  const jobs = [];
  for (const row of rows) {
    if (!detailCandidate(row.name, experienceLabel(row.experienceLevel))) continue;
    if (typeof row.id !== 'string' || !/^[\w-]+$/.test(row.id)) throw new Error('Missing posting ID.');
    const detail = await read(`${base}/${row.id}`);
    if (detail.active === false) continue;
    const place = detail.location ?? row.location;
    const sections = detail.jobAd?.sections;
    if (!sections) throw new Error('Missing posting details.');
    jobs.push({
      id: row.id,
      title: detail.name ?? row.name,
      url: detail.applyUrl ?? `https://jobs.smartrecruiters.com/${encodeURIComponent(boardId)}/${row.id}`,
      location: [place?.city, place?.region, normalizeCountry(place?.country)].filter(Boolean).join(', '),
      description: Object.values(sections).map(({ title, text }) => [title, text].filter(Boolean).join('\n')).join('\n\n'),
      team: experienceLabel(detail.department),
      employmentType: experienceLabel(detail.experienceLevel) || experienceLabel(detail.typeOfEmployment),
      remote: place?.remote,
      published: detail.releasedDate ?? row.releasedDate,
    });
  }
  return { rows, jobs };
}

function listLocations(places, primary) {
  const additional = places?.filter((place) => !place.hidden).map((place) => (
    [place.city, normalizeCountry(place.country ?? place.countryCode ?? place.country_code)].filter(Boolean).join(', ')
  )) ?? [];
  return [...new Set(additional.length ? additional : [primary])].filter(Boolean).join(' / ');
}

async function workableJobs(boardId, read) {
  const result = await read(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(boardId)}?details=true`);
  if (!Array.isArray(result.jobs)) throw new Error('Missing Workable postings.');
  const jobs = result.jobs.map((row) => ({
    id: row.shortcode,
    title: row.title,
    url: row.application_url ?? row.url,
    location: listLocations(row.locations, [row.city, normalizeCountry(row.country)].filter(Boolean).join(', ')),
    description: row.description,
    team: row.department,
    employmentType: row.employment_type,
    remote: row.telecommuting,
    published: row.published_on ?? row.created_at,
  }));
  return { rows: result.jobs, jobs };
}

async function recruiteeJobs(boardId, read) {
  const result = await read(`https://${boardId.toLowerCase()}.recruitee.com/api/offers/`);
  if (!Array.isArray(result.offers)) throw new Error('Missing Recruitee postings.');
  const jobs = result.offers.filter((row) => !row.close_at || !(Date.parse(row.close_at) < Date.now()))
    .map((row) => ({
      id: row.id,
      title: row.title,
      url: row.careers_apply_url ?? row.careers_url,
      location: listLocations(row.locations, row.location ?? normalizeCountry(row.country_code)),
      description: [row.description, row.requirements].filter(Boolean).join('\n\n'),
      team: row.department,
      employmentType: row.employment_type_code,
      remote: row.hybrid === true ? false : row.remote,
      published: row.published_at,
    }));
  return { rows: result.offers, jobs };
}

export const accenturePostingId = /^[A-Z]{4}-[A-Z\d-]+_en$/i;

function jobPostingFromHtml(html) {
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const value = JSON.parse(match[1]);
      const entries = value?.['@graph'] ?? [value].flat();
      const posting = entries.find((row) => [row?.['@type']].flat().includes('JobPosting'));
      if (posting) return posting;
    } catch {
      continue;
    }
  }
}

async function accentureJobs(id, read) {
  const url = `https://www.accenture.com/in-en/careers/jobdetails?id=${encodeURIComponent(id)}`;
  const html = await read(url, { html: true });
  if (!html) return [];
  const row = jobPostingFromHtml(html);
  if (!row) {
    if (/no longer available|job not found|position has been filled|job you are looking for is not available/i.test(html)) return [];
    throw new Error(`Missing job data on Accenture posting ${id}.`);
  }
  if (row.validThrough && Date.parse(row.validThrough) < Date.now()) return [];
  const locations = [row.jobLocation].flat().map((place) => {
    const address = place?.address;
    return [address?.addressLocality, normalizeCountry(address?.addressCountry)].filter(Boolean).join(', ');
  });
  const months = String(row.experienceRequirements?.monthsOfExperience ?? '').match(/^(\d+)(?:\s*-\s*\d+)?$/)?.[1];
  return [{
    id, url,
    title: row.title,
    location: [...new Set(locations)].filter(Boolean).join(' / '),
    description: [row.description, months === undefined ? '' : `Minimum ${months} months of experience.`].filter(Boolean).join('\n\n'),
    employmentType: [row.employmentType].flat().filter(Boolean).join(' '),
    remote: row.jobLocationType === 'TELECOMMUTE',
    published: row.datePosted,
  }];
}

export async function fetchCareerFeed(company, request, signal, pause = wait) {
  const read = readPages(request, signal, pause);
  if (company.platform === 'amazon') {
    const jobs = await amazonJobs(read);
    return { count: jobs.length, jobs };
  }
  if (company.platform === 'accenture') {
    const jobs = await accentureJobs(company.boardId, read);
    return { count: jobs.length, jobs };
  }
  const fetchJobs = { smartrecruiters: smartRecruitersJobs, workable: workableJobs, recruitee: recruiteeJobs }[company.platform];
  const { rows, jobs } = await fetchJobs(company.boardId, read);
  return { count: rows.length, jobs };
}
