export async function completeForm(expectedUrl, profile, resume, submit = false, answers = {}, inspectRejection = false) {
  if (location.href !== expectedUrl) return 'Review redirected page';
  const fields = {
    fullName: ['full name', 'name', '_systemfield_name'],
    degree: ['degree'], institution: ['school', 'college', 'university'],
    firstName: ['given-name', 'first name', 'first_name'],
    lastName: ['family-name', 'last name', 'last_name'],
    email: ['email', 'email address', '_systemfield_email'],
    phone: ['_systemfield_phone', 'tel', 'phone', 'phone number', 'mobile number', 'telephone'],
    linkedIn: ['linkedin', 'linkedin profile', 'linkedin url', 'linkedin profile url', 'linkedin profile link'],
    gitHub: ['github', 'github profile', 'github url', 'github profile url'],
    portfolio: ['website', 'portfolio', 'portfolio url', 'personal website'],
    city: ['home location', 'current location', 'candidate-location', 'location (city)'],
    major: ['branch', 'major', 'field of study'],
    educationStartYear: ['start date year', 'start-year--0'],
    graduationYear: ['end date year', 'end-year--0', 'graduation year'],
    tenthPercentage: ['10th percentage (enter as a number of 0-100 without % sign)'],
    twelfthPercentage: ['12th percentage (enter as a number of 0-100 without % sign)'],
    graduationCgpa: ['graduation cgpa ( on scale of 1-10)', 'graduation cgpa (on scale of 1-10)'],
  };
  const normalize = (value) => value.trim().toLowerCase().replace(/\s*[*✱]\s*$/, '').replace(/\s+/g, ' ');
  const greenhouse = /^(job-)?boards\.(eu\.)?greenhouse\.io$/.test(location.hostname);
  const isGreenhouseSelect = (input) => greenhouse && input.getAttribute('role') === 'combobox';
  const selectedGreenhouse = (input) => isGreenhouseSelect(input)
    ? input.closest('.select__control')?.querySelector('.select__single-value')?.textContent?.trim() : undefined;
  const lever = ['jobs.lever.co', 'jobs.eu.lever.co'].includes(location.hostname);
  const leverQuestion = (input) => lever
    ? input.closest('.application-field')?.parentElement?.querySelector(':scope > .application-label')?.textContent : undefined;
  function fieldName(input) {
    const labels = [...(input.labels ?? [])].map((label) => label.textContent);
    const names = [input.id, input.name, input.autocomplete, input.getAttribute('aria-label'), leverQuestion(input), ...labels]
      .filter(Boolean).map(normalize);
    return Object.keys(fields).find((key) => fields[key].some((alias) => names.includes(alias)));
  }
  const referencedLabel = (input) => (input.getAttribute('aria-labelledby') || '').split(/\s+/)
    .map((id) => id && document.getElementById(id)?.textContent).filter(Boolean).join(' ');
  const labelOf = (input) => input.labels?.[0]?.textContent || input.getAttribute('aria-label') || referencedLabel(input);
  const ashbyPanel = location.hostname === 'jobs.ashbyhq.com'
    ? document.querySelector('#form[role=tabpanel][aria-labelledby=job-application-form]') : null;
  const isWhatsAppChoice = (input) => Boolean(ashbyPanel && input.type === 'radio' && input.name === 'whatsAppConsent');
  const isLeverLocation = (input) => lever && input.id === 'location-input';
  const locationField = (input) => input.closest('.application-field');
  const selectedLocation = (input) => locationField(input)?.querySelector('#selected-location')?.value;
  const locationOptions = (input) => [...(locationField(input)?.querySelectorAll('.dropdown-results .dropdown-location') ?? [])]
    .filter((option) => option.getClientRects().length && option.textContent.trim());
  function questionFor(input, radios = []) {
    const group = input.closest('[role=radiogroup], fieldset');
    const label = (isWhatsAppChoice(input) ? 'Receive WhatsApp updates from this employer about this application?'
      : leverQuestion(input) || (radios.length ? (group && labelOf(group)) || group?.querySelector('legend')?.textContent : labelOf(input)) || '')
      .trim().replace(/\s*[*✱]\s*$/, '').trim();
    if (!label || !['text', 'email', 'tel', 'number', 'textarea', 'url', 'select-one', 'radio', 'checkbox', 'date'].includes(input.type)) return;
    if (input.type === 'radio' && radios.length < 2) return;
    const choices = input.type === 'radio' ? radios.map((radio) => (labelOf(radio) || '').trim())
      : input.type === 'checkbox' ? ['Confirm']
      : input.type === 'select-one'
      ? [...input.options].filter((option) => option.value && !option.disabled).map((option) => option.textContent.trim())
      : undefined;
    if (choices && (!choices.length || choices.some((choice) => !choice) || choices.length > 100 ||
        new Set(choices.map(normalize)).size !== choices.length)) return;
    const locationChoices = isLeverLocation(input) ? [...new Set(locationOptions(input).map((option) => option.textContent.trim()))] : [];
    return {
      key: JSON.stringify([input.type, normalize(label), choices?.map(normalize).sort() ?? []]),
      label, type: input.type, choices: locationChoices.length ? locationChoices : choices, maxLength: input.maxLength > 0 ? input.maxLength : undefined,
      profileField: fieldName(input), jobOnly: isWhatsAppChoice(input),
    };
  }

  const forms = (ashbyPanel ? [ashbyPanel] : [...document.forms]).filter((form) => {
    const names = [...form.querySelectorAll('input')].map(fieldName);
    return names.includes('email') && (names.includes('fullName') || (names.includes('firstName') && names.includes('lastName')));
  });
  if (forms.length !== 1) return null;

  const form = forms[0];
  const ashbyResumeLabel = ashbyPanel?.querySelector('label[for="_systemfield_resume"]');
  const ashbyResumeField = ashbyResumeLabel?.closest('.ashby-application-form-field-entry');
  if (inspectRejection) {
    const email = [...form.querySelectorAll('input')].find((input) => fieldName(input) === 'email');
    return Boolean(ashbyResumeField && email?.value && normalize(email.value) === normalize(profile.email) &&
      [...form.querySelectorAll('li, [role=alert]')].some((notice) => notice.getClientRects().length &&
        /^missing entry for required field\s*:\s*r[eé]sum[eé]$/i.test(notice.textContent.trim())));
  }
  const ashbyAttached = () => {
    const name = ashbyResumeField?.querySelector('.ashby-application-form-input-file-item-name');
    const replace = ashbyResumeField?.querySelector('button.ashby-application-form-input-file-dropzone-upload');
    return Boolean(resume?.name && name?.getClientRects().length && name.textContent.trim() === resume.name &&
      replace?.textContent.trim().toLowerCase() === 'replace' && !replace.disabled &&
      !document.body?.innerText?.toLowerCase().includes(`${resume.name} failed to upload`.toLowerCase()) &&
      !ashbyResumeField.querySelector('[aria-busy=true], [role=progressbar]'));
  };
  const elements = form instanceof HTMLFormElement
    ? [...form.elements] : [...form.querySelectorAll('input, textarea, select, button')];
  const button = elements.filter((item) => item.type === 'submit' &&
    item.getClientRects().length && /^submit (?:my )?application$/.test(normalize(item.textContent || item.value || '')));
  const inputs = elements.filter((item) => item.matches('input, textarea, select') &&
    !item.matches(':disabled') && !item.readOnly && item.getClientRects().length && item.getAttribute('aria-hidden') !== 'true');
  const checkboxGroups = greenhouse ? [...form.querySelectorAll('fieldset.checkbox[aria-required=true]')].flatMap((group) => {
    const options = [...group.querySelectorAll('input[type=checkbox]:enabled')];
    const label = group.querySelector('legend')?.textContent?.trim().replace(/\s*[*✱]\s*$/, '');
    const choices = options.map((option) => labelOf(option)?.trim());
    if (!label || options.length < 2 || !options[0].name || options.some((option) => option.name !== options[0].name) ||
        choices.some((choice) => !choice) || new Set(choices.map(normalize)).size !== choices.length) return [];
    return [{ options, question: { key: JSON.stringify(['select-one', normalize(label), choices.map(normalize).sort()]),
      label, type: 'select-one', choices, jobOnly: true } }];
  }) : [];
  const groupedCheckboxes = new Set(checkboxGroups.flatMap(({ options }) => options));
  const radioGroup = (input) => input.type === 'radio' && input.name
    ? inputs.filter((other) => other.type === 'radio' && other.name === input.name) : [];
  const controls = inputs.filter((input) => !groupedCheckboxes.has(input) && (!radioGroup(input).length || radioGroup(input)[0] === input))
    .map((input) => ({ input, radios: radioGroup(input), question: questionFor(input, radioGroup(input)) }));
  function comboOptions(input) {
    const list = document.getElementById(input.getAttribute('aria-controls') || '') ??
      (isGreenhouseSelect(input) && input.id ? document.getElementById(`react-select-${input.id}-listbox`) : null);
    return [...(list?.querySelectorAll('[role=option]:not([aria-disabled=true]), .select__option:not(.select__option--is-disabled)') ?? [])]
      .filter((option) => option.textContent.trim());
  }

  async function openCombo(input) {
    if (isGreenhouseSelect(input)) input.scrollIntoView?.({ block: 'center', inline: 'nearest' });
    input.focus();
    if (isGreenhouseSelect(input)) {
      // Let React commit the focus event before reopening an already focused control.
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (input.getAttribute('aria-expanded') === 'true') return;
      // The input and indicator have different event handlers. Open from the actual input first.
      input.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
      input.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0 }));
      input.click?.();
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (input.getAttribute('aria-expanded') !== 'true') {
        const toggle = input.closest('.select__control')?.querySelector('button[aria-label="Toggle flyout"]');
        toggle?.dispatchEvent?.(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      if (input.getAttribute('aria-expanded') !== 'true') {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true }));
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    } else input.click();
  }

  async function chooseCombobox(input, candidate) {
    await openCombo(input);
    if (isGreenhouseSelect(input)) {
      const exact = comboOptions(input).filter((option) => normalize(option.textContent) === normalize(candidate));
      if (exact.length === 1) {
        exact[0].click();
        await new Promise((resolve) => setTimeout(resolve, 150));
        if (selectedGreenhouse(input)) { input.blur(); return; }
        await openCombo(input);
      }
    }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, candidate);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    for (let attempt = 0; attempt < (greenhouse ? 24 : 8); attempt++) {
      const available = comboOptions(input);
      const exact = available.filter((option) => normalize(option.textContent) === normalize(candidate));
      const parts = normalize(candidate).split(',').map((part) => part.trim()).filter(Boolean);
      const options = exact.length || input.id !== 'candidate-location' ? exact : available.filter((option) => {
        const place = normalize(option.textContent).split(',').map((part) => part.trim());
        return parts.every((part) => place.includes(part));
      });
      if (options.length === 1) {
        options[0].click();
        if (!isGreenhouseSelect(input)) { input.blur(); return; }
        await new Promise((resolve) => setTimeout(resolve, 150));
        if (selectedGreenhouse(input)) { input.blur(); return; }
      }
      await new Promise((resolve) => setTimeout(resolve, 125));
    }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
  }

  async function greenhouseChoices(input) {
    await openCombo(input);
    for (let attempt = 0; attempt < 12; attempt++) {
      const choices = [...new Set(comboOptions(input).map((option) => option.textContent.trim()))];
      if (choices.length) {
        input.blur();
        return choices.length <= 300 ? choices : undefined;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    input.blur();
  }
  async function chooseLeverLocation(input, candidate) {
    if (selectedLocation(input)) return;
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, candidate);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: candidate.at(-1) }));
    const parts = (value) => value.split(',').map(normalize).filter(Boolean);
    const wanted = parts(candidate);
    for (let attempt = 0; attempt < 20; attempt++) {
      const options = locationOptions(input);
      const exact = options.filter((option) => normalize(option.textContent) === normalize(candidate));
      const matches = exact.length ? exact : options.filter((option) => wanted.every((part) => parts(option.textContent).includes(part)));
      if (matches.length === 1) {
        matches[0].click();
        if (selectedLocation(input)) return;
      }
      if (options.length && attempt >= 5) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  if (!submit) {
    for (const { options, question } of checkboxGroups) {
      const saved = Object.hasOwn(answers, question.key) && answers[question.key];
      const selected = saved && options.find((option) => normalize(labelOf(option)) === normalize(saved));
      if (selected && !selected.checked) selected.click();
    }
    for (const control of controls) {
      const { radios, question } = control;
      // Selecting a country or location can rerender later Greenhouse questions.
      const input = greenhouse && control.input.id ? document.getElementById(control.input.id) ?? control.input : control.input;
      const key = fieldName(input);
      const saved = question && Object.hasOwn(answers, question.key) ? answers[question.key] : '';
      const candidate = saved || (key && profile[key]);
      if (!candidate || input.type === 'radio' && radios.some((radio) => radio.checked) || input.type === 'checkbox' && input.checked) continue;
      if (saved ? controls.filter((other) => other.question?.key === question.key).length !== 1
        : inputs.filter((other) => fieldName(other) === key).length !== 1) continue;
      if (input.type === 'radio') {
        radios.find((radio) => normalize(labelOf(radio)) === normalize(candidate))?.click();
        continue;
      }
      if (input.type === 'checkbox') {
        if (saved === 'Confirm') input.click();
        continue;
      }
      if (isLeverLocation(input)) {
        await chooseLeverLocation(input, candidate);
        continue;
      }
      if (selectedGreenhouse(input) && (!saved || normalize(selectedGreenhouse(input)) === normalize(saved))) continue;
      if (!isGreenhouseSelect(input) && input.value && input.validity.valid && input.getAttribute('aria-invalid') !== 'true' &&
          (!saved || normalize(input.value) === normalize(saved))) continue;
      if (!question && !['text', 'email', 'tel', 'number', 'textarea', 'url', 'select-one'].includes(input.type)) continue;
      if (input.getAttribute('role') === 'combobox') {
        await chooseCombobox(input, candidate);
        continue;
      }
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
    if (!ashbyResumeField && resume && files.length === 1 && !files[0].disabled && !files[0].files.length) {
      const bytes = Uint8Array.from(atob(resume.data), (char) => char.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], resume.name, { type: resume.type }));
      files[0].files = transfer.files;
      files[0].dispatchEvent(new Event('change', { bubbles: true }));
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return 'ready';
  }
  const questions = checkboxGroups.filter(({ options }) => !options.some((option) => option.checked)).map(({ question }) => question);
  const manualQuestions = new Set();
  for (const { input, radios, question } of controls) {
    const key = fieldName(input);
    if (['email', 'firstName', 'lastName', 'fullName'].includes(key) &&
        normalize(input.value) !== normalize(profile[key])) return 'Review identity fields';
    const label = leverQuestion(input) || labelOf(input);
    const required = input.required || isWhatsAppChoice(input) || radios.some((radio) => radio.required) || input.getAttribute('aria-required') === 'true' || /[*✱]\s*$/.test(label ?? '');
    const answered = radios.length ? radios.some((radio) => radio.checked) : input.type === 'checkbox' ? input.checked
      : isGreenhouseSelect(input) ? selectedGreenhouse(input) : input.value;
    const invalid = (required && (!answered || isLeverLocation(input) && !selectedLocation(input)))
      || !input.validity.valid || input.getAttribute('aria-invalid') === 'true';
    if (!invalid || input.type === 'file' && ashbyResumeField?.contains(input)) continue;
    if (question && controls.filter((other) => other.question?.key === question.key).length === 1) {
      const choices = isGreenhouseSelect(input) && input.id !== 'candidate-location' ? await greenhouseChoices(input) : undefined;
      questions.push(choices ? { ...question, choices } : question);
    }
    else manualQuestions.add(label?.trim() || 'Required question without a readable label');
  }
  const ordinaryFiles = [...form.querySelectorAll('input[type=file]')];
  if (!ashbyResumeField && ordinaryFiles.length && !ordinaryFiles.some((input) => input.files.length)) {
    manualQuestions.add('Attach your résumé');
  }
  if (questions.length || manualQuestions.size) return {
    status: questions.length ? 'Answers required' : 'Complete employer form', questions,
    needsEmployerForm: manualQuestions.size > 0, manualQuestions: [...manualQuestions],
    resumeRetry: Boolean(ashbyResumeField && !ashbyAttached()),
  };
  if (ashbyResumeField && !ashbyAttached()) return { status: 'Résumé upload not confirmed', resumeRetry: true };
  if (button.length !== 1 || (form instanceof HTMLFormElement && new URL(form.action).origin !== location.origin)
      || (button[0].hasAttribute('formaction') && new URL(button[0].formAction).origin !== location.origin)) {
    return 'Employer submission needs review';
  }
  if (button[0].disabled || form.querySelector('[aria-invalid=true]')) return 'Review incomplete form';
  const redundantRequired = [...groupedCheckboxes].filter((option) => option.required && !option.checked && option.validity.valueMissing);
  // Greenhouse puts required on each checkbox even though the fieldset asks for one or more choices.
  for (const option of redundantRequired) option.required = false;
  try {
    if ((form instanceof HTMLFormElement && !form.checkValidity()) || form.querySelector('[role=combobox][aria-expanded=true]')) return 'Complete required fields';
    if (!inputs.some((input) => fieldName(input) === 'email' && input.value)) return 'Review email';
    button[0].click();
    return 'clicked';
  } finally {
    for (const option of redundantRequired) option.required = true;
  }
}
