import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { decodeMeta, type BuildMeta } from '../../shared/model.js';
import { run } from './util.js';

/** Operações no GitHub via `gh` (autenticado pelo GH_TOKEN do próprio workflow). */

export function repoSlug(): string {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) throw new Error('GITHUB_REPOSITORY não definido (rode dentro do GitHub Actions ou exporte a variável).');
  return repo;
}

export interface ExistingReleases {
  tags: Set<string>;
  buildIds: Set<string>;
  sha256: Set<string>;
  metas: BuildMeta[];
}

/** Lê todos os releases existentes para nunca duplicar (por tag, id do build ou hash do arquivo). */
export async function listExistingReleases(): Promise<ExistingReleases> {
  const out = await run('gh', [
    'api',
    `repos/${repoSlug()}/releases?per_page=100`,
    '--paginate',
    '--jq',
    '.[] | {tag: .tag_name, body: .body}',
  ]);
  const existing: ExistingReleases = { tags: new Set(), buildIds: new Set(), sha256: new Set(), metas: [] };
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    const { tag, body } = JSON.parse(line) as { tag: string; body: string | null };
    existing.tags.add(tag);
    const meta = decodeMeta(body);
    if (meta) {
      existing.metas.push(meta);
      existing.buildIds.add(meta.buildId);
      if (meta.sha256) existing.sha256.add(meta.sha256);
    }
  }
  return existing;
}

export async function createRelease(opts: {
  tag: string;
  title: string;
  notes: string;
  files: string[];
  workDir: string;
}): Promise<void> {
  const notesFile = join(opts.workDir, `${opts.tag}.notes.md`);
  await writeFile(notesFile, opts.notes, 'utf8');
  await run('gh', [
    'release',
    'create',
    opts.tag,
    '--repo',
    repoSlug(),
    '--title',
    opts.title,
    '--notes-file',
    notesFile,
    '--latest=false',
    ...opts.files,
  ]);
}
