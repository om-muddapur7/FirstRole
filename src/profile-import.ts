import type { Profile } from './application-workspace';

const acceptedTypes = '.pdf,.docx,.txt';
const maxBytes = 8 * 1024 * 1024;
const sectionHeading = /^(?:education|academic background|experience|work experience|professional experience|summary|profile|about me|objective|skills|technical skills|projects|certifications|achievements|awards|interests|languages|contact|references)\s*:?$/i;

export { acceptedTypes as resumeFileTypes };
export class ResumeImportError extends Error {}

export function fillProfileBlanks(current: Profile, suggestions: Partial<Profile>): Profile {
  const next = { ...current };
  for (const key of Object.keys(suggestions) as (keyof Profile)[]) {
    const value = suggestions[key]?.trim();
    if (value && !current[key].trim()) next[key] = value;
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
const resumeLabel = /\b(?:r[eé]sum[eé]|cv)\b/i;
const urlText = /(?<![\w.@/-])(?:https?:\/\/[^\s<>()[\]{}|•]+|(?:[a-z0-9-]+\.)+(?:com|org|net|dev|app|tech|xyz|site|online|page|info|in|io|me|co|ai|uk|us|ca|au|de|fr)(?:\/[^\s<>()[\]{}|•]*)?(?![\w@.-]))/gi;
const adjacentLinkLabel = /\b((?:personal )?(?:portfolio|web\s?site|homepage|webpage|site)|(?:download )?(?:r[eé]sum[eé]|cv))\s*[:–—-]?\s*$/i;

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
  const sites = candidates.filter(({ parsed, label }) => !resumeLabel.test(label)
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
  const education = section(lines, /^(?:education|academic background)\s*:?$/i).slice(0, 4);
  const educationYears = new Set(education.join(' ').match(/\b(?:19|20)\d{2}\b/g) ?? []);
  const graduationYear = labelled(lines, /^(?:expected\s+)?graduation(?:\s+year)?\s*:?\s*(?:(?:[a-z]+)\s+)?((?:19|20)\d{2})\b/i)
    ?? (educationYears.size === 1 ? [...educationYears][0] : undefined);
  const summary = section(lines, /^(?:summary|profile|about me|objective)\s*:?$/i).join('\n');
  const experience = labelled(lines, /^(?:(?:work|professional|total)\s+)?experience\s*:\s*(.+)$/i)
    ?? section(lines, /^(?:(?:work|professional)\s+)?experience\s*:?$/i).slice(0, 3).join(' · ');

  const fields: Partial<Profile> = {
    firstName: firstName.slice(0, 254),
    lastName: lastName.join(' ').slice(0, 254),
    email: email?.slice(0, 254),
    phone: phone?.slice(0, 254),
    city: labelled(header, /^(?:city|location|based in)\s*:\s*(.+)$/i)?.slice(0, 254),
    education: education.join(' · ').slice(0, 254),
    graduationYear,
    experience: experience.slice(0, 254),
    ...profileLinks(links),
    summary: summary.slice(0, 2000),
  };
  return { fields, links: links.map(({ url }) => url) };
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
