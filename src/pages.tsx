import { ArrowRight, Check, Mail } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  applicationReturn, createAccount, readApplicationReturn, requestPasswordReset, requestSignIn,
  saveApplicationReturn, signInError, signInWithGoogleCredential, signInWithPassword, signInWithProvider, signOut, socialProviders,
  updatePassword, type Session, type SocialProvider,
} from './auth';
import { GoogleSignIn } from './google-sign-in';

const plans = [
  { name: 'Free', price: '₹0', period: 'forever' },
  { name: 'Pro monthly', price: '₹149', period: 'per month' },
  { name: 'Pro quarterly', price: '₹399', period: 'per quarter' },
];

export function Pricing() {
  return (
    <main id="main" className="shell pricing-page">
      <div className="page-intro">
        <h1>FirstRole pricing</h1>
        <p>Browse every role for free. Instant Telegram alerts are planned for Pro.</p>
      </div>
      <div className="pricing-grid">
        {plans.map((plan, index) => (
          <section className={`plan glass-panel${index === 0 ? ' plan-free' : ''}`} key={plan.name} aria-labelledby={`plan-${index}`}>
            <h2 id={`plan-${index}`}>{plan.name}</h2>
            <p className="plan-price"><strong>{plan.price}</strong> <span>{plan.period}</span></p>
            <ul className="plan-features">
              <li><Check size={17} aria-hidden="true" />All jobs and search filters</li>
              <li><Check size={17} aria-hidden="true" />Profile and application queue</li>
              {index > 0 && <li><Check size={17} aria-hidden="true" />Instant Telegram alerts</li>}
            </ul>
            <div className="plan-action">
              {index === 0 ? <a href="/jobs" className="primary-button">Browse jobs <ArrowRight size={17} aria-hidden="true" /></a>
                : <p className="plan-status">Coming later</p>}
            </div>
          </section>
        ))}
      </div>
      <p className="pricing-note">Resume matching, the application tracker, and email templates are planned for the Free plan.</p>
    </main>
  );
}

function hasCallbackError() {
  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  return [query, fragment].some((params) => params.has('error') || params.has('error_code'));
}

function isCallback() {
  return new URLSearchParams(window.location.search).has('code') || hasCallbackError();
}

const loginModes = {
  password: { title: 'Log in to FirstRole', action: 'Log in' },
  signup: { title: 'Create your account', action: 'Create account' },
  link: { title: 'Log in with an email link', action: 'Send sign-in link' },
  reset: { title: 'Reset your password', action: 'Send password reset link' },
};
type LoginMode = keyof typeof loginModes;
const passwordMinimum = 8;

