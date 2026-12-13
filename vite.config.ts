import { readFile } from 'node:fs/promises';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const feedPath = new URL('./data/jobs.json', import.meta.url);

async function readPublicFeed() {
  try {
    return await readFile(feedPath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return JSON.stringify({ updatedAt: null, jobs: [] });
    }
    throw error;
  }
}

function jobFeed(): Plugin {
  return {
    name: 'firstrole-job-feed',
    configureServer(server) {
      server.middlewares.use('/jobs.json', (_request, response, next) => {
        readPublicFeed().then((feed) => {
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.setHeader('Cache-Control', 'no-store');
          response.end(feed);
        }).catch(next);
      });
    },
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'jobs.json', source: await readPublicFeed() });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), jobFeed()],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**'] },
  },
});
