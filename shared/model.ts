import { APP_OVERRIDES } from './config.js';

/** Metadados gravados (como comentário HTML) no corpo de cada Release. */
export interface BuildMeta {
  v: 1;
  slug: string;
  name: string;
  version: string;
  versionCode?: string | null;
  /** Id completo do build no EAS, ou "manual-..." para builds adicionados à mão. */
  buildId: string;
  /** Data ISO de conclusão do build. */
  buildDate: string;
  expoUrl?: string | null;
  profile?: string | null;
  commit?: string | null;
  changelog: string;
  sha256?: string | null;
  source: 'eas' | 'manual';
}

/** Versão de um app, pronta para o site. */
export interface AppVersion {
  tag: string;
  version: string;
  versionCode: string | null;
  buildId: string;
  buildDate: string;
  changelog: string;
  expoUrl: string | null;
  commit: string | null;
  releaseUrl: string;
  apk: {
    fileName: string;
    size: number;
    url: string;
    downloads: number;
  };
}

export interface AppEntry {
  slug: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  webUrl: string | null;
  latest: AppVersion;
  versions: AppVersion[];
}

export interface AppsPayload {
  apps: AppEntry[];
  generatedAt: string;
}

/** Formato mínimo de um Release vindo da API do GitHub. */
export interface GitHubRelease {
  tag_name: string;
  name: string | null;
  body: string | null;
  draft: boolean;
  html_url: string;
  published_at: string | null;
  created_at: string;
  assets: {
    name: string;
    size: number;
    browser_download_url: string;
    download_count: number;
  }[];
}

const MARKER_PREFIX = '<!-- meus-apps:';
const MARKER_SUFFIX = ' -->';

/** Gera o comentário invisível com os metadados (seguro mesmo com "-->" no changelog). */
export function encodeMeta(meta: BuildMeta): string {
  const json = JSON.stringify(meta)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e');
  return `${MARKER_PREFIX}${json}${MARKER_SUFFIX}`;
}

export function decodeMeta(body: string | null | undefined): BuildMeta | null {
  if (!body) return null;
  const start = body.lastIndexOf(MARKER_PREFIX);
  if (start === -1) return null;
  const end = body.indexOf(MARKER_SUFFIX, start + MARKER_PREFIX.length);
  if (end === -1) return null;
  try {
    const meta = JSON.parse(body.slice(start + MARKER_PREFIX.length, end)) as BuildMeta;
    if (!meta || typeof meta.slug !== 'string' || typeof meta.version !== 'string') return null;
    return meta;
  } catch {
    return null;
  }
}

/** "Meu Treino" + "1.4.0" -> "Meu-Treino-1.4.0.apk" (sem acentos nem símbolos). */
export function apkFileName(name: string, version: string): string {
  const clean = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9.]+/g, '-')
      .replace(/^-+|-+$/g, '');
  return `${clean(name) || 'app'}-${clean(version) || '0'}.apk`;
}

/** Tag do release: meu-treino-v1.4.0-1a2b3c4d */
export function releaseTag(slug: string, version: string, buildId: string): string {
  const v = version.replace(/[^0-9A-Za-z._-]+/g, '-');
  const short = buildId.replace(/^manual-/, 'm').replace(/[^0-9A-Za-z]/g, '').slice(0, 8);
  return `${slug}-v${v}-${short}`;
}

/** "meu-treino" -> "Meu Treino" (usado se não houver nome). */
export function titleFromSlug(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}

