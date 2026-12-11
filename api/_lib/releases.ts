import { REPO_NAME, REPO_OWNER } from '../../shared/config.js';
import { buildAppsPayload, type AppsPayload, type GitHubRelease } from '../../shared/model.js';

/**
 * Busca os Releases do repositório na API pública do GitHub.
 * - Usa ETag (respostas 304 não gastam o limite de requisições).
 * - Guarda o último resultado em memória e o reaproveita se o GitHub falhar.
 * - Se a variável GITHUB_TOKEN existir na Vercel, usa (limite bem maior). É opcional.
 */

const MEMORY_TTL_MS = 2 * 60 * 1000;
const MAX_PAGES = 5;

interface CacheState {
  etag: string | null;
  releases: GitHubRelease[] | null;
  payload: AppsPayload | null;
  fetchedAt: number;
}

const cache: CacheState = { etag: null, releases: null, payload: null, fetchedAt: 0 };

let tokenRejected = false;

function headers(etag?: string | null): Record<string, string> {
  const h: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'meus-apps-site',
  };
  const token = (process.env.GITHUB_TOKEN || process.env.GH_DISPATCH_TOKEN)?.trim();
  if (token && !tokenRejected) h.Authorization = `Bearer ${token}`;
  if (etag) h['If-None-Match'] = etag;
  return h;
}

async function fetchAllReleases(): Promise<GitHubRelease[] | 'not-modified'> {
  const base = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases?per_page=100`;
  let first = await fetch(`${base}&page=1`, { headers: headers(cache.etag) });
  if (first.status === 401 && !tokenRejected) {
    // Token inválido ou vencido: segue sem ele (o repositório é público).
    tokenRejected = true;
    first = await fetch(`${base}&page=1`, { headers: headers(cache.etag) });
  }
  if (first.status === 304) return 'not-modified';
  if (!first.ok) {
    throw new Error(`GitHub respondeu ${first.status}`);
  }
  const etag = first.headers.get('etag');
  const all = (await first.json()) as GitHubRelease[];
  let page = 1;
  let link = first.headers.get('link') ?? '';
  while (link.includes('rel="next"') && page < MAX_PAGES) {
    page += 1;
    const res = await fetch(`${base}&page=${page}`, { headers: headers() });
    if (!res.ok) break;
    all.push(...((await res.json()) as GitHubRelease[]));
    link = res.headers.get('link') ?? '';
  }
  cache.etag = etag;
  return all;
}

export async function getAppsPayload(): Promise<{ payload: AppsPayload; stale: boolean }> {
  const now = Date.now();
  if (cache.payload && now - cache.fetchedAt < MEMORY_TTL_MS) {
    return { payload: cache.payload, stale: false };
  }
  try {
    const result = await fetchAllReleases();
    if (result !== 'not-modified') {
      cache.releases = result;
      cache.payload = buildAppsPayload(result);
    } else if (!cache.payload && cache.releases) {
      cache.payload = buildAppsPayload(cache.releases);
    }
    if (!cache.payload) {
      // 304 sem nada em memória (nova instância): busca de novo sem ETag.
      cache.etag = null;
      const fresh = await fetchAllReleases();
      if (fresh === 'not-modified') throw new Error('Resposta inesperada do GitHub');
      cache.releases = fresh;
      cache.payload = buildAppsPayload(fresh);
    }
    cache.fetchedAt = now;
    return { payload: cache.payload, stale: false };
  } catch (err) {
    if (cache.payload) return { payload: cache.payload, stale: true };
    throw err;
  }
}

export function json(data: unknown, init: { status?: number; cache?: string } = {}): Response {
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control':
        init.cache ?? 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600, stale-if-error=86400',
    },
  });
}
