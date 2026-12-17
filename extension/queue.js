// Only a deliberate click on the queue's submit button can start a batch.
if (window === window.top && location.pathname === '/applications' &&
    ['https://firstrole-om-muddapur7.pages.dev', 'http://localhost:5173', 'http://localhost:5174'].includes(location.origin)) {
  let armedUntil = 0;
  document.addEventListener('click', (event) => {
    if (event.isTrusted && event.target.closest('#submit-firstrole-queue')) armedUntil = Date.now() + 30000;
  }, true);
  window.addEventListener('message', async (event) => {
    if (event.source !== window || event.origin !== location.origin || event.data?.type !== 'firstrole-start') return;
    if (Date.now() > armedUntil || location.pathname !== '/applications') return;
    armedUntil = 0;
    const { request, jobs, profile, resume } = event.data;
    const report = (status) => window.postMessage({ type: 'firstrole-result', request, ...status }, location.origin);
    report({ ready: true });
    for (const job of jobs) {
      try {
        const result = await chrome.runtime.sendMessage({ job, profile, resume, answers: job.answers });
        report({
          id: job.id, status: result?.status || 'Check employer tab',
          questions: result?.questions, needsEmployerForm: result?.needsEmployerForm,
          manualQuestions: result?.manualQuestions,
        });
      } catch {
        report({ id: job.id, status: 'Check employer tab' });
      }
    }
    report({ done: true });
  });
}
