import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import type { Profile } from './application-workspace';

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

function redirectTo(path = '/login') {
  return new URL(path, window.location.origin).href;
}

export async function requestSignIn(email: string) {
  const client = await getAuth();
  const { error } = await client.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function signInWithPassword(email: string, password: string) {
  const client = await getAuth();
  const { error } = await client.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function createAccount(email: string, password: string) {
  const client = await getAuth();
  const { error } = await client.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
  if (error) throw error;
}

export async function requestPasswordReset(email: string) {
  const client = await getAuth();
  const { error } = await client.resetPasswordForEmail(email, { redirectTo: redirectTo('/reset-password') });
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const client = await getAuth();
  const { error } = await client.updateUser({ password });
  if (error) throw error;
}

export const socialProviders = { google: 'Google', linkedin_oidc: 'LinkedIn' } as const;
export type SocialProvider = keyof typeof socialProviders;

export async function signInWithGoogleCredential(token: string, nonce: string) {
  const client = await getAuth();
  const { error } = await client.signInWithIdToken({ provider: 'google', token, nonce });
  if (error) throw error;
}

export async function signInWithProvider(provider: SocialProvider) {
  const response = await fetch(new URL('/auth/v1/settings', projectUrl), {
    headers: { apikey: publishableKey }, cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Sign-in settings are unavailable.');
  const settings: { external?: Partial<Record<SocialProvider, boolean>> } = await response.json();
  if (!settings.external?.[provider]) return false;

  const client = await getAuth();
  const { error } = await client.signInWithOAuth({ provider, options: { redirectTo: redirectTo() } });
  if (error) throw error;
  return true;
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

function googleProfilePhoto(user: User) {
  const identity = user.identities?.find(({ provider }) => provider === 'google');
  if (!identity && user.app_metadata.provider !== 'google') return undefined;

  const candidates = [identity?.identity_data?.picture, identity?.identity_data?.avatar_url,
    user.user_metadata.picture, user.user_metadata.avatar_url];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    try {
      const url = new URL(candidate);
      if (url.protocol === 'https:' && !url.username && !url.password && !url.port
          && url.hostname.endsWith('.googleusercontent.com')) return url.href;
    } catch { /* Missing or invalid photo URLs fall back to an initial. */ }
  }
  return undefined;
}

function linkedInProfile(user: User, email: string): Partial<Profile> | undefined {
  const identity = user.identities?.find(({ provider }) => provider === 'linkedin_oidc');
  if (!identity && user.app_metadata.provider !== 'linkedin_oidc') return undefined;

  const details: Record<string, unknown> = {
    ...(user.app_metadata.provider === 'linkedin_oidc' ? user.user_metadata : {}),
    ...identity?.identity_data,
  };
  const name = typeof details.name === 'string' ? details.name : details.full_name;
  const [first, ...last] = typeof name === 'string' ? name.trim().split(/\s+/) : [];
  return {
    firstName: typeof details.given_name === 'string' ? details.given_name.trim().slice(0, 254) : first?.slice(0, 254),
    lastName: typeof details.family_name === 'string' ? details.family_name.trim().slice(0, 254) : last.join(' ').slice(0, 254),
    email,
  };
}

export type SignedInSession = { status: 'signed-in'; userId: string; email: string; photoUrl?: string; linkedInProfile?: Partial<Profile> };
export type Session = { status: 'unconfigured' | 'loading' | 'signed-out' | 'error' } | SignedInSession;

export function useSession(): Session {
  const [session, setSession] = useState<Session>({ status: authConfigured ? 'loading' : 'unconfigured' });
  useEffect(() => {
    if (!authConfigured) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    getAuth().then((client) => {
      if (!active) return;
      const { data: { subscription } } = client.onAuthStateChange((_event, current) => {
        const user = current?.user;
        setSession(user?.email ? {
          status: 'signed-in', userId: user.id, email: user.email, photoUrl: googleProfilePhoto(user), linkedInProfile: linkedInProfile(user, user.email),
        }
          : { status: 'signed-out' });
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
    case 'invalid_credentials':
      return 'That email and password didn’t match. Try again or reset your password.';
    case 'email_not_confirmed':
      return 'Check your email for the account confirmation link before signing in.';
    case 'weak_password':
      return 'Choose a stronger password with more characters or a mix of letters, numbers, and symbols.';
    case 'same_password':
      return 'Choose a password different from your current one.';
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
