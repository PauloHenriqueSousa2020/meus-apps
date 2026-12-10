import { getAppsPayload, json } from './_lib/releases.js';

/** GET /api/apps — lista de apps e versões (cache de 5 min na CDN da Vercel). */
export async function GET(): Promise<Response> {
  try {
    const { payload, stale } = await getAppsPayload();
    return json(
      { ...payload, stale },
      stale ? { cache: 'public, max-age=30, s-maxage=60, stale-while-revalidate=600' } : {},
    );
  } catch (err) {
    console.error('Falha ao ler releases:', err instanceof Error ? err.message : err);
    return json(
      { error: 'Não foi possível carregar a lista de apps agora.' },
      { status: 502, cache: 'no-store' },
    );
  }
}