export function Login({ session }: { session: Session }) {
  const [callback, setCallback] = useState(isCallback);
  const [returnTo] = useState(() => applicationReturn(new URLSearchParams(window.location.search).get('next'))
    || (isCallback() ? readApplicationReturn() : ''));
  const [mode, setMode] = useState<LoginMode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signedIn = session.status === 'signed-in';
  const callbackFailed = callback && session.status === 'signed-out';
  useEffect(() => {
    if (signedIn && returnTo) {
      saveApplicationReturn('');
      window.location.replace(returnTo);
      return;
    }
    if (callback && (signedIn || callbackFailed)) {
      const url = new URL('/login', window.location.origin);
      if (returnTo) url.searchParams.set('next', returnTo);
      window.history.replaceState(null, '', url);
    }
  }, [callback, signedIn, callbackFailed, returnTo]);

  function begin() {
    setBusy(true);
    setCallback(false);
    setError('');
    setMessage('');
  }

  function switchMode(next: LoginMode) {
    setMode(next);
    setCallback(false);
    setError('');
    setMessage('');
    setPassword('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    begin();
    try {
      const address = email.trim();
      if (mode !== 'reset') saveApplicationReturn(returnTo);
      switch (mode) {
        case 'password':
          await signInWithPassword(address, password);
          break;
        case 'signup':
          await createAccount(address, password);
          setMessage('Check your inbox for a confirmation link and open it in this browser. If you already have an account, you can log in.');
          break;
        case 'link':
          await requestSignIn(address);
          setMessage('Check your inbox for the sign-in link and open it in this browser.');
          break;
        case 'reset':
          await requestPasswordReset(address);
          setMessage('If an account exists for this address, we’ll send a reset link. Open it in this browser.');
          break;
      }
      setPassword('');
    } catch (failure) {
      setError(signInError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function useProvider(provider: SocialProvider) {
    begin();
    saveApplicationReturn(returnTo);
    try {
      if (await signInWithProvider(provider)) return;
      setError(`${socialProviders[provider]} sign-in is being set up. You can sign in with email.`);
    } catch {
      setError(`${socialProviders[provider]} sign-in could not start. Try again or use email.`);
    }
    setBusy(false);
  }

  async function useGoogleCredential(token: string, nonce: string) {
    if (busy) return false;
    begin();
    try {
      await signInWithGoogleCredential(token, nonce);
      return true;
    } catch {
      setError('Google sign-in could not be completed. Try again or use email.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    begin();
    try {
      await signOut();
      setEmail('');
    } catch {
      setError('Sign-out could not be completed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main" className="shell login-page">
      <section className="login-card glass-panel" aria-labelledby="login-title">
        <span className="notice-icon" aria-hidden="true"><Mail size={22} /></span>
        <h1 id="login-title">{signedIn ? 'Your account' : loginModes[mode].title}</h1>
        {signedIn ? (
          <div className="account-body">
            <p>Signed in as <strong>{session.email}</strong></p>
            <a href="/reset-password" className="login-link">Set or change password</a>
            <button type="button" className="secondary-button" disabled={busy} onClick={leave}>{busy ? 'Signing out…' : 'Sign out'}</button>
          </div>
        ) : session.status === 'unconfigured' || session.status === 'error' ? (
          <p>Sign-in is currently unavailable. You can still browse jobs.</p>
        ) : session.status === 'loading' ? <p role="status">Loading sign-in…</p> : (
          <>
            {returnTo && <p>Sign in to continue to your application.</p>}
            {mode === 'reset' && <p>Enter the email address you use for FirstRole.</p>}
            {mode === 'link' && <p>We’ll send a secure link to your email.</p>}
            {mode === 'signup' && <p>We’ll email you a link to confirm your account.</p>}
            <form className="login-form" onSubmit={submit}>
              <label htmlFor="login-email">Email address</label>
              <input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} maxLength={254} onChange={(event) => { setEmail(event.target.value); setMessage(''); setError(''); }} required />
              {(mode === 'password' || mode === 'signup') && (
                <>
                  <label htmlFor="login-password">Password</label>
                  <input id="login-password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={mode === 'signup' ? passwordMinimum : undefined} aria-describedby={mode === 'signup' ? 'login-password-help' : undefined} value={password} onChange={(event) => setPassword(event.target.value)} required />
                  {mode === 'signup' && <small id="login-password-help">Use at least {passwordMinimum} characters.</small>}
                </>
              )}
              <button type="submit" className="primary-button" disabled={busy}>
                {busy ? 'Please wait…' : loginModes[mode].action}
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            </form>
            {mode === 'password' ? (
              <>
                <div className="login-options">
                  <button type="button" className="text-button" disabled={busy} onClick={() => switchMode('signup')}>Create an account</button>
                  <button type="button" className="text-button" disabled={busy} onClick={() => switchMode('reset')}>Forgot password?</button>
                  <button type="button" className="text-button" disabled={busy} onClick={() => switchMode('link')}>Email me a sign-in link</button>
                </div>
                <div className="login-providers" role="group" aria-label="Social sign-in">
                  <GoogleSignIn busy={busy} onCredential={useGoogleCredential} onRedirect={() => void useProvider('google')} />
                  <button type="button" className="secondary-button" disabled={busy} onClick={() => void useProvider('linkedin_oidc')}>Continue with LinkedIn</button>
                </div>
              </>
            ) : <button type="button" className="text-button login-back" disabled={busy} onClick={() => switchMode('password')}>Back to log in</button>}
          </>
        )}
        {message && <p className="form-status" role="status">{message}</p>}
        {callbackFailed && <p className="form-error" role="alert">Sign-in could not be completed. Try again in this browser.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <a href="/jobs" className="login-link">{signedIn ? 'Browse jobs' : 'Continue browsing jobs'}</a>
      </section>
    </main>
  );
}

export function ResetPassword({ session }: { session: Session }) {
  const [callbackError] = useState(hasCallbackError);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await updatePassword(password);
      setPassword('');
      setSaved(true);
    } catch (failure) {
      setError(signInError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main" className="shell login-page">
      <section className="login-card glass-panel" aria-labelledby="reset-title">
        <h1 id="reset-title">Set your password</h1>
        {session.status === 'loading' ? <p role="status">Checking sign-in…</p> :
          session.status !== 'signed-in' || callbackError ? (
            <p>Sign in or request a fresh password reset link, then open it in this browser.</p>
          ) : saved ? <p role="status">Your password was updated.</p> : (
            <form className="login-form" onSubmit={submit}>
              <label htmlFor="new-password">New password</label>
              <input id="new-password" type="password" autoComplete="new-password" minLength={passwordMinimum} aria-describedby="new-password-help" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <small id="new-password-help">Use at least {passwordMinimum} characters.</small>
              <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
            </form>
          )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <a href="/login" className="login-link">{session.status === 'signed-in' ? 'Back to your account' : 'Back to log in'}</a>
      </section>
    </main>
  );
}
