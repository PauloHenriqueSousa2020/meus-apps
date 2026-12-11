import { mask } from './util.js';

/**
 * Cliente mínimo da API GraphQL do EAS (a mesma que o eas-cli usa).
 * Autentica com o EXPO_TOKEN (token de acesso pessoal ou de robô).
 */

const ENDPOINT = 'https://api.expo.dev/graphql';

export interface ExpoApp {
  id: string;
  slug: string;
  name: string;
  fullName: string;
  iconUrl: string | null;
}

export interface ExpoBuild {
  id: string;
  status: string;
  platform: string;
  distribution: string | null;
  buildProfile: string | null;
  appVersion: string | null;
  appBuildVersion: string | null;
  gitCommitHash: string | null;
  gitCommitMessage: string | null;
  message: string | null;
  createdAt: string;
  completedAt: string | null;
  expirationDate: string | null;
  artifacts: { buildUrl: string | null; applicationArchiveUrl: string | null } | null;
}

function token(): string {
  const t = process.env.EXPO_TOKEN?.trim();
  if (!t) {
    throw new Error(
      'EXPO_TOKEN não configurado. Crie em expo.dev > Account settings > Access tokens e salve em ' +
        'Settings > Secrets and variables > Actions do repositório.',
    );
  }
  mask(t);
  return t;
}

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token()}`,
      'expo-platform': 'android',
    },
    body: JSON.stringify({ query, variables }),
  });
  const text = await res.text();
  let body: { data?: T; errors?: { message: string }[] };
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`API do Expo respondeu HTTP ${res.status} sem JSON`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error('EXPO_TOKEN inválido ou sem acesso à conta. Gere um novo token no expo.dev.');
  }
  if (body.errors?.length) {
    throw new Error(`API do Expo: ${body.errors.map((e) => e.message).join('; ')}`);
  }
  if (!body.data) throw new Error(`API do Expo respondeu HTTP ${res.status} sem dados`);
  return body.data;
}

/** Todos os projetos da conta (projetos novos aparecem sozinhos). */
export async function listAccountApps(accountName: string): Promise<ExpoApp[]> {
  const query = /* GraphQL */ `
    query MeusAppsAccountApps($accountName: String!, $after: String) {
      account {
        byName(accountName: $accountName) {
          appsPaginated(first: 50, after: $after) {
            edges { node { id slug name fullName icon { url } } }
            pageInfo { hasNextPage endCursor }
          }
        }
      }
    }
  `;
  type Data = {
    account: {
      byName: {
        appsPaginated: {
          edges: { node: { id: string; slug: string; name: string; fullName: string; icon: { url: string } | null } }[];
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
        };
      };
    };
  };
  const apps: ExpoApp[] = [];
  let after: string | null = null;
  for (let i = 0; i < 20; i++) {
    const data: Data = await gql<Data>(query, { accountName, after });
    const page = data.account.byName.appsPaginated;
    for (const { node } of page.edges) {
      apps.push({
        id: node.id,
        slug: node.slug,
        name: node.name || node.slug,
        fullName: node.fullName,
        iconUrl: node.icon?.url ?? null,
      });
    }
    if (!page.pageInfo.hasNextPage || !page.pageInfo.endCursor) break;
    after = page.pageInfo.endCursor;
  }
  return apps;
}

/** Últimos builds Android concluídos de um projeto (equivale a `eas build:list --platform android --status finished`). */
export async function listFinishedAndroidBuilds(appId: string, limit = 20): Promise<ExpoBuild[]> {
  const query = /* GraphQL */ `
    query MeusAppsBuilds($appId: String!, $offset: Int!, $limit: Int!, $filter: BuildFilter) {
      app {
        byId(appId: $appId) {
          id
          builds(offset: $offset, limit: $limit, filter: $filter) {
            id
            status
            platform
            distribution
            buildProfile
            appVersion
            appBuildVersion
            gitCommitHash
            gitCommitMessage
            message
            createdAt
            completedAt
            expirationDate
            artifacts { buildUrl applicationArchiveUrl }
          }
        }
      }
    }
  `;
  type Data = { app: { byId: { builds: ExpoBuild[] } } };
  const data = await gql<Data>(query, {
    appId,
    offset: 0,
    limit,
    filter: { platform: 'ANDROID', status: 'FINISHED' },
  });
  return data.app.byId.builds ?? [];
}

export function expoBuildPageUrl(account: string, slug: string, buildId: string): string {
  return `https://expo.dev/accounts/${account}/projects/${slug}/builds/${buildId}`;
}

/** true se a URL do artefato aponta para um .apk (ignora .aab de loja). */
export function isApkUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    return new URL(url).pathname.toLowerCase().endsWith('.apk');
  } catch {
    return false;
  }
}

/**
 * Garante que o projeto avisa o site quando um build termina (webhook de BUILD).
 * Devolve 'created' se criou agora, 'exists' se já existia.
 */
export async function ensureBuildWebhook(appId: string, url: string, secret: string): Promise<'created' | 'exists'> {
  type ListData = { app: { byId: { webhooks: { id: string; url: string; event: string }[] } } };
  const list = await gql<ListData>(
    /* GraphQL */ `
      query MeusAppsWebhooks($appId: String!) {
        app { byId(appId: $appId) { webhooks(filter: { event: BUILD }) { id url event } } }
      }
    `,
    { appId },
  );
  if (list.app.byId.webhooks.some((w) => w.url === url)) return 'exists';
  await gql(
    /* GraphQL */ `
      mutation MeusAppsCreateWebhook($appId: String!, $webhookInput: WebhookInput!) {
        webhook { createWebhook(appId: $appId, webhookInput: $webhookInput) { id } }
      }
    `,
    { appId, webhookInput: { event: 'BUILD', url, secret } },
  );
  return 'created';
}
