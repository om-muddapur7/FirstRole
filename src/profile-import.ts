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

function profileUrl(text: string, domain: string, path: string) {
  const urls = text.match(/(?<![\w.@/-])(?:https?:\/\/)?(?:[\w-]+\.)?(?:linkedin\.com|github\.com)\/[^\s<>()]+/gi) ?? [];
  for (const item of urls) {
    const candidate = item.replace(/[.,;:]+$/, '').replace(/^http:\/\//i, 'https://');
    const url = new URL(/^https:\/\//i.test(candidate) ? candidate : 'https://' + candidate);
    if ((url.hostname === domain || url.hostname.endsWith('.' + domain)) && url.pathname.startsWith(path)
        && url.pathname.length > path.length && url.href.length <= 500) return url.origin + url.pathname;
  }
  return undefined;
}

export function profileFromResume(text: string): Partial<Profile> {
  const lines = text.replace(/\u0000/g, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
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
  const portfolio = labelled(lines, /^(?:portfolio|website)\s*:\s*(https:\/\/[^\s]+)$/i);
  const summary = section(lines, /^(?:summary|profile|about me|objective)\s*:?$/i).join('\n');
  const experience = labelled(lines, /^(?:(?:work|professional|total)\s+)?experience\s*:\s*(.+)$/i)
    ?? section(lines, /^(?:(?:work|professional)\s+)?experience\s*:?$/i).slice(0, 3).join(' · ');

  return {
    firstName: firstName.slice(0, 254),
    lastName: lastName.join(' ').slice(0, 254),
    email: email?.slice(0, 254),
    phone: phone?.slice(0, 254),
    city: labelled(header, /^(?:city|location|based in)\s*:\s*(.+)$/i)?.slice(0, 254),
    education: education.join(' · ').slice(0, 254),
    graduationYear,
    experience: experience.slice(0, 254),
    linkedIn: profileUrl(text, 'linkedin.com', '/in/'),
    gitHub: profileUrl(text, 'github.com', '/'),
    portfolio: portfolio?.slice(0, 500),
    summary: summary.slice(0, 2000),
  };
}

export async function readResume(file: File): Promise<Partial<Profile>> {
  if (file.size > maxBytes) throw new ResumeImportError('Choose a résumé no larger than 8 MB.');
  let text: string;
  switch (file.name.toLowerCase().split('.').at(-1)) {
    case 'txt':
      text = await file.text();
      break;
    case 'docx': {
      const { extractRawText } = await import('mammoth');
      text = (await extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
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
          const content = await page.getTextContent();
          pages.push(content.items.map((item) => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join(''));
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
  if (!text.trim()) throw new ResumeImportError('No selectable text was found. Try a text-based résumé or fill in the form.');
  return profileFromResume(text.slice(0, 80_000));
}
