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
import { createHash } from 'node:crypto';
import { EXPO_ACCOUNT, EXPO_WEBHOOK_PATH, SITE_URL } from '../shared/config.js';
import { cleanChangelog, displayName } from '../shared/model.js';
import { ensureBuildWebhook, expoBuildPageUrl, isApkUrl, listAccountApps, listFinishedAndroidBuilds } from './lib/expo.js';
import { listExistingReleases } from './lib/github.js';
import { publishBuild } from './lib/release.js';
import { fail, group, log, mask, warn } from './lib/util.js';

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

  // Aviso do Expo ao terminar cada build (dispara este sync na hora). WEBHOOKS=off desliga.
  const webhookUrl = `${SITE_URL}${EXPO_WEBHOOK_PATH}`;
  const webhookSecret =
    process.env.EXPO_WEBHOOK_SECRET?.trim() ||
    createHash('sha256').update(`meus-apps-webhook:${account}`).digest('hex').slice(0, 32);
  mask(process.env.EXPO_WEBHOOK_SECRET);
  if (process.env.WEBHOOKS !== 'off') {
    for (const app of apps) {
      try {
        const r = await ensureBuildWebhook(app.id, webhookUrl, webhookSecret);
        if (r === 'created') log(`${app.slug}: aviso de build concluído configurado no Expo`);
      } catch (err) {
        warn(`${app.slug}: não consegui configurar o aviso do Expo (${err instanceof Error ? err.message : err})`);
      }
    }
  }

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
          log(`${app.slug} ${label}: o arquivo já expirou no Expo, não dá para guardar`);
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
