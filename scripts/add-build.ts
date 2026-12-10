/**
 * add-build: adiciona na hora um APK específico como Release.
 * Entradas (variáveis de ambiente vindas do workflow): PROJETO, VERSAO, APK_URL, NOTAS,
 * e opcionais NOME, ID_BUILD_EXPO (id do build no Expo, evita duplicar com o sync) e DATA_BUILD (ISO).
 */
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP_OVERRIDES, EXPO_ACCOUNT } from '../shared/config.js';
import { cleanChangelog, displayName } from '../shared/model.js';
import { expoBuildPageUrl } from './lib/expo.js';
import { listExistingReleases } from './lib/github.js';
import { publishBuild } from './lib/release.js';
import { fail, log, mask } from './lib/util.js';

async function main(): Promise<void> {
  const slug = (process.env.PROJETO ?? '').trim().toLowerCase();
  const version = (process.env.VERSAO ?? '').trim().replace(/^v/i, '');
  const apkUrl = (process.env.APK_URL ?? '').trim();
  // O campo do formulário tem uma linha só: escreva \n para quebrar linha.
  const notes = (process.env.NOTAS ?? '').replace(/\\n/g, '\n').trim();
  const nameInput = (process.env.NOME ?? '').trim();
  const expoIdInput = (process.env.ID_BUILD_EXPO ?? '').trim().toLowerCase();
  const dateInput = (process.env.DATA_BUILD ?? '').trim();
  mask(apkUrl);

  if (!/^[a-z0-9][a-z0-9-_]*$/.test(slug)) throw new Error('Projeto inválido. Use o slug do Expo, ex.: meu-treino');
  if (!version) throw new Error('Informe a versão, ex.: 1.4.0');
  if (!/^https:\/\//i.test(apkUrl)) throw new Error('A URL do APK precisa começar com https://');
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  if (expoIdInput && !uuid.test(expoIdInput)) throw new Error('O id do build do Expo deve ter o formato 0e878981-9e33-4788-bb0d-c33fa34f936d');
  const buildDate = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(buildDate.getTime())) throw new Error('Data do build inválida. Use o formato 2026-12-10T18:55:24Z');

  const existing = await listExistingReleases();
  const previous = existing.metas.filter((m) => m.slug === slug).sort((a, b) => b.buildDate.localeCompare(a.buildDate))[0];
  const name = nameInput || APP_OVERRIDES[slug]?.name || previous?.name || displayName(slug);

  // Com o id do build do Expo, o sync-builds reconhece este release e não duplica.
  const buildId = expoIdInput || `manual-${Date.now().toString(36)}`;

  const workBase = await mkdtemp(join(tmpdir(), 'meus-apps-'));
  const result = await publishBuild(
    {
      slug,
      name,
      version,
      versionCode: null,
      buildId,
      buildDate: buildDate.toISOString(),
      apkUrl,
      expoUrl: expoIdInput ? expoBuildPageUrl(EXPO_ACCOUNT, slug, expoIdInput) : null,
      profile: expoIdInput ? 'preview' : null,
      commit: null,
      changelog: cleanChangelog(notes),
      iconUrl: null,
      source: 'manual',
    },
    existing,
    workBase,
  );
  log(result === 'created' ? `Pronto: ${name} ${version} adicionado.` : 'Esse APK já estava guardado; nada foi criado.');
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
