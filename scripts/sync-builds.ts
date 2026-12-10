/**
 * sync-builds: procura builds Android (APK) concluídos em todos os projetos da conta Expo
 * e cria um Release no GitHub para cada um que ainda não foi guardado.
 *
 * Variáveis: EXPO_TOKEN (segredo), GH_TOKEN, GITHUB_REPOSITORY,
 * EXPO_ACCOUNT (opcional), BUILD_PROFILES (opcional, ex.: "preview"), BUILD_LIMIT (opcional).
 */
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXPO_ACCOUNT } from '../shared/config.js';
import { cleanChangelog, displayName } from '../shared/model.js';
import { expoBuildPageUrl, isApkUrl, listAccountApps, listFinishedAndroidBuilds } from './lib/expo.js';
import { listExistingReleases } from './lib/github.js';
import { publishBuild } from './lib/release.js';
import { fail, group, log, warn } from './lib/util.js';

async function main(): Promise<void> {
  const account = process.env.EXPO_ACCOUNT?.trim() || EXPO_ACCOUNT;
  const limit = Number(process.env.BUILD_LIMIT) || 20;
  const profiles = (process.env.BUILD_PROFILES ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const apps = await listAccountApps(account);
  log(`Conta ${account}: ${apps.length} projeto(s) — ${apps.map((a) => a.slug).join(', ') || 'nenhum'}`);

  const existing = await listExistingReleases();
  log(`Releases já guardados: ${existing.tags.size}`);

  const workBase = await mkdtemp(join(tmpdir(), 'meus-apps-'));
  let created = 0;
  let skipped = 0;
  let errors = 0;

  for (const app of apps) {
    await group(`${app.name} (${app.slug})`, async () => {
      let builds;
      try {
        builds = await listFinishedAndroidBuilds(app.id, limit);
      } catch (err) {
        errors++;
        fail(`${app.slug}: não consegui listar os builds — ${err instanceof Error ? err.message : err}`);
        return;
      }

      // Do mais antigo para o mais novo, para os releases ficarem em ordem.
      const candidates = builds
        .filter((b) => isApkUrl(b.artifacts?.applicationArchiveUrl))
        .filter((b) => profiles.length === 0 || (b.buildProfile && profiles.includes(b.buildProfile)))
        .sort((a, b) => (a.completedAt ?? a.createdAt).localeCompare(b.completedAt ?? b.createdAt));

      log(`${builds.length} build(s) Android concluído(s), ${candidates.length} APK(s) elegível(is)`);

      for (const build of candidates) {
        const version = build.appVersion || '0.0.0';
        const label = `${version} (${build.id.slice(0, 8)})`;
        if (existing.buildIds.has(build.id)) {
          skipped++;
          continue;
        }
        if (build.expirationDate && new Date(build.expirationDate).getTime() < Date.now()) {
          warn(`${app.slug} ${label}: o arquivo já expirou no Expo, não dá para guardar`);
          continue;
        }
        log(`Novo build ${label}`);
        try {
          const changelog = [build.message, build.gitCommitMessage]
            .map((s) => cleanChangelog(s))
            .filter((s, i, arr): s is string => !!s && arr.indexOf(s) === i)
            .join('\n\n');
          const result = await publishBuild(
            {
              slug: app.slug,
              name: displayName(app.slug, app.name),
              version,
              versionCode: build.appBuildVersion,
              buildId: build.id,
              buildDate: build.completedAt ?? build.createdAt,
              apkUrl: build.artifacts!.applicationArchiveUrl!,
              expoUrl: expoBuildPageUrl(account, app.slug, build.id),
              profile: build.buildProfile,
              commit: build.gitCommitHash,
              changelog,
              iconUrl: app.iconUrl,
              source: 'eas',
            },
            existing,
            workBase,
          );
          if (result === 'created') created++;
          else skipped++;
        } catch (err) {
          errors++;
          fail(`${app.slug} ${label}: ${err instanceof Error ? err.message : err}`);
        }
      }
    });
  }

  log(`\nResumo: ${created} novo(s), ${skipped} já existente(s), ${errors} erro(s).`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFile } = await import('node:fs/promises');
    await appendFile(
      process.env.GITHUB_STEP_SUMMARY,
      `### sync-builds\n\n| Novos | Já existentes | Erros |\n|---|---|---|\n| ${created} | ${skipped} | ${errors} |\n`,
    );
  }
  if (errors > 0) process.exitCode = 1;
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
