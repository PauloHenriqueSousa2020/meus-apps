import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { apkFileName, encodeMeta, releaseTag, type BuildMeta } from '../../shared/model.js';
import { createRelease, type ExistingReleases } from './github.js';
import { downloadFile, formatBytes, formatDateBR, log, mask, run, warn } from './util.js';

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
    const listing = await run('unzip', ['-Z1', apkPath]);
    const entries = listing.split('\n').map((l) => l.trim());
    const densities = ['xxxhdpi', 'xxhdpi', 'xhdpi', 'hdpi', 'mdpi'];
    const pick = (base: string) => {
      for (const d of densities) {
        const found = entries.find((e) => new RegExp(`^res/mipmap-${d}(-v\\d+)?/${base}\\.(png|webp)$`).test(e));
        if (found) return found;
      }
      return undefined;
    };
    const entry = pick('ic_launcher') ?? pick('ic_launcher_round') ?? pick('ic_launcher_foreground');
    if (!entry) return null;
    const ext = entry.endsWith('.webp') ? 'webp' : 'png';
    const extracted = join(workDir, 'extracted-icon');
    await mkdir(extracted, { recursive: true });
    await run('unzip', ['-o', '-q', apkPath, entry, '-d', extracted]);
    const dest = join(workDir, `icon.${ext}`);
    await copyFile(join(extracted, entry), dest);
    return dest;
  } catch (err) {
    warn(`não consegui extrair o ícone do APK (${err instanceof Error ? err.message : 'erro'}); o site usará as iniciais`);
    return null;
  }
}