/** Remove do changelog linhas técnicas de commit (Co-Authored-By, Signed-off-by etc.). */
export function cleanChangelog(text: string | null | undefined): string {
  return (text ?? '')
    .split('\n')
    .filter((l) => !/^\s*(Co-Authored-By|Signed-off-by|Claude-Session|Change-Id):/i.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Texto "O que mudou" do release. Lê a seção visível do corpo do release (assim dá para
 * corrigir a nota editando o release no GitHub); se não houver, usa a dos metadados.
 */
export function releaseChangelog(body: string | null | undefined, fallback: string): string {
  const text = (body ?? '').replace(/\r\n?/g, '\n');
  const start = text.search(/^###\s+O que mudou\s*$/m);
  if (start !== -1) {
    const afterHeading = text.slice(start).replace(/^###[^\n]*\n/, '');
    const end = afterHeading.indexOf(MARKER_PREFIX);
    const section = (end === -1 ? afterHeading : afterHeading.slice(0, end)).trim();
    if (section && section !== '_Sem descrição._') return cleanChangelog(section);
    if (section === '_Sem descrição._') return '';
  }
  return cleanChangelog(fallback);
}

/** true se a nota não diz nada além do número da versão (ex.: "Versão 1.3.0"). */
export function isEmptyChangelog(text: string): boolean {
  const t = text.trim();
  return !t || /^(vers[aã]o|version|v)?\s*\d+(\.\d+)*\.?$/i.test(t);
}

/** Nome do app: ajuste em config.ts > nome do Expo (se não for só o slug) > slug formatado. */
export function displayName(slug: string, expoName?: string | null): string {
  const override = APP_OVERRIDES[slug]?.name;
  if (override) return override;
  if (expoName && expoName !== slug) return expoName;
  return titleFromSlug(slug);
}

/** Transforma a lista de Releases do GitHub na lista de apps do site. */
export function buildAppsPayload(releases: GitHubRelease[]): AppsPayload {
  const bySlug = new Map<string, { name: string; icon: string | null; versions: AppVersion[] }>();

  for (const rel of releases) {
    if (rel.draft) continue;
    const meta = decodeMeta(rel.body);
    if (!meta) continue;
    const apk = rel.assets.find((a) => a.name.toLowerCase().endsWith('.apk'));
    if (!apk) continue;
    const icon = rel.assets.find((a) => /^icon\.(png|webp|jpe?g)$/i.test(a.name)) ?? null;

    const version: AppVersion = {
      tag: rel.tag_name,
      version: meta.version,
      versionCode: meta.versionCode ?? null,
      buildId: meta.buildId,
      buildDate: meta.buildDate || rel.published_at || rel.created_at,
      changelog: releaseChangelog(rel.body, meta.changelog),
      expoUrl: meta.expoUrl ?? null,
      commit: meta.commit ?? null,
      releaseUrl: rel.html_url,
      apk: {
        fileName: apk.name,
        size: apk.size,
        url: apk.browser_download_url,
        downloads: apk.download_count,
      },
    };

    let entry = bySlug.get(meta.slug);
    if (!entry) {
      entry = { name: meta.name, icon: null, versions: [] };
      bySlug.set(meta.slug, entry);
    }
    entry.versions.push(version);
    // O ícone e o nome mais recentes vencem.
    const isNewest = entry.versions.every((v) => v.buildDate <= version.buildDate);
    if (isNewest) {
      entry.name = meta.name || entry.name;
      if (icon) entry.icon = icon.browser_download_url;
    } else if (!entry.icon && icon) {
      entry.icon = icon.browser_download_url;
    }
  }

  const apps: AppEntry[] = [];
  for (const [slug, entry] of bySlug) {
    const override = APP_OVERRIDES[slug] ?? {};
    if (override.hidden) continue;
    const versions = entry.versions.sort((a, b) => b.buildDate.localeCompare(a.buildDate));
    apps.push({
      slug,
      name: override.name ?? entry.name ?? titleFromSlug(slug),
      description: override.description ?? null,
      iconUrl: override.iconUrl ?? entry.icon,
      webUrl: override.webUrl ?? null,
      latest: versions[0]!,
      versions,
    });
  }
  // Apps atualizados recentemente primeiro.
  apps.sort((a, b) => b.latest.buildDate.localeCompare(a.latest.buildDate));

  return { apps, generatedAt: new Date().toISOString() };
}
