import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Em desenvolvimento (npm run dev), atende /api/* e /baixar/* chamando as mesmas
 * funções que rodam na Vercel, para testar tudo localmente.
 */
function vercelApiInDev(): Plugin {
  return {
    name: 'vercel-api-in-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        let file: string | null = null;
        if (url.pathname === '/api/apps') file = '/api/apps.ts';
        if (url.pathname === '/api/download') file = '/api/download.ts';
        const baixar = url.pathname.match(/^\/baixar\/([^/]+)$/);
        if (baixar) {
          file = '/api/download.ts';
          url.pathname = '/api/download';
          url.searchParams.set('slug', decodeURIComponent(baixar[1]!));
        }
        if (!file) return next();
        // Só para testes locais: MOCK_RELEASES=arquivo.json usa releases falsos.
        const mock = process.env.MOCK_RELEASES;
        if (mock && file === '/api/apps.ts') {
          const { readFile } = await import('node:fs/promises');
          const model = (await server.ssrLoadModule('/shared/model.ts')) as typeof import('./shared/model');
          const releases = JSON.parse(await readFile(mock, 'utf8'));
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(model.buildAppsPayload(releases)));
          return;
        }
        try {
          const mod = (await server.ssrLoadModule(file)) as { GET: (r: Request) => Promise<Response> };
          const response = await mod.GET(new Request(url));
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          next(err as Error);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), vercelApiInDev()],
  build: {
    target: 'es2020',
    cssCodeSplit: true,
  },
});
