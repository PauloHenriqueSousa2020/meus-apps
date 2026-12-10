/**
 * add-build: adiciona na hora um APK específico como Release.
 * Entradas (variáveis de ambiente vindas do workflow): PROJETO, VERSAO, APK_URL, NOTAS, NOME (opcional).
 */
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP_OVERRIDES } from '../shared/config.js';
import { titleFromSlug } from '../shared/model.js';
import { listExistingReleases } from './lib/github.js';
import { publishBuild } from './lib/release.js';
import { fail, log, mask } from './lib/util.js';

async function main(): Promise<void> {
  const slug = (process.env.PROJETO ?? '').trim().toLowerCase();
  const version = (process.env.VERSAO ?? '').trim().replace(/^v/i, '');
  const apkUrl = (process.env.APK_URL ?? '').trim();
  const notes = (process.env.NOTAS ?? '').trim();
  const nameInput = (process.env.NOME ?? '').trim();
  mask(apkUrl);

  if (!/^[a-z0-9][a-z0-9-_]*$/.test(slug)) throw new Error('Projeto inválido. Use o slug do Expo, ex.: meu-treino');
  if (!version) throw new Error('Informe a versão, ex.: 1.4.0');
  if (!/^https:\/\//i.test(apkUrl)) throw new Error('A URL do APK precisa começar com https://');

  const existing = await listExistingReleases();
  const previous = existing.metas.filter((m) => m.slug === slug).sort((a, b) => b.buildDate.localeCompare(a.buildDate))[0];
  const name = nameInput || APP_OVERRIDES[slug]?.name || previous?.name || titleFromSlug(slug);

  // Se a URL for de um build do Expo, aproveita o id do build (assim o sync não duplica).
  const easId = apkUrl.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  const buildId = easId ?? `manual-${Date.now().toString(36)}`;

  const workBase = await mkdtemp(join(tmpdir(), 'meus-apps-'));
  const result = await publishBuild(
    {
      slug,
      name,
      version,
      versionCode: null,
      buildId,
      buildDate: new Date().toISOString(),
      apkUrl,
      expoUrl: null,
      profile: null,
      commit: null,
      changelog: notes,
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
