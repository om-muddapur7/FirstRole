const india = /\b(?:india|bharat|bengaluru|bangalore|hyderabad|chennai|mumbai|pune|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|kochi|jaipur|chandigarh|indore|coimbatore|thane|trivandrum|thiruvananthapuram|nagpur|bhubaneswar|vadodara|surat|lucknow|mysuru|mysore|karnataka|telangana|maharashtra|kerala|tamil nadu|uttar pradesh|gujarat|haryana|rajasthan|west bengal)\b/i;
const broadRemote = /\b(?:remote|anywhere|worldwide|global|international|apac|asia(?:[- ]pacific)?|emea)\b/i;
const seniorTitle = /\b(?:senior|sr|lead|staff|principal|manager)\b/i;
const internship = /\b(?:interns?|internship|apprentice(?:ship)?)\b/i;
const graduateTitle = /\b(?:graduate(?: [\w-]+){0,3} (?:engineer|developer|analyst|trainee|designer|programme?|role)|(?:new|university|campus) grad(?:uate)?s?|new college graduate)\b/i;
const fresherText = /\b(?:we welcome (?:recent )?grad(?:uate)?s?|(?:new|recent|fresh)[- ](?:(?:college|university)[- ])?grad(?:uate)?s?|graduates (?:can|may|are welcome to|are encouraged to) apply|freshers?|no (?:prior )?(?:(?:work|professional) )?experience (?:is )?required)\b/i;
const yearCounts = /\b(\d+(?:\.\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten))?\s*(\+)?\s*[- ]?\s*(years?|yrs?|months?|mos?)\b/gi;
const numbers = 'zero one two three four five six seven eight nine ten'.split(' ');

