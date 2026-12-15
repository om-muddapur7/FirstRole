export async function completeForm(expectedUrl, profile, resume, submit = false) {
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
  const normalize = (value) => value.trim().toLowerCase().replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ');
  function fieldName(input) {
    const labels = [...(input.labels ?? [])].map((label) => label.textContent);
    const names = [input.id, input.name, input.autocomplete, input.getAttribute('aria-label'), ...labels]
      .filter(Boolean).map(normalize);
    return Object.keys(fields).find((key) => fields[key].some((alias) => names.includes(alias)));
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
      const candidate = key && profile[key];
      if (!candidate || input.value || input.getAttribute('role') === 'combobox') continue;
      if (inputs.filter((other) => fieldName(other) === key).length !== 1) continue;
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
  if (button[0].disabled || form.querySelector('[aria-invalid=true]')) return 'Review incomplete form';
  for (const input of inputs) {
    const key = fieldName(input);
    if (['email', 'firstName', 'lastName', 'fullName'].includes(key) &&
        normalize(input.value) !== normalize(profile[key])) return 'Review identity fields';
    const label = input.labels?.[0]?.textContent || input.getAttribute('aria-label') || input.name;
    if (input.required || input.getAttribute('aria-required') === 'true' || label?.includes('*')) {
      if (!input.value || !input.validity.valid || (input.type === 'checkbox' && !input.checked)) {
        input.focus();
        return 'Answer required · ' + (label || 'check employer form').slice(0, 90);
      }
    }
  }
  if (!form.checkValidity() || form.querySelector('[role=combobox][aria-expanded=true]')) return 'Complete required fields';
  if (form.querySelector('input[type=file]') && ![...form.querySelectorAll('input[type=file]')].some((input) => input.files.length)) {
    return 'Check résumé attachment';
  }
  if (!inputs.some((input) => fieldName(input) === 'email' && input.value)) return 'Review email';
  button[0].click();
  return 'clicked';
}
