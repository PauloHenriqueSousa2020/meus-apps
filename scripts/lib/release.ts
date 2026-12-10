import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { apkFileName, encodeMeta, releaseTag, type BuildMeta } from '../../shared/model.js';
import { createRelease, type ExistingReleases } from './github.js';
import { downloadFile, formatBytes, formatDateBR, log, mask, run, warn } from './util.js';

interface ApkInfo {
  application?: { icon?: unknown[] };
}
const require = createRequire(import.meta.url);
const ApkParser = require('app-info-parser/src/apk') as new (path: string) => { parse(): Promise<ApkInfo> };

/** Ícone padrão do Expo (quando o app.json não define um): tratado como "sem ícone". */
const EXPO_DEFAULT_ICONS = new Set([
  '90e6b9fb52e629de7c346100fc9c851c2a99bb2dbb16eda7a0bc47c0e7163c3d',
  '4344a3b3932051e9ce30b00c0854a053e8380872e7e5aff617523aa686382cf2',
  '8bd68d4b966a5f67c523baffbf82af271c7ef966f7ba5948fdc99d0d29dfdbd6',
  '6d79f58ef23d445562e73784a4e171a48567a3a0c83a74079b97d6a5b09ad851',
  '4f66325ccbfa66c920e3f15cd781b438aefef5c9a1baddf917f74ba1217ff14c',
]);

export interface PublishInput {
  slug: string;
  name: string;
  version: string;
  versionCode: string | null;
  buildId: string;
  buildDate: string;
  apkUrl: string;
  expoUrl: string | null;
  profile: string | null;
  commit: string | null;
  changelog: string;
  iconUrl: string | null;
  source: BuildMeta['source'];
}

export type PublishResult = 'created' | 'duplicate';

/** Baixa o APK, extrai o ícone e cria o Release. Não duplica. */
export async function publishBuild(input: PublishInput, existing: ExistingReleases, baseDir: string): Promise<PublishResult> {
  const tag = releaseTag(input.slug, input.version, input.buildId);
  if (existing.tags.has(tag) || existing.buildIds.has(input.buildId)) return 'duplicate';

  const workDir = join(baseDir, tag);
  await mkdir(workDir, { recursive: true });
  try {
    const fileName = apkFileName(input.name, input.version);
    const apkPath = join(workDir, fileName);
    mask(input.apkUrl);
    log(`  baixando ${fileName}...`);
    const { bytes, sha256 } = await downloadFile(input.apkUrl, apkPath);
    log(`  ${formatBytes(bytes)} baixados`);

    if (existing.sha256.has(sha256)) {
      log('  este arquivo já existe em outro release (mesmo conteúdo), pulando');
      return 'duplicate';
    }

    const files = [apkPath];
    const icon = await getIcon(input.iconUrl, apkPath, workDir);
    if (icon) files.push(icon);

    const meta: BuildMeta = {
      v: 1,
      slug: input.slug,
      name: input.name,
      version: input.version,
      versionCode: input.versionCode,
      buildId: input.buildId,
      buildDate: input.buildDate,
      expoUrl: input.expoUrl,
      profile: input.profile,
      commit: input.commit,
      changelog: input.changelog,
      sha256,
      source: input.source,
    };

    await createRelease({
      tag,
      title: `${input.name} ${input.version}`,
      notes: releaseNotes(meta, bytes),
      files,
      workDir,
    });

    existing.tags.add(tag);
    existing.buildIds.add(input.buildId);
    existing.sha256.add(sha256);
    log(`  release criado: ${tag}`);
    return 'created';
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

function releaseNotes(meta: BuildMeta, bytes: number): string {
  const lines = [
    `## ${meta.name} ${meta.version}`,
    '',
    `- **App:** ${meta.name} (\`${meta.slug}\`)`,
    `- **Versão:** ${meta.version}${meta.versionCode ? ` (código ${meta.versionCode})` : ''}`,
    `- **Data do build:** ${formatDateBR(meta.buildDate)} (horário de Brasília)`,
    `- **Tamanho:** ${formatBytes(bytes)}`,
  ];
  if (meta.profile) lines.push(`- **Perfil EAS:** ${meta.profile}`);
  if (meta.expoUrl) lines.push(`- **Build no Expo:** ${meta.expoUrl}`);
  if (meta.commit) lines.push(`- **Commit:** \`${meta.commit.slice(0, 7)}\``);
  if (meta.source === 'manual') lines.push('- **Origem:** adicionado manualmente');
  lines.push('', '### O que mudou', '', meta.changelog.trim() || '_Sem descrição._', '', encodeMeta(meta), '');
  return lines.join('\n');
}

/** Ícone do app: primeiro o do Expo; se não houver, extrai do próprio APK. */
async function getIcon(iconUrl: string | null, apkPath: string, workDir: string): Promise<string | null> {
  if (iconUrl) {
    try {
      const res = await fetch(iconUrl);
      const type = res.headers.get('content-type') ?? '';
      if (res.ok && type.startsWith('image/')) {
        const ext = type.includes('webp') ? 'webp' : type.includes('jpeg') ? 'jpg' : 'png';
        const dest = join(workDir, `icon.${ext}`);
        await writeFile(dest, Buffer.from(await res.arrayBuffer()));
        return dest;
      }
    } catch {
      // segue para a extração do APK
    }
  }
  try {
    // O Expo encurta os nomes dos recursos (res/-6.webp), então o ícone é achado pela tabela de recursos.
    const parsed = await new ApkParser(apkPath).parse();
    const candidates = (parsed.application?.icon ?? []).filter(
      (p): p is string => typeof p === 'string' && /\.(png|webp)$/i.test(p),
    );
    const extracted = join(workDir, 'extracted-icon');
    await mkdir(extracted, { recursive: true });
    let best: { entry: string; size: number; source: string } | null = null;
    let sawDefault = false;
    for (const entry of candidates) {
      await run('unzip', ['-o', '-q', apkPath, entry, '-d', extracted]);
      const source = join(extracted, entry);
      const data = await readFile(source);
      if (EXPO_DEFAULT_ICONS.has(createHash('sha256').update(data).digest('hex'))) {
        sawDefault = true;
        continue;
      }
      if (!best || data.length > best.size) best = { entry, size: data.length, source };
    }
    if (!best) {
      if (sawDefault) log('  o app usa o ícone padrão do Expo; o site mostrará as iniciais');
      return null;
    }
    const dest = join(workDir, `icon.${best.entry.toLowerCase().endsWith('.webp') ? 'webp' : 'png'}`);
    await copyFile(best.source, dest);
    return dest;
  } catch (err) {
    warn(`não consegui extrair o ícone do APK (${err instanceof Error ? err.message : 'erro'}); o site usará as iniciais`);
    return null;
  }
}
