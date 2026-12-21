// Receives only the résumé intended for the current Ashby application.
export async function uploadAshbyResume(expectedUrl, resume) {
  if (location.href !== expectedUrl || location.hostname !== 'jobs.ashbyhq.com' || !resume?.name) return 'Unavailable';
  const field = () => document.querySelector('#form[role=tabpanel] label[for="_systemfield_resume"]')
    ?.closest('.ashby-application-form-field-entry');
  const attached = () => {
    const container = field();
    const name = container?.querySelector('.ashby-application-form-input-file-item-name');
    const replace = container?.querySelector('button.ashby-application-form-input-file-dropzone-upload');
    return Boolean(name?.getClientRects().length && name.textContent.trim() === resume.name &&
      replace?.textContent.trim().toLowerCase() === 'replace' && !replace.disabled &&
      !document.body?.innerText?.toLowerCase().includes(`${resume.name} failed to upload`.toLowerCase()) &&
      !container.querySelector('[aria-busy=true], [role=progressbar]'));
  };
  if (attached()) return 'Attached';
  if (!resume.data) return 'Saved résumé missing';
  const bytes = Uint8Array.from(atob(resume.data), (character) => character.charCodeAt(0));
  if (!bytes.length || typeof resume.size === 'number' && bytes.length !== resume.size) return 'Saved résumé size mismatch';
  const extension = resume.name.split('.').at(-1)?.toLowerCase();
  const types = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain' };
  const file = new File([bytes], resume.name, { type: types[extension] || resume.type || 'application/octet-stream' });
  const transfer = () => {
    const data = new DataTransfer();
    data.items.add(file);
    return data;
  };
  const input = () => field()?.querySelector('input[type=file][id="_systemfield_resume"]:not(:disabled)');
  const waitForAttachment = async () => {
    for (let check = 0; check < 60; check++) {
      if (location.href !== expectedUrl) return false;
      if (attached()) return true;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return attached();
  };

  const picker = input();
  if (!picker) return 'Upload control unavailable';
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'files').set.call(picker, transfer().files);
  picker.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  picker.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  if (await waitForAttachment()) return 'Attached';

  const target = field()?.querySelector('.ashby-application-form-input-file');
  const action = target?.querySelector('button.ashby-application-form-input-file-dropzone-upload');
  // A pending or existing attachment must not be replaced automatically.
  if (!input() || !action || action.disabled || action.textContent.trim().toLowerCase() !== 'upload file' ||
      target.querySelector('[aria-busy=true], [role=progressbar]')) return 'Upload not confirmed';
  target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, composed: true, dataTransfer: transfer() }));
  return await waitForAttachment() ? 'Attached' : 'Upload not confirmed';
}
