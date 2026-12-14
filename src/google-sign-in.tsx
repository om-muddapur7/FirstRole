import { useEffect, useEffectEvent, useRef, useState } from 'react';

type GoogleIdentity = {
  initialize(options: {
    client_id: string;
    nonce: string;
    use_fedcm_for_button: boolean;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(container: HTMLElement, options: { width: number; text: 'continue_with' }): void;
};

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
const googleIdentity = () => (window as Window & { google?: { accounts: { id: GoogleIdentity } } }).google?.accounts.id;
let loading: Promise<GoogleIdentity> | undefined;

function loadGoogleIdentity() {
  const identity = googleIdentity();
  if (identity) return Promise.resolve(identity);

  return loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      loading = undefined;
      reject(new Error('Google sign-in could not load.'));
    };
    const timeout = window.setTimeout(fail, 8000);
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      const identity = googleIdentity();
      if (!identity) return fail();
      window.clearTimeout(timeout);
      resolve(identity);
    };
    script.onerror = fail;
    document.head.append(script);
  });
}

export function GoogleSignIn({ busy, onCredential, onRedirect }: {
  busy: boolean;
  onCredential: (token: string, nonce: string) => Promise<boolean>;
  onRedirect: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>(clientId ? 'loading' : 'unavailable');
  const [attempt, setAttempt] = useState(0);
  const receiveCredential = useEffectEvent((token: string, nonce: string) => onCredential(token, nonce));

  useEffect(() => {
    const element = container.current;
    if (!clientId || !element) return;
    let active = true;
    let used = false;

    async function render(client: string, target: HTMLElement) {
      const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
      const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      const google = await loadGoogleIdentity();
      if (!active) return;

      google.initialize({
        client_id: client,
        nonce: hash,
        use_fedcm_for_button: true,
        callback: ({ credential }) => {
          if (!active || used || !credential) return;
          used = true;
          void receiveCredential(credential, nonce).then((signedIn) => {
            if (active && !signedIn) setAttempt((current) => current + 1);
          });
        },
      });
      google.renderButton(target, { width: Math.min(400, target.clientWidth), text: 'continue_with' });
      setStatus('ready');
    }

    void render(clientId, element).catch(() => {
      if (active) setStatus('unavailable');
    });
    return () => {
      active = false;
      element.replaceChildren();
    };
  }, [attempt]);

  return (
    <div>
      <div ref={container} inert={busy} hidden={status === 'unavailable'} />
      {status !== 'ready' && (
        <button type="button" className="secondary-button" disabled={busy || status === 'loading'} onClick={onRedirect}>
          {status === 'loading' ? 'Loading Google sign-in…' : 'Continue with Google'}
        </button>
      )}
    </div>
  );
}
