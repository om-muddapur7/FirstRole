import { useCallback, useEffect, useState } from 'react';
import type { Job } from './jobs';

import { isApplicationRecord, mergeApplication, type ApplicationRecord } from './application-history-model';

const prefixFor = (account: string) => 'firstrole-application-history:' + account + ':';

function readHistory(account: string): ApplicationRecord[] {
  try {
    const prefix = prefixFor(account);
    return Object.keys(localStorage).filter((key) => key.startsWith(prefix)).flatMap((key) => {
      try { return [JSON.parse(localStorage.getItem(key)!) as ApplicationRecord]; } catch { return []; }
    }).filter(isApplicationRecord);
  } catch { return []; }
}

export function useApplicationHistory(account: string) {
  const [records, setRecords] = useState(() => readHistory(account));
  const [warning, setWarning] = useState(false);
  const merge = useCallback((entries: ApplicationRecord[]) => {
    let failed = false;
    for (const entry of entries) {
      try {
        const key = prefixFor(account) + entry.id;
        const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
        const preceding = isApplicationRecord(saved) ? saved : undefined;
        const combined = mergeApplication(preceding, entry);
        if (JSON.stringify(preceding) !== JSON.stringify(combined)) localStorage.setItem(key, JSON.stringify(combined));
      } catch { failed = true; }
    }
    setWarning(failed);
    setRecords((previous) => {
      const combined = new Map([...previous, ...readHistory(account)].map((entry) => [entry.id, entry]));
      for (const entry of entries) combined.set(entry.id, mergeApplication(combined.get(entry.id), entry));
      return [...combined.values()];
    });
  }, [account]);

  const record = useCallback((job: Pick<Job, 'id' | 'title' | 'company'>, status: string, at = new Date().toISOString(), restore = false) => {
    const { id, title, company } = job;
    if (restore) {
      const existing = readHistory(account).find((entry) => entry.id === id);
      if (existing && (existing.submittedAt || status !== 'Submitted')) return;
    }
    merge([{ id, title, company, status, firstAttemptAt: at, updatedAt: at, submittedAt: status === 'Submitted' ? at : undefined }]);
  }, [account, merge]);

  useEffect(() => {
    setRecords(readHistory(account));
    const refresh = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith(prefixFor(account))) setRecords(readHistory(account));
    };
    window.addEventListener('storage', refresh);
    if (!account.startsWith('account:')) return () => window.removeEventListener('storage', refresh);
    const request = crypto.randomUUID();
    const receive = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== location.origin || event.data?.type !== 'firstrole-history-result' ||
          event.data.request !== request || !Array.isArray(event.data.records)) return;
      merge(event.data.records.filter(isApplicationRecord));
    };
    const sync = () => window.postMessage({ type: 'firstrole-history-request', request, account }, location.origin);
    window.addEventListener('message', receive);
    sync();
    const delayed = window.setTimeout(sync, 750);
    const timer = window.setInterval(sync, 15000);
    window.addEventListener('focus', sync);
    return () => {
      window.clearTimeout(delayed); window.clearInterval(timer);
      window.removeEventListener('storage', refresh); window.removeEventListener('message', receive); window.removeEventListener('focus', sync);
    };
  }, [account, merge]);

  return { records: [...records].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), record, warning };
}
