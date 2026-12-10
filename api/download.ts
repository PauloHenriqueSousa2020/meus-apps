import { getAppsPayload, json } from './_lib/releases.js';

/**
 * GET /baixar/:slug  (reescrito para /api/download?slug=...)
 * Redireciona para o APK mais recente do app. É o link usado no QR code,
 * então ele sempre aponta para a última versão.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') ?? '').trim().toLowerCase();
  const tag = url.searchParams.get('tag');
  if (!slug) return json({ error: 'Informe o app.' }, { status: 400, cache: 'no-store' });

  try {
    const { payload } = await getAppsPayload();
    const app = payload.apps.find((a) => a.slug === slug);
    if (!app) {
      return Response.redirect(new URL(`/app/${encodeURIComponent(slug)}`, url.origin).toString(), 302);
    }
    const version = (tag && app.versions.find((v) => v.tag === tag)) || app.latest;
    return new Response(null, {
      status: 302,
      headers: {
        Location: version.apk.url,
        'Cache-Control': 'public, max-age=60, s-maxage=300',
      },
    });
  } catch {
    return json({ error: 'Não foi possível encontrar o download agora.' }, { status: 502, cache: 'no-store' });
  }
}
