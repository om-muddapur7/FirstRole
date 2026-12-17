export async function completeForm(expectedUrl, profile, resume, submit = false, answers = {}) {
  if (location.href !== expectedUrl) return 'Review redirected page';
  const fields = {
    fullName: ['full name', 'name', '_systemfield_name'],
    degree: ['degree'], institution: ['school', 'college', 'university'],
    firstName: ['given-name', 'first name', 'first_name'],
    lastName: ['family-name', 'last name', 'last_name'],
    email: ['email', 'email address', '_systemfield_email'],
    phone: ['_systemfield_phone', 'tel', 'phone', 'phone number', 'telephone'],
    linkedIn: ['linkedin', 'linkedin profile', 'linkedin url', 'linkedin profile url'],
    gitHub: ['github', 'github profile', 'github url', 'github profile url'],
    portfolio: ['website', 'portfolio', 'portfolio url', 'personal website'],
    city: ['home location'],
    major: ['branch', 'major', 'field of study'],
    educationStartYear: ['start date year', 'start-year--0'],
    graduationYear: ['end date year', 'end-year--0', 'graduation year'],
    tenthPercentage: ['10th percentage (enter as a number of 0-100 without % sign)'],
    twelfthPercentage: ['12th percentage (enter as a number of 0-100 without % sign)'],
    graduationCgpa: ['graduation cgpa ( on scale of 1-10)', 'graduation cgpa (on scale of 1-10)'],
  };
  const normalize = (value) => value.trim().toLowerCase().replace(/\s*[*✱]\s*$/, '').replace(/\s+/g, ' ');
  function fieldName(input) {
    const labels = [...(input.labels ?? [])].map((label) => label.textContent);
    const names = [input.id, input.name, input.autocomplete, input.getAttribute('aria-label'), ...labels]
      .filter(Boolean).map(normalize);
    return Object.keys(fields).find((key) => fields[key].some((alias) => names.includes(alias)));
  }
  function questionFor(input) {
    const label = (input.labels?.[0]?.textContent || input.getAttribute('aria-label') || '')
      .trim().replace(/\s*[*✱]\s*$/, '').trim();
    if (!label || input.getAttribute('role') === 'combobox' ||
        !['text', 'email', 'tel', 'number', 'textarea', 'url', 'select-one'].includes(input.type)) return;
    const choices = input.type === 'select-one'
      ? [...input.options].filter((option) => option.value && !option.disabled).map((option) => option.textContent.trim())
      : undefined;
    if (choices && (!choices.length || choices.length > 100 || new Set(choices).size !== choices.length)) return;
    return {
      key: JSON.stringify([input.type, normalize(label), choices?.map(normalize).sort() ?? []]),
      label, type: input.type, choices, maxLength: input.maxLength > 0 ? input.maxLength : undefined,
      profileField: fieldName(input),
    };
  }

  const forms = [...document.forms].filter((form) => {
    const names = [...form.querySelectorAll('input')].map(fieldName);
    return names.includes('email') && (names.includes('fullName') || (names.includes('firstName') && names.includes('lastName')));
  });
  if (forms.length !== 1) return null;

  const form = forms[0];
  const button = [...form.querySelectorAll('button, input[type=submit]')].filter((item) =>
    item.getClientRects().length && /^submit (?:my )?application$/.test(normalize(item.textContent || item.value || '')));
  if (button.length !== 1 || new URL(form.action).origin !== location.origin) return 'Review employer form';
  const inputs = [...form.querySelectorAll('input, textarea, select')].filter((item) =>
    !item.matches(':disabled') && !item.readOnly && item.getClientRects().length);
  if (!submit) {
    for (const input of inputs) {
      const key = fieldName(input);
      const question = questionFor(input);
      const saved = question && Object.hasOwn(answers, question.key) ? answers[question.key] : '';
      const candidate = saved || (key && profile[key]);
      if (!candidate || (input.value && input.validity.valid) || input.getAttribute('role') === 'combobox') continue;
      if (saved ? inputs.filter((other) => questionFor(other)?.key === question.key).length !== 1
        : inputs.filter((other) => fieldName(other) === key).length !== 1) continue;
      if (!['text', 'email', 'tel', 'number', 'textarea', 'url', 'select-one'].includes(input.type)) continue;
      const value = input.type === 'select-one'
        ? [...input.options].find((option) => normalize(option.textContent) === normalize(candidate))?.value
        : candidate;
      if (!value || (input.maxLength >= 0 && value.length > input.maxLength)) continue;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const files = [...form.querySelectorAll('input[type=file]')].filter((input) =>
      /resume|résumé|cv/i.test([input.name, input.id, input.getAttribute('aria-label'), ...[...input.labels].map((l) => l.textContent)].join(' ')));
    if (resume && files.length === 1 && !files[0].files.length && !files[0].disabled) {
      const bytes = Uint8Array.from(atob(resume.data), (char) => char.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], resume.name, { type: resume.type }));
      files[0].files = transfer.files;
      files[0].dispatchEvent(new Event('change', { bubbles: true }));
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return 'ready';
  }
  const questions = [];
  const manualQuestions = new Set();
  for (const input of inputs) {
    const key = fieldName(input);
    if (['email', 'firstName', 'lastName', 'fullName'].includes(key) &&
        normalize(input.value) !== normalize(profile[key])) return 'Review identity fields';
    const label = input.labels?.[0]?.textContent || input.getAttribute('aria-label') || input.name;
    const required = input.required || input.getAttribute('aria-required') === 'true' || /[*✱]\s*$/.test(label ?? '');
    const invalid = (required && (!input.value || (input.type === 'checkbox' && !input.checked)))
      || !input.validity.valid || input.getAttribute('aria-invalid') === 'true';
    if (!invalid) continue;
    const question = questionFor(input);
    if (question && inputs.filter((other) => questionFor(other)?.key === question.key).length === 1) questions.push(question);
    else manualQuestions.add(label?.trim() || 'Required employer field');
  }
  if (form.querySelector('input[type=file]') && ![...form.querySelectorAll('input[type=file]')].some((input) => input.files.length)) {
    manualQuestions.add('Attach your résumé');
  }
  if (questions.length || manualQuestions.size) return {
    status: questions.length ? 'Answers required' : 'Complete employer form', questions,
    needsEmployerForm: manualQuestions.size > 0, manualQuestions: [...manualQuestions],
  };
  if (button[0].disabled || form.querySelector('[aria-invalid=true]')) return 'Review incomplete form';
  if (!form.checkValidity() || form.querySelector('[role=combobox][aria-expanded=true]')) return 'Complete required fields';
  if (!inputs.some((input) => fieldName(input) === 'email' && input.value)) return 'Review email';
  button[0].click();
  return 'clicked';
}
