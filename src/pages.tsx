import { ArrowRight, Check, Mail } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { applicationReturn, readApplicationReturn, requestSignIn, saveApplicationReturn, signInError, signOut, type Session } from './auth';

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
        <p>Browse every role for free. Pro plans are planned for instant Telegram alerts.</p>
      </div>
      <div className="pricing-grid">
        {plans.map((plan, index) => (
          <section className={`plan glass-panel${index === 0 ? ' plan-free' : ''}`} key={plan.name} aria-labelledby={`plan-${index}`}>
            <h2 id={`plan-${index}`}>{plan.name}</h2>
            <p className="plan-price"><strong>{plan.price}</strong> <span>{plan.period}</span></p>
            <ul className="plan-features">
              <li><Check size={17} aria-hidden="true" />All jobs and search filters</li>
              {index > 0 && <li><Check size={17} aria-hidden="true" />Instant Telegram alerts</li>}
            </ul>
            <div className="plan-action">
              {index === 0 ? <a href="/" className="primary-button">Browse jobs <ArrowRight size={17} aria-hidden="true" /></a>
                : <p className="plan-status">Coming later</p>}
            </div>
          </section>
        ))}
      </div>
      <p className="pricing-note">Resume matching, the application tracker, and email templates are planned for the Free plan.</p>
    </main>
  );
}

function isCallback() {
  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  return query.has('code') || query.has('error_code') || fragment.has('error_code');
}

export function Login({ session }: { session: Session }) {
  const [callback, setCallback] = useState(isCallback);
  const [returnTo] = useState(() => applicationReturn(new URLSearchParams(window.location.search).get('next'))
    || (isCallback() ? readApplicationReturn() : ''));
  const [email, setEmail] = useState('');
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
    if (callback && (signedIn || callbackFailed)) window.history.replaceState(null, '', '/login');
  }, [callback, signedIn, callbackFailed, returnTo]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setCallback(false);
    setError('');
    setMessage('');
    try {
      saveApplicationReturn(returnTo);
      await requestSignIn(email.trim());
      setMessage(`We sent a sign-in link to ${email.trim()}. Open it in this browser to continue.`);
    } catch (failure) {
      setError(signInError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    setCallback(false);
    setError('');
    setMessage('');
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
        <h1 id="login-title">{signedIn ? 'Your account' : 'Log in to FirstRole'}</h1>
        {signedIn ? (
          <div className="account-body">
            <p>Signed in as <strong>{session.email}</strong></p>
            <button type="button" className="secondary-button" disabled={busy} onClick={leave}>{busy ? 'Signing out…' : 'Sign out'}</button>
          </div>
        ) : session.status === 'unconfigured' || session.status === 'error' ? (
          <p>Email sign-in is currently unavailable. You can still browse jobs.</p>
        ) : session.status === 'loading' ? <p role="status">Loading sign-in…</p> : (
          <>
            <p>{returnTo ? 'Sign in to continue to your application. We’ll email you a secure link.' : 'Enter your email and we’ll send you a secure sign-in link.'}</p>
            <form className="login-form" onSubmit={submit}>
              <label htmlFor="login-email">Email address</label>
              <input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} maxLength={254} onChange={(event) => { setEmail(event.target.value); setMessage(''); setError(''); }} required />
              <button type="submit" className="primary-button" disabled={busy}>
                {busy ? 'Sending…' : 'Send sign-in link'}
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            </form>
          </>
        )}
        {message && <p className="form-status" role="status">{message}</p>}
        {callbackFailed && <p className="form-error" role="alert">This sign-in link could not be completed. Request a new link and open it in the same browser.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <a href="/" className="login-link">{signedIn ? 'Browse jobs' : 'Continue browsing jobs'}</a>
      </section>
    </main>
  );
}
