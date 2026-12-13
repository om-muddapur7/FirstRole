import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, transformWithEsbuild, type Plugin } from 'vite';
import { applicationLinks } from './server/apply';

const feedPath = new URL('./data/jobs.json', import.meta.url);
const endpointPath = new URL('./server/apply.ts', import.meta.url);

async function loadJobs() {
  try {
    const feed = JSON.parse(await readFile(feedPath, 'utf8')) as {
      updatedAt: string | null;
      jobs: { id: string; applyUrl: string; status: string }[];
    };
    const approved = feed.jobs.filter((job) => job.status === 'approved');
    const links = Object.fromEntries(approved.flatMap(({ id, applyUrl }) => {
      try {
        const url = new URL(applyUrl);
        return url.protocol === 'https:' && !url.username && !url.password ? [[id, url.href]] : [];
      } catch {
        return [];
      }
    }));
    return { publicFeed: { updatedAt: feed.updatedAt, jobs: approved.map(({ applyUrl: _url, ...job }) => job) }, links };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { publicFeed: { updatedAt: null, jobs: [] }, links: {} };
    }
    throw error;
  }
}

function jobFeed(settings: { projectUrl: string; publishableKey: string }): Plugin {
  function middleware(req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let path: string;
    try {
      path = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (/(?:^|[\/\\])_worker\.js(?:$|[\/\\])/i.test(path)) {
      res.writeHead(404).end();
      return;
    }
    if (path !== '/jobs.json' && path !== '/api/apply') {
      next();
      return;
    }
    void (async () => {
      const { publicFeed, links } = await loadJobs();
      const headers = new Headers();
      if (req.headers.authorization) headers.set('Authorization', req.headers.authorization);
      const response = path === '/jobs.json'
        ? Response.json(publicFeed, { headers: { 'Cache-Control': 'no-store' } })
        : await applicationLinks(new Request(url, { method: req.method, headers }), settings, links);
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.writeHead(response.status).end(await response.text());
    })().catch(next);
  }

  return {
    name: 'firstrole-job-feed',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
    async generateBundle() {
      const { publicFeed, links } = await loadJobs();
      const implementation = await readFile(endpointPath, 'utf8');
      const worker = `
${implementation}
const settings = ${JSON.stringify(settings)};
const links = ${JSON.stringify(links)};
export default {
  async fetch(request: Request, env: { ASSETS: { fetch(request: Request): Promise<Response> } }) {
    const path = new URL(request.url).pathname;
    if (path === '/api/apply') return applicationLinks(request, settings, links);
    return env.ASSETS.fetch(request);
  },
};
`;
      const { code } = await transformWithEsbuild(worker, '_worker.ts', { loader: 'ts', target: 'es2022' });
      this.emitFile({ type: 'asset', fileName: 'jobs.json', source: JSON.stringify(publicFeed) });
      this.emitFile({ type: 'asset', fileName: '_worker.js', source: code });
      this.emitFile({ type: 'asset', fileName: '_routes.json',
        source: JSON.stringify({ version: 1, include: ['/api/apply'], exclude: [] }) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), tailwindcss(), jobFeed({
      projectUrl: env.VITE_SUPABASE_URL?.trim() ?? '',
      publishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '',
    })],
    server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/_worker.js'] } },
  };
});
