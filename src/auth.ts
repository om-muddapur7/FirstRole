import { useEffect, useState } from 'react';

const projectUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
const authConfigured = Boolean(projectUrl && publishableKey);
const returnKey = 'firstrole-apply-return';

export function applicationLogin() {
  return '/login?' + new URLSearchParams({ next: window.location.pathname + window.location.search });
}

export function applicationReturn(value: string | null) {
  if (!value?.startsWith('/')) return '';
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin === window.location.origin && (/^\/jobs\/[^/]+$/.test(url.pathname) || url.pathname === '/applications')) {
      return url.pathname + url.search;
    }
  } catch { /* An invalid return destination is ignored. */ }
  return '';
}

export function saveApplicationReturn(value: string) {
  try {
    if (value) localStorage.setItem(returnKey, value);
    else localStorage.removeItem(returnKey);
  } catch { /* Sign-in can still continue when storage is unavailable. */ }
}

export function readApplicationReturn() {
  try {
    return applicationReturn(localStorage.getItem(returnKey));
  } catch {
    return '';
  }
}

async function createAuth() {
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(projectUrl, publishableKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true },
  }).auth;
}

let auth: ReturnType<typeof createAuth> | undefined;
function getAuth() {
  return auth ??= createAuth().catch((error) => {
    auth = undefined;
    throw error;
  });
}

export async function requestSignIn(email: string) {
  const client = await getAuth();
  const { error } = await client.signInWithOtp({
    email,
    options: { emailRedirectTo: new URL('/login', window.location.origin).href },
  });
  if (error) throw error;
}

export async function signOut() {
  const client = await getAuth();
  const { error } = await client.signOut({ scope: 'local' });
  if (error) throw error;
}

export class ApplyLoginRequired extends Error {}

export async function fetchApplicationLinks(ids: string[]) {
  const auth = await getAuth();
  const { data, error } = await auth.getSession();
  if (error || !data.session) throw new ApplyLoginRequired();
  const query = new URLSearchParams(ids.map((id) => ['id', id]));
  const response = await fetch('/api/apply?' + query, {
    headers: { Authorization: `Bearer ${data.session.access_token}` },
    cache: 'no-store',
  });
  if (response.status === 401) {
    await auth.signOut({ scope: 'local' }).catch(() => {});
    throw new ApplyLoginRequired();
  }
  if (!response.ok) throw new Error('Application links could not load. Try again in a moment.');
  const result: { links: Record<string, string> } = await response.json();
  return result.links;
}

export type Session =
  | { status: 'unconfigured' | 'loading' | 'signed-out' | 'error' }
  | { status: 'signed-in'; email: string };

export function useSession(): Session {
  const [session, setSession] = useState<Session>({ status: authConfigured ? 'loading' : 'unconfigured' });
  useEffect(() => {
    if (!authConfigured) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    getAuth().then((client) => {
      if (!active) return;
      const { data: { subscription } } = client.onAuthStateChange((_event, current) => {
        const email = current?.user.email;
        setSession(email ? { status: 'signed-in', email } : { status: 'signed-out' });
      });
      unsubscribe = () => subscription.unsubscribe();
    }).catch(() => {
      if (active) setSession({ status: 'error' });
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);
  return session;
}

export function signInError(error: unknown) {
  const code = error instanceof Error && 'code' in error ? error.code : null;
  switch (code) {
    case 'email_address_not_authorized':
      return 'Email delivery is limited to the project team during setup.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'The sign-in email limit has been reached. Try again later.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Check the email address and try again.';
    default:
      return 'Sign-in could not be completed. Try again in a moment.';
  }
}
