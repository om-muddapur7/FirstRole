import type { CertificateEntry, ExperienceEntry, Profile, ProfileFieldKey } from './application-workspace';

const acceptedTypes = '.pdf,.docx,.txt';
const maxBytes = 8 * 1024 * 1024;
const sectionHeading = /^(?:education|academic background|experience|work experience|professional experience|summary|profile|about me|objective|skills|technical skills|projects|(?:(?:publications?|awards)\s*(?:&|and)\s*)?certifications|certificates|credentials|achievements|awards|interests|languages|contact|references)\s*:?$/i;

export { acceptedTypes as resumeFileTypes };
export class ResumeImportError extends Error {}

export function fillProfileBlanks(current: Profile, suggestions: Partial<Pick<Profile, ProfileFieldKey>>): Profile {
  const next = { ...current };
  for (const key of Object.keys(suggestions) as ProfileFieldKey[]) {
    const value = suggestions[key]?.trim();
    if (value && !current[key]?.trim()) next[key] = value;
  }
  return next;
}

function labelled(lines: string[], label: RegExp) {
  return lines.map((line) => line.match(label)?.[1]?.trim()).find(Boolean);
}

function section(lines: string[], title: RegExp) {
  const start = lines.findIndex((line) => title.test(line));
  if (start < 0) return [];
  const next = lines.slice(start + 1);
  const end = next.findIndex((line) => sectionHeading.test(line));
  return end < 0 ? next : next.slice(0, end);
}

type ResumeLink = { url: string; label: string };
const portfolioLabel = /\b(?:portfolio|(?:personal )?web\s?site|personal site|homepage|webpage)\b/i;
const credentialLabel = /\b(?:credential|verification)\b/i;
const resumeLabel = /\b(?:r[eé]sum[eé]|cv)\b/i;
const urlText = /(?<![\w.@/-])(?:https?:\/\/[^\s<>()[\]{}|•]+|(?:[a-z0-9-]+\.)+(?:com|org|net|dev|app|tech|xyz|site|online|page|info|in|io|me|co|ai|uk|us|ca|au|de|fr)(?:\/[^\s<>()[\]{}|•]*)?(?![\w@.-]))/gi;
const adjacentLinkLabel = /\b((?:personal )?(?:portfolio|web\s?site|homepage|webpage|site)|(?:download )?(?:r[eé]sum[eé]|cv)|(?:credential|verification)(?: (?:link|url))?)\s*[:–—-]?\s*$/i;

