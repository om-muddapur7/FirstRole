export function fillGreenhouse(profile, submit = false, expectedUrl = location.href) {
  const allowedHosts = ['boards.greenhouse.io', 'boards.eu.greenhouse.io', 'job-boards.greenhouse.io', 'job-boards.eu.greenhouse.io'];
  if (location.href !== expectedUrl || location.protocol !== 'https:' || !allowedHosts.includes(location.hostname) || !/\/jobs\/\d+\/?$/.test(location.pathname)) {
    return { supported: false };
  }

  const fields = {
    firstName: ['given-name', 'first name', 'first_name'],
    lastName: ['family-name', 'last name', 'last_name'],
    email: ['email', 'email address'],
    phone: ['tel', 'phone', 'phone number', 'telephone'],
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
    return names.includes('firstName') && names.includes('lastName') && names.includes('email');
  });
  if (forms.length !== 1) return { supported: true, found: false };

  const form = forms[0];
  if (submit) {
    const buttons = [...form.querySelectorAll('button[type="submit"], input[type="submit"]')].filter((button) =>
      !button.matches(':disabled') && button.getClientRects().length &&
      normalize(button.textContent || button.value || '') === 'submit application',
    );
    if (buttons.length !== 1 || !form.reportValidity()) return { supported: true, found: true, requested: false };
    buttons[0].click();
    return { supported: true, found: true, requested: true };
  }

  const inputs = [...form.querySelectorAll('input, textarea')].filter((input) =>
    ['text', 'email', 'tel', 'url', 'number', 'textarea'].includes(input.type) &&
    input.getAttribute('role') !== 'combobox' &&
    !input.matches(':disabled') && !input.readOnly && input.getClientRects().length
  );
  let filled = 0;
  for (const input of inputs) {
    const key = fieldName(input);
    const candidate = key && profile[key];
    if (!candidate || input.value || (input.maxLength >= 0 && candidate.length > input.maxLength)) continue;
    if (inputs.filter((entry) => fieldName(entry) === key).length !== 1) continue;
    if (['educationStartYear', 'graduationYear'].includes(key) && !/^\d{4}$/.test(candidate)) continue;
    if (['tenthPercentage', 'twelfthPercentage', 'graduationCgpa'].includes(key)) {
      const limit = key === 'graduationCgpa' ? 10 : 100;
      if (!/^\d{1,3}(?:\.\d+)?$/.test(candidate) || Number(candidate) > limit) continue;
    }
    const setValue = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set;
    setValue.call(input, candidate);
    if (!input.value || !input.validity.valid) {
      setValue.call(input, '');
      continue;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    filled++;
  }
  const needsReview = [...form.elements].some((control) => control.willValidate && !control.validity.valid);
  return { supported: true, found: true, filled, needsReview };
}
