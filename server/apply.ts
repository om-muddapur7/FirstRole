type Settings = { projectUrl: string; publishableKey: string };
type Links = Record<string, string>;

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function applicationLinks(request: Request, settings: Settings, links: Links, lookup = fetch) {
  if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);
  const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return json({ error: 'Log in to apply.' }, 401);
  if (!settings.projectUrl || !settings.publishableKey) {
    return json({ error: 'Sign-in is currently unavailable.' }, 503);
  }

  try {
    const verified = await lookup(new URL('/auth/v1/user', settings.projectUrl), {
      headers: { Authorization: `Bearer ${token}`, apikey: settings.publishableKey },
      // Workers on older compatibility dates reject redirect: 'error'.
      // Manual mode keeps credentials on the configured origin. The !ok check rejects redirects.
      redirect: 'manual', signal: AbortSignal.timeout(8000),
    });
    if (verified.status === 401 || verified.status === 403) return json({ error: 'Log in to apply.' }, 401);
    if (!verified.ok) return json({ error: 'Sign-in could not be verified.' }, 503);
    const user: unknown = await verified.json();
    if (!user || typeof user !== 'object' || !('id' in user) || typeof user.id !== 'string'
        || !('email_confirmed_at' in user) || typeof user.email_confirmed_at !== 'string'
        || !user.email_confirmed_at) {
      return json({ error: 'Log in with a verified email to apply.' }, 401);
    }
  } catch {
    return json({ error: 'Sign-in could not be verified.' }, 503);
  }

  const ids = [...new Set(new URL(request.url).searchParams.getAll('id'))];
  if (!ids.length) return json({ error: 'Choose a job to apply.' }, 400);
  const found = ids.flatMap((id) => Object.hasOwn(links, id) ? [[id, links[id]]] : []);
  return json({ links: Object.fromEntries(found) });
}
