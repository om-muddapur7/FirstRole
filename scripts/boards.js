import { extractSkills } from './filter.js';
import { accenturePostingId, fetchCareerFeed } from './career-feeds.js';

const endpoints = {
  greenhouse: (id) => `https://boards-api.greenhouse.io/v1/boards/${id}/jobs?content=true`,
  lever: (id) => `https://api.lever.co/v0/postings/${id}?mode=json`,
  ashby: (id) => `https://api.ashbyhq.com/posting-api/job-board/${id}`,
};
const careerPlatforms = new Set(['amazon', 'smartrecruiters', 'workable', 'recruitee', 'accenture']);

export function boardKey(company) {
  return `${company.platform}:${company.boardId.toLowerCase()}`;
}

export function validateCompanies(companies) {
  if (!Array.isArray(companies) || !companies.length) throw new Error('companies.json needs at least one board.');
  const seen = new Set();
  for (const company of companies) {
    if (!company || typeof company.name !== 'string' || !company.name.trim()
        || (!Object.hasOwn(endpoints, company.platform) && !careerPlatforms.has(company.platform))
        || typeof company.boardId !== 'string'
        || !/^[a-z0-9][a-z0-9_-]*$/i.test(company.boardId)) {
      throw new Error('Each company needs a name, a supported platform and a board ID.');
    }
    const key = boardKey(company);
    if (seen.has(key)) throw new Error(`Duplicate board in companies.json: ${key}`);
    seen.add(key);
    if (company.platform === 'accenture' && !accenturePostingId.test(company.boardId)) {
      throw new Error('An Accenture source needs an exact posting ID from its careers portal.');
    }
  }
  return companies;
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’' };
function decodeEntities(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (full, code) => {
    if (code[0] !== '#') return entities[code.toLowerCase()] ?? full;
    const value = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : full;
  });
}

function htmlToText(html) {
  const markup = /&lt;\/?(?:p|div|li|ul|br|h[1-6]|strong|span)\b/i.test(html) ? decodeEntities(html) : html;
  return decodeEntities(markup
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(?:p|div|li|br|h[1-6]|tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ''));
}

function normalizeText(text) {
  return text.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function combine(values) {
  return [...new Set(values.flat().filter((value) => typeof value === 'string').map((value) => value.trim()).filter(Boolean))].join(' / ');
}

function fieldsFor(row, platform) {
  if (careerPlatforms.has(platform)) {
    return { ...row, description: typeof row.description === 'string' ? htmlToText(row.description) : '' };
  }
  switch (platform) {
    case 'greenhouse':
      return {
        title: row.title, url: row.absolute_url, location: row.location?.name,
        description: typeof row.content === 'string' ? htmlToText(row.content) : '',
        team: combine([row.departments?.map(({ name }) => name) ?? []]),
        workplace: row.workplace_type,
        published: row.first_published,
      };
    case 'lever':
      return {
        title: row.text, url: row.applyUrl ?? row.hostedUrl,
        location: combine([row.categories?.allLocations ?? [], row.categories?.location,
          row.country?.toUpperCase() === 'IN' ? 'India' : undefined]),
        description: [
          row.descriptionPlain ?? htmlToText(row.description ?? ''),
          ...(row.lists ?? []).map(({ text, content }) => [htmlToText(text ?? ''), htmlToText(content ?? '')].join('\n')),
          row.additionalPlain ?? htmlToText(row.additional ?? ''),
        ].join('\n\n'),
        team: combine([row.categories?.team, row.categories?.department]),
        employmentType: row.categories?.commitment, workplace: row.workplaceType,
      };
    case 'ashby':
      return {
        title: row.title, url: row.applyUrl ?? row.jobUrl,
        location: combine([row.location, row.address?.postalAddress?.addressCountry,
          (row.secondaryLocations ?? []).flatMap((item) => [item.location, item.address?.postalAddress?.addressCountry])]),
        description: row.descriptionPlain ?? htmlToText(row.descriptionHtml ?? ''),
        team: combine([row.team, row.department]), employmentType: row.employmentType,
        workplace: row.workplaceType, remote: row.isRemote, published: row.publishedAt,
      };
  }
}

function normalizeRow(row, company) {
  if (!row || typeof row !== 'object' || Array.isArray(row)
      || !['number', 'string'].includes(typeof row.id) || !String(row.id).trim()) {
    throw new Error('Posting has no source ID.');
  }
  const fields = fieldsFor(row, company.platform);
  if (typeof fields.title !== 'string' || !fields.title.trim() || typeof fields.url !== 'string') {
    throw new Error('Posting has no title or application URL.');
  }
  const applyUrl = new URL(fields.url);
  if (applyUrl.protocol !== 'https:' || applyUrl.username || applyUrl.password) {
    throw new Error('Posting has an invalid application URL.');
  }
  const source = boardKey(company);
  const location = fields.location?.trim() ?? '';
  const description = normalizeText(fields.description);
  const workplace = fields.workplace?.toLowerCase();
  const remote = workplace === 'remote'
    || (!workplace && (fields.remote === true || /\bremote\b/i.test(location)
      || /\b(?:this (?:is a|(?:role|position|job) is) (?:fully )?remote|(?:workplace type|work mode)\s*:\s*remote)\b/i.test(description)));
  return {
    id: `${source}:${row.id}`,
    source,
    title: fields.title.trim(),
    company: company.name,
    location,
    remote,
    description,
    skills: extractSkills(fields.title + '\n' + description),
    applyUrl: applyUrl.href,
    publishedAt: fields.published && Number.isFinite(Date.parse(fields.published))
      ? new Date(fields.published).toISOString() : null,
    team: fields.team ?? '',
    employmentType: fields.employmentType ?? '',
  };
}

export function normalizeBoard(payload, company) {
  const rows = company.platform === 'lever' ? payload : payload?.jobs;
  if (!Array.isArray(rows)) throw new Error('Unexpected response: expected a postings array.');
  if (company.platform === 'greenhouse' && Number.isInteger(payload.meta?.total) && payload.meta.total !== rows.length) {
    throw new Error('Incomplete board response.');
  }
  return {
    count: rows.length,
    jobs: rows.filter((row) => company.platform !== 'ashby' || row?.isListed !== false)
      .map((row) => normalizeRow(row, company)),
  };
}

export async function fetchBoard(company, request, signal, pause) {
  if (careerPlatforms.has(company.platform)) {
    const { count, jobs } = await fetchCareerFeed(company, request, signal, pause);
    return { count, jobs: jobs.map((job) => normalizeRow(job, company)) };
  }
  const url = endpoints[company.platform](encodeURIComponent(company.boardId));
  const response = await request(url, {
    signal: signal ?? AbortSignal.timeout(20_000), redirect: 'error', headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return normalizeBoard(await response.json(), company);
}

export function canonicalApplyUrl(value) {
  const url = new URL(value);
  url.hash = '';
  for (const name of [...url.searchParams.keys()]) {
    if (/^utm_|^(?:source|ref|gh_src|lever-source|lever-origin)$/i.test(name)) url.searchParams.delete(name);
  }
  url.searchParams.sort();
  url.pathname = url.pathname.replace(/\/+$/, '') || '/';
  return url.href;
}