function resumeLinks(lines: string[], embedded: ResumeLink[]) {
  const urls = new Map<string, ResumeLink>();
  function add({ url, label }: ResumeLink) {
    if (/^[a-z][\w+.-]*:/i.test(url) && !/^https?:\/\//i.test(url)) return;
    const candidate = url.trim().replace(/[.,;:!?]+$/, '').replace(/^http:\/\//i, 'https://');
    try {
      const parsed = new URL(/^https:\/\//i.test(candidate) ? candidate : 'https://' + candidate);
      if (!parsed.hostname.includes('.') || parsed.username || parsed.password || parsed.href.length > 500) return;
      const previous = urls.get(parsed.href);
      urls.set(parsed.href, { url: parsed.href, label: [previous?.label, label].filter(Boolean).join(' ') });
    } catch { /* Invalid links cannot fill profile fields. */ }
  }
  for (const link of embedded) add(link);
  lines.forEach((line, index) => {
    for (const match of line.matchAll(urlText)) {
      const prefix = line.slice(0, match.index).split(/[|•]/).at(-1)?.trim() ?? '';
      const prior = lines[index - 1] ?? '';
      const label = prefix.match(adjacentLinkLabel)?.[1]
        ?? (/^(?:portfolio|website|resume|résumé|cv)\s*:?$/i.test(prior) ? prior : '');
      add({ url: match[0], label });
    }
  });
  return [...urls.values()].slice(0, 100);
}

function profileLinks(links: ResumeLink[]): Partial<Profile> {
  const candidates = links.map((link) => ({ ...link, parsed: new URL(link.url) }));
  const linkedIn = candidates.find(({ parsed }) => /(^|\.)linkedin\.com$/.test(parsed.hostname) && /^\/in\/[^/]+/.test(parsed.pathname));
  const gitHub = candidates.filter(({ parsed }) => /(^|\.)github\.com$/.test(parsed.hostname) && /^\/[^/]+/.test(parsed.pathname))
    .sort((a, b) => a.parsed.pathname.split('/').filter(Boolean).length - b.parsed.pathname.split('/').filter(Boolean).length)[0];
  const resumeLink = candidates.find(({ label }) => resumeLabel.test(label));
  const sites = candidates.filter(({ parsed, label }) => !resumeLabel.test(label) && !credentialLabel.test(label)
    && !/(^|\.)(?:linkedin\.com|github\.com|google\.com|dropbox\.com|onedrive\.live\.com|twitter\.com|x\.com|instagram\.com|leetcode\.com|hackerrank\.com)$/.test(parsed.hostname));
  const portfolio = sites.find(({ label }) => portfolioLabel.test(label))
    ?? sites.find(({ parsed }) => /\.(?:github\.io|vercel\.app|netlify\.app|pages\.dev|webflow\.io|framer\.website)$/.test(parsed.hostname))
    ?? (sites.length === 1 ? sites[0] : undefined);
  return {
    linkedIn: linkedIn ? linkedIn.parsed.origin + linkedIn.parsed.pathname : undefined,
    gitHub: gitHub ? gitHub.parsed.origin + '/' + gitHub.parsed.pathname.split('/')[1] : undefined,
    portfolio: portfolio?.url,
    resumeLink: resumeLink?.url,
  };
}

function resumeDate(value: string | undefined) {
  if (!value) return undefined;
  const match = value.match(/^((?:19|20)\d{2})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/);
  if (match) {
    if (!match[3]) return value;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : undefined;
  }
  const monthYear = value.match(/^([a-z]+)\.?\s+((?:19|20)\d{2})$/i);
  if (!monthYear) return undefined;
  const months = /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/i;
  if (!months.test(monthYear[1])) return undefined;
  const month = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(monthYear[1].slice(0, 3).toLowerCase()) + 1;
  return monthYear[2] + '-' + String(month).padStart(2, '0');
}

export function profileFromResume(text: string, embedded: ResumeLink[] = []) {
  const lines = text.replace(/\u0000/g, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const links = resumeLinks(lines, embedded);
  const header = lines.slice(0, 8);
  const explicitName = labelled(header, /^(?:full )?name\s*:\s*(.+)$/i);
  const likelyName = header.slice(0, 4).find((line) => line.length <= 70
    && /^[\p{L}\p{M}.'’\-]+(?:\s+[\p{L}\p{M}.'’\-]+){1,4}$/u.test(line)
    && !/\b(?:resume|résumé|curriculum|vitae|developer|engineer|designer|analyst|student|graduate|portfolio|contact)\b/i.test(line)
    && !sectionHeading.test(line));
  const [firstName, ...lastName] = (explicitName ?? likelyName ?? '').split(/\s+/);
  const email = text.match(/[\w.!#$%&'*+/=?^{}|~-]+@[\w-]+(?:\.[\w-]+)+/i)?.[0];
  const labelledPhone = labelled(header, /^(?:phone|mobile|tel(?:ephone)?)\s*:\s*([+\d().\s-]+)$/i);
  const phone = labelledPhone ?? header.join('\n').match(/(?<![\w./-])(?:\+91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?![\w./-])/u)?.[0];
  const education = section(lines, /^(?:education|academic background)\s*:?$/i);
  const educationYears = new Set(education.join(' ').match(/\b(?:19|20)\d{2}\b/g) ?? []);
  const degreeEntry = education.map((line) => {
    const entry = line.replace(/^[•▪●]\s*/, '').replace(/\s+(?:[A-Za-z]{3,9}\s+)?(?:19|20)\d{2}\b.*$/, '').trim();
    const match = entry.match(/^(B\.?\s?Tech|B\.?E\.?|B\.?Sc\.?|BCA|BBA|B\.?Com\.?|M\.?Tech|MCA|MBA|M\.?Sc\.?|Bachelor of [a-z ]+?|Master of [a-z ]+?|Diploma)(?:\s*(?:\bin\b\s*|[–—(]\s*)([^,|)]+)|(?=[,|]|$))/i);
    return match ? { match, line } : undefined;
  }).find(Boolean);
  const degreeYears = degreeEntry?.line.match(/\b(?:19|20)\d{2}\b/g);
  const graduationYear = labelled(lines, /^(?:expected\s+)?graduation(?:\s+year)?\s*:?\s*(?:(?:[a-z]+)\s+)?((?:19|20)\d{2})\b/i)
    ?? degreeYears?.at(-1)
    ?? (educationYears.size === 1 ? [...educationYears][0] : undefined);
  const summary = section(lines, /^(?:summary|profile|about me|objective)\s*:?$/i).join('\n');
  const experience = labelled(lines, /^(?:(?:work|professional|total)\s+)?experience\s*:\s*(.+)$/i)
    ?? section(lines, /^(?:(?:work|professional)\s+)?experience\s*:?$/i).slice(0, 3).join(' · ');

  const work = section(lines, /^(?:(?:work|professional)\s+)?experience\s*:?$/i);
  const certificates = section(lines, /^(?:(?:publications?|awards)\s*(?:&|and)\s*)?(?:certifications|certificates|credentials)\s*:?$/i);
  const certificateBullets = certificates.filter((line) => /^[•▪●]\s*/.test(line))
    .map((line) => line.replace(/^[•▪●]\s*/, ''))
    .filter((line) => !/^publications?\s*:/i.test(line));
  const primaryCertificate = certificateBullets[0]?.replace(/\s*\((?:19|20)\d{2}\)$/, '');
  const roleAtCompany = work.map((line) => line.match(/^(.+?)\s+at\s+(.+)$/i)).find(Boolean);
  const workRow = work.find((line) => !/^[•▪●]/.test(line) && line.includes('|'));
  const [rowCompany, rowRole, rowDates] = workRow?.split(/\s*\|\s*|\s{2,}/).filter(Boolean) ?? [];
  const [rowStart, rowEnd] = rowDates?.split(/\s+[–—-]\s+/) ?? [];
  const degreeLine = degreeEntry?.match;
  const institutionLine = education.flatMap((line) => line.split(/[,|]/))
    .map((part) => part.trim().split(/\s+[–—]\s+|\s{2,}/)[0])
    .find((part) => /\b(?:university|college|institute)\b/i.test(part));
  const credentialUrl = links.find(({ label }) => credentialLabel.test(label))?.url;

  const explicitSkills = section(lines, /^(?:technical )?skills\s*:?$/i).flatMap((line) =>
    line.replace(/^[•▪●]\s*/, '').replace(/^(?:languages|programming languages|frontend|backend|databases?|core cs|frameworks|tools|platforms|cloud|devops)\s*(?::\s*|\s{2,})/i, '')
      .split(/[,;]/).map((skill) => skill.trim()).filter(Boolean)
  );
  const knownSkills = text.match(/(?<![\w.])(?:TypeScript|JavaScript|Python|PostgreSQL|MongoDB|MySQL|Redis|React(?:\.js)?|Next\.js|Node\.js|Express\.js|Tailwind CSS|Docker|Kubernetes|Django|FastAPI|GitHub Actions|Playwright|Selenium|Power BI)(?![\w])/gi) ?? [];
  const skills = new Map<string, string>();
  for (const skill of [...explicitSkills, ...knownSkills]) {
    const key = skill.toLowerCase().replace(/^react\.js$/, 'react');
    if (!skills.has(key)) skills.set(key, skill);
  }

  const schoolPercentage = (level: RegExp) => {
    const match = education.find((line) => level.test(line))?.match(/\b(\d{1,3}(?:\.\d+)?)\s*%/);
    return match && Number(match[1]) <= 100 ? match[1] : undefined;
  };
  const cgpa = education.join(' ').match(/\bCGPA\s*:\s*(\d+(?:\.\d+)?)\s*\/\s*10\b/i)?.[1];

  const fields: Partial<Pick<Profile, ProfileFieldKey>> = {
    firstName: firstName.slice(0, 254),
    lastName: lastName.join(' ').slice(0, 254),
    email: email?.slice(0, 254),
    phone: phone?.slice(0, 254),
    city: labelled(header, /^(?:city|location|based in)\s*:\s*(.+)$/i)?.slice(0, 254),
    education: education.join(' · ').slice(0, 254),
    degree: (labelled(education, /^degree\s*:\s*(.+)$/i) ?? degreeLine?.[1])?.slice(0, 254),
    institution: (labelled(education, /^(?:institution|university|college|school)\s*:\s*(.+)$/i)
      ?? institutionLine)?.slice(0, 254),
    major: (labelled(education, /^(?:major(?: subject)?|speciali[sz]ation|branch)\s*:\s*(.+)$/i) ?? degreeLine?.[2])?.slice(0, 254),
    graduationYear,
    educationStartYear: degreeYears && degreeYears.length > 1 ? degreeYears[0] : undefined,
    tenthPercentage: schoolPercentage(/^(?:high school|class\s*10|10th|secondary school)\b/i),
    twelfthPercentage: schoolPercentage(/^(?:higher secondary|class\s*12|12th|senior secondary)\b/i),
    graduationCgpa: cgpa && Number(cgpa) <= 10 ? cgpa : undefined,
    experienceCompany: (labelled(work, /^(?:company|employer|organi[sz]ation)\s*:\s*(.+)$/i) ?? rowCompany ?? roleAtCompany?.[2])?.slice(0, 254),
    experienceRole: (labelled(work, /^(?:role|job title|position)\s*:\s*(.+)$/i) ?? rowRole?.replace(/\s+[–—-]\s+(?:remote|hybrid|on.site)$/i, '') ?? roleAtCompany?.[1])?.slice(0, 254),
    experienceStart: resumeDate(labelled(work, /^start(?: date)?\s*:\s*(.+)$/i) ?? rowStart),
    experienceEnd: resumeDate(labelled(work, /^end(?: date)?\s*:\s*(.+)$/i) ?? rowEnd),
    experienceDuration: (labelled(work, /^(?:duration|dates)\s*:\s*(.+)$/i) ?? rowDates)?.slice(0, 254),
    certificateName: (labelled(certificates, /^(?:name|certificate|certification)\s*:\s*(.+)$/i) ?? primaryCertificate)?.slice(0, 254),
    certificateIssuer: labelled(certificates, /^(?:issuer|issued by)\s*:\s*(.+)$/i)?.slice(0, 254),
    certificateDate: resumeDate(labelled(certificates, /^(?:issued|issue date|date)\s*:\s*(.+)$/i)),
    certificateUrl: credentialUrl,
    additionalCertificates: (certificateBullets.length ? certificateBullets.slice(1) : certificates).join('\n').slice(0, 2000),
    skills: [...skills.values()].join(', ').slice(0, 2000),
    experience: experience.slice(0, 254),
    ...profileLinks(links),
    summary: summary.slice(0, 2000),
  };
  const experiences: ExperienceEntry[] = [];
  for (const [index, line] of work.entries()) {
    if (/^[•▪●]/.test(line) || !line.includes('|')) continue;
    const [company, rawRole, duration = ''] = line.split(/\s*\|\s*|\s{2,}/).filter(Boolean);
    if (!company || !rawRole) continue;
    const [start, end] = duration.split(/\s+[–—-]\s+/);
    const next = work.findIndex((entry, position) => position > index && !/^[•▪●]/.test(entry) && entry.includes('|'));
    experiences.push({
      company, role: rawRole.replace(/\s+[–—-]\s+(?:remote|hybrid|on.site)$/i, ''),
      start: resumeDate(start) ?? '', end: resumeDate(end) ?? '', duration,
      details: work.slice(index + 1, next < 0 ? undefined : next).join('\n').slice(0, 2000),
    });
  }
  if (!experiences.length && (fields.experienceCompany || fields.experienceRole || fields.experience)) {
    experiences.push({ company: fields.experienceCompany ?? '', role: fields.experienceRole ?? '',
      start: fields.experienceStart ?? '', end: fields.experienceEnd ?? '', duration: fields.experienceDuration ?? '',
      details: fields.experience ?? '' });
  }
  const certificateEntries: CertificateEntry[] = certificateBullets.map((line) => {
    const printed = line.replace(/\s*\((?:19|20)\d{2}\)$/, '');
    const [name, issuer = ''] = printed.split(/\s+[–—]\s+/, 2);
    return { name, issuer, date: '', url: '' };
  });
  if (certificateEntries.length === 1) certificateEntries[0].url = credentialUrl ?? '';
  if (!certificateEntries.length && fields.certificateName) {
    certificateEntries.push({ name: fields.certificateName, issuer: fields.certificateIssuer ?? '',
      date: fields.certificateDate ?? '', url: fields.certificateUrl ?? '' });
  }
  return { fields, experiences, certificates: certificateEntries, links: links.map(({ url }) => url) };
}

export async function readResume(file: File) {
  if (file.size > maxBytes) throw new ResumeImportError('Choose a résumé no larger than 8 MB.');
  let text: string;
  let embedded: ResumeLink[] = [];
  switch (file.name.toLowerCase().split('.').at(-1)) {
    case 'txt':
      text = await file.text();
      break;
    case 'docx': {
      const { convertToHtml, extractRawText, images } = await import('mammoth');
      const input = { arrayBuffer: await file.arrayBuffer() };
      const [raw, html] = await Promise.all([
        extractRawText(input),
        convertToHtml(input, { convertImage: images.imgElement(async () => ({ src: '' })) }),
      ]);
      text = raw.value;
      const template = document.createElement('template');
      template.innerHTML = html.value;
      embedded = [...template.content.querySelectorAll('a[href]')].map((link) => ({
        url: link.getAttribute('href') ?? '', label: link.textContent?.trim() ?? '',
      }));
      break;
    }
    case 'pdf': {
      const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
        import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      GlobalWorkerOptions.workerSrc = workerUrl;
      const task = getDocument({ data: await file.arrayBuffer() });
      try {
        const pdf = await task.promise;
        const pages: string[] = [];
        for (let number = 1; number <= Math.min(pdf.numPages, 12); number += 1) {
          const page = await pdf.getPage(number);
          const [content, annotations] = await Promise.all([page.getTextContent(), page.getAnnotations()]);
          pages.push(content.items.map((item) => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join(''));
          for (const { url, unsafeUrl, contentsObj, rect } of annotations) {
            const link = url ?? unsafeUrl;
            if (typeof link !== 'string') continue;
            const [left, bottom, right, top] = Array.isArray(rect) ? rect : [];
            const label = typeof contentsObj?.str === 'string' && contentsObj.str ? contentsObj.str : content.items
              .flatMap((item) => {
                if (!('str' in item)) return [];
                const [, , , , x, y] = item.transform;
                return x >= left - 3 && x < right && y >= bottom - 3 && y <= top ? [item.str] : [];
              }).join(' ');
            embedded.push({ url: link, label });
          }
        }
        text = pages.join('\n');
      } finally {
        await task.destroy();
      }
      break;
    }
    default:
      throw new ResumeImportError('Choose a PDF, DOCX, or TXT résumé.');
  }
  return profileFromResume(text.slice(0, 80_000), embedded);
}
