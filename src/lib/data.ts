import { useCallback, useEffect, useState } from 'react';
import { REPO_NAME, REPO_OWNER } from '../../shared/config';
import { buildAppsPayload, type AppsPayload, type GitHubRelease } from '../../shared/model';

const STORAGE_KEY = 'meus-apps:cache:v1';

function readCache(): AppsPayload | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AppsPayload) : null;
  } catch {
    return null;
  }
}

function writeCache(data: AppsPayload): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // armazenamento indisponível: tudo bem
  }
}

/** Plano B: se a função da Vercel falhar, lê os Releases direto do GitHub pelo navegador. */
async function fetchFromGitHub(): Promise<AppsPayload> {
  const res = await fetch(`https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases?per_page=100`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  return buildAppsPayload((await res.json()) as GitHubRelease[]);
}

async function fetchApps(): Promise<AppsPayload> {
  try {
    const res = await fetch('/api/apps');
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = (await res.json()) as AppsPayload;
    if (!Array.isArray(data.apps)) throw new Error('resposta inválida');
    return data;
  } catch {
    return fetchFromGitHub();
  }
}

export type AppsState =
  | { status: 'loading'; data: null; error: null }
  | { status: 'ready'; data: AppsPayload; error: null; refreshing: boolean }
  | { status: 'error'; data: null; error: string };

let memory: AppsPayload | null = null;
let inflight: Promise<AppsPayload> | null = null;

/** Mostra o que já está salvo no aparelho na hora e atualiza em segundo plano. */
export function useApps(): AppsState & { retry: () => void } {
  const [state, setState] = useState<AppsState>(() => {
    const cached = memory ?? readCache();
    return cached
      ? { status: 'ready', data: cached, error: null, refreshing: !memory }
      : { status: 'loading', data: null, error: null };
  });

  const load = useCallback(() => {
    inflight ??= fetchApps().finally(() => {
      inflight = null;
    });
    inflight
      .then((data) => {
        memory = data;
        writeCache(data);
        setState({ status: 'ready', data, error: null, refreshing: false });
      })
      .catch(() => {
        setState((prev) =>
          prev.status === 'ready'
            ? { ...prev, refreshing: false }
            : { status: 'error', data: null, error: 'Não foi possível carregar os apps. Verifique sua internet.' },
        );
      });
  }, []);

  useEffect(() => {
    if (!memory) load();
  }, [load]);

  const retry = useCallback(() => {
    setState({ status: 'loading', data: null, error: null });
    load();
  }, [load]);

  return { ...state, retry };
}