const categories = [
  ['frontend', /\b(?:front[- ]?end|react developer|ui engineer)\b/i],
  ['backend', /\b(?:back[- ]?end|server[- ]side|api engineer)\b/i],
  ['full stack', /\bfull[- ]?stack\b/i],
  ['mobile', /\b(?:android|ios|mobile|flutter|react native)\b/i],
  ['data', /\b(?:data engineer(?:ing)?|data scien(?:ce|tist)|data analys(?:t|is)|(?:ml|ai) data associate|analytics engineer|business intelligence|machine learning|ml engineer|ai (?:software )?engineer)\b/i],
  ['QA', /\b(?:qa|quality assurance|sdet|(?:software )?test engineer|software tester)\b/i],
  ['DevOps', /\b(?:devops|sre|site reliability|cloud engineer|infrastructure engineer|platform engineer)\b/i],
  ['design', /\b(?:ui|ux|product design|user research|interaction design|graphic design)\b/i],
  ['support', /\b(?:technical support|tech support|support engineer|it (?:support|customer service|service management)|customer support|product support|application support|cloud support|support analyst|help desk|service desk|network (?:& svcs |service )?operations?)\b/i],
];
const techIntern = /\b(?:software|engineering|developer|comput(?:er|ing)|technical|cybersecurity|security consultant|information technology|it (?:operations|intern|trainee|apprentice)|data|analytics|robotics|quality assurance|devops|design|support|ai)\b/i;
const softwareRole = /\b(?:software(?: development)? (?:engineer|developer)|sde|web developer)\b/i;
const thirdParty = /\b(?:this (?:role|job|position) is (?:for|with) (?:one of )?our clients?|hiring on behalf of (?:one of )?(?:a|our) clients?)\b/i;
const nonTechnicalIntern = /\b(?:hr|human\s+resources|talent\s+acquisition|recruitment|recruiter|people\s+operations|marketing|finance|sales|inventory\s+management|operations\s+management|trainer)\b/i;
const skills = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'Go', 'Rust', 'Ruby', 'PHP',
  'C++', 'C#', '.NET', 'Kotlin', 'Swift', 'SQL', 'HTML', 'CSS', 'React',
  'React Native', 'Angular', 'Vue', 'Node.js', 'Next.js', 'Express', 'Django',
  'FastAPI', 'Spring Boot', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis',
  'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'Git',
  'GitHub Actions', 'Linux', 'REST', 'GraphQL', 'Selenium', 'Playwright',
  'Cypress', 'Jest', 'Figma', 'Excel', 'Pandas', 'PyTorch', 'TensorFlow',
].map((skill) => [
  skill,
  new RegExp('(?<![\\w.+#])' + skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w+#])', skill === 'Go' ? '' : 'i'),
]);

export function extractSkills(text) {
  return skills.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}

function countYears(value, unit) {
  const count = numbers.includes(value.toLowerCase()) ? numbers.indexOf(value.toLowerCase()) : Number(value);
  return /^m/i.test(unit) ? count / 12 : count;
}

function experienceEvidence(text) {
  const evidence = [];
  let preferredSection = false;
  for (const line of text.split(/\n|(?<=[.!?])\s+(?=[A-Z])/)) {
    if (/^\s*(?:preferred (?:qualifications|skills)|nice[- ]to[- ]haves?|bonus(?: points)?|desirable(?: skills)?)\s*:?\s*$/i.test(line)) preferredSection = true;
    if (/^\s*(?:requirements|required (?:qualifications|skills)|(?:minimum |basic )?qualifications|responsibilities|benefits|what (?:you|we) (?:need|offer))\s*:?\s*$/i.test(line)) preferredSection = false;
    const labeledYears = /\b(?:years? of (?:relevant |work |professional )?experience|experience in years)\s*:\s*(\d+(?:\.\d+)?)/i.exec(line);
    if (labeledYears && !preferredSection) evidence.push(Number(labeledYears[1]));
    const counts = [...line.matchAll(yearCounts)];
    for (const [index, match] of counts.entries()) {
      const [, start, end, plus, unit] = match;
      const before = line.slice(counts[index - 1]?.index ?? 0, match.index);
      const after = line.slice(match.index + match[0].length, counts[index + 1]?.index);
      const near = before.split(/[,;!?]/).at(-1) + match[0] + after.split(/[,;!?]/)[0];
      const requirements = /\b(?:experience|expertise|proficiency|minimum|at least|must have|required)\b/i;
      const workDuration = /^\s+(?:of\s+)?(?:hands[- ]on\s+)?(?:working|building|developing|programming|designing|testing|managing|using)\b/i;
      if ((!requirements.test(near) && !workDuration.test(after)) || /^\s+(?:ago|old|remaining|in business)\b/i.test(after)) continue;
      const explicitlyRequired = /\b(?:required|must have|minimum|at least)\b/i.test(near);
      if (!explicitlyRequired && (preferredSection || /\b(?:preferred|nice[- ]to[- ]have|a plus|bonus|optional|desirable)\b/i.test(near))) continue;
      const hasCeiling = !end && !plus && /\b(?:up to|at most|max(?:imum)?)\s*$/i.test(before);
      evidence.push(hasCeiling ? 0 : countYears(start, unit));
    }
  }
  return evidence;
}

function assessLocation(job) {
  const location = job.location;
  const description = job.description;
  if (job.remote && /\b(?:excluding|except|outside)\s+India\b|\bIndia(?:-based)?\s+(?:applicants|candidates)\s+(?:are\s+)?(?:ineligible|excluded|not eligible)\b/i.test(location + '\n' + description)) {
    return { status: 'rejected', reason: 'The posting excludes applicants based in India.' };
  }
  if (india.test(location)) {
    return { status: 'approved', reason: job.remote ? 'Remote role lists an Indian location.' : 'The posting lists an Indian location.' };
  }
  if (!job.remote) {
    if (!location || /^(?:unknown|various|multiple|flexible|not specified|tbd|n\/?a|[-–])$/i.test(location) || broadRemote.test(location)) {
      return { status: 'review', reason: 'The job location needs confirmation.' };
    }
    return { status: 'rejected', reason: 'The posting lists a location outside India.' };
  }
  const eligibility = /\b(?:(?:remote|based|located|hire|hiring|work from)\s+(?:in\s+|from\s+)?(?:anywhere in\s+)?India|(?:applicants|candidates)\s+(?:based\s+)?(?:in|from)\s+India|India[- ]based (?:applicants|candidates)|(?:hiring|open to (?:candidates|applicants))\s+(?:globally|worldwide|from anywhere))\b/i;
  if (location && !broadRemote.test(location)) {
    return { status: 'rejected', reason: 'The remote posting lists a location outside India.' };
  }
  if (/\b(?:remote\s*[-–—,:()]?\s*(?:us|u\.?s\.?a\.?|united states|uk|united kingdom|canada|europe|australia)|(?:us|uk|united states|canada|united kingdom|europe|australia)\s+only)\b/i.test(location)) {
    return { status: 'rejected', reason: 'The remote posting is restricted to another region.' };
  }
  if (eligibility.test(description) || /^(?:remote\s*[-,:()]?\s*)?(?:anywhere(?: in the world)?|worldwide|global)(?:\s*\)?\s*remote|\s*\))?$/i.test(location)) {
    return { status: 'approved', reason: 'The remote posting explicitly includes India or worldwide applicants.' };
  }
  return { status: 'review', reason: 'The remote posting does not confirm India eligibility.' };
}

