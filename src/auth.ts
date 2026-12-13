import { useEffect, useState } from 'react';

const projectUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
const authConfigured = Boolean(projectUrl && publishableKey);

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