export function filterJob(job) {
  const reject = (reason) => ({ status: 'rejected', reason });
  const review = (reason) => ({ status: 'review', reason });
  if (seniorTitle.test(job.title)) return reject('The title contains a seniority term.');
  if (thirdParty.test(job.description)) return reject('The post advertises a position with another employer.');
  const minimums = experienceEvidence(job.title + '\n' + job.description);
  if (minimums.some((years) => years >= 2)) return reject('The posting requires at least two years of experience.');
  if (/\b(?:freshers?|new graduates)\s+(?:are\s+)?(?:not eligible|should not apply|will not be considered)\b/i.test(job.description)) {
    return reject('The employer explicitly excludes freshers.');
  }
  if (/\bwalk[ -]?in\s+(?:drive|interview)\b/i.test(job.title) && !upcomingWalkIn(job)) {
    return review('The walk-in event needs a current date.');
  }
  const location = assessLocation(job);
  if (location.status !== 'approved') return location;

  const isIntern = internship.test(job.title) || internship.test(job.employmentType ?? '');
  const categoryFrom = (text) => categories.find(([, pattern]) => pattern.test(text))?.[0];
  if (isIntern && nonTechnicalIntern.test(job.title) && !categoryFrom(job.title)) {
    return review('The internship does not clearly match a FirstRole category.');
  }
  const techCategory = categoryFrom(job.title) ?? categoryFrom(job.team ?? '')
    ?? (softwareRole.test(job.title) ? softwareCategory(job.description) : undefined);
  const category = isIntern && (techCategory || techIntern.test(job.title + ' ' + job.team))
    ? 'internship'
    : techCategory;
  if (!category) return review('The job does not clearly match a FirstRole category.');
  if (!job.description.trim()) return review('The posting has no description to check for experience requirements.');
  if (minimums.some((years) => years > 1)) return review('The posting mentions a minimum above one year.');
  const experience = isIntern ? 'The employer labels this an internship or apprenticeship.'
    : minimums.length ? 'The stated minimum is zero to one year of experience.'
    : graduateTitle.test(job.title) || fresherText.test(job.title + '\n' + job.description) ? 'The posting explicitly welcomes freshers or graduates.'
    : null;
  if (!experience) return review('The posting does not clearly confirm fresher eligibility.');
  return { status: 'approved', category, reason: location.reason + ' ' + experience };
}

function upcomingWalkIn(job) {
  const postedYear = job.publishedAt ? new Date(job.publishedAt).getUTCFullYear() : new Date().getUTCFullYear();
  const namedDate = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s*,?\s*(20\d{2}))?\b/gi;
  const text = job.title + '\n' + job.description;
  const dateText = text.split(/\n/).filter((line) => /walk[ -]?in|interview|event date|^\s*date\b/i.test(line)).join('\n');
  return [...dateText.matchAll(namedDate)].some(([, day, month, year]) =>
    Date.parse(`${day} ${month} ${year ?? postedYear} 23:59:59 GMT+0530`) >= Date.now());
}

function softwareCategory(description) {
  const frontend = /\b(?:front[- ]?end|user interfaces|ui components|html(?:5)?\b.{0,20}\bcss)\b/i.test(description);
  const backend = /\b(?:back[- ]?end|server[- ]side|REST APIs|microservices)\b/i.test(description);
  if (/\bfull[- ]?stack\b/i.test(description) || (frontend && backend)) return 'full stack';
  if (frontend) return 'frontend';
  if (backend) return 'backend';
}
