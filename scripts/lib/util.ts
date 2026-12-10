import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

export const isCI = process.env.GITHUB_ACTIONS === 'true';

/** Esconde um valor nos logs do GitHub Actions (tokens, URLs assinadas). */
export function mask(value: string | null | undefined): void {
  if (value && isCI) process.stdout.write(`::add-mask::${value}\n`);
}

export function log(msg: string): void {
  console.log(msg);
}

export function warn(msg: string): void {
  console.log(isCI ? `::warning::${msg}` : `AVISO: ${msg}`);
}

export function fail(msg: string): void {
  console.log(isCI ? `::error::${msg}` : `ERRO: ${msg}`);
}

export function group<T>(title: string, fn: () => Promise<T>): Promise<T> {
  if (isCI) console.log(`::group::${title}`);
  else console.log(`\n== ${title}`);
  return fn().finally(() => {
    if (isCI) console.log('::endgroup::');
  });
}

/** Executa um programa sem shell (evita injeção) e devolve stdout. */
export function run(cmd: string, args: string[], opts: { input?: string } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(cmd, args, { maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        // Não repassa a linha de comando (pode conter dados sensíveis), só o erro.
        reject(new Error(`${cmd} falhou: ${String(stderr || err.message).trim().slice(0, 800)}`));
      } else {
        resolve(stdout);
      }
    });
    if (opts.input !== undefined) {
      child.stdin?.end(opts.input);
    }
  });
}

/** Baixa um arquivo para o disco e confere se parece um APK (zip). Nunca imprime a URL. */
export async function downloadFile(url: string, dest: string): Promise<{ bytes: number; sha256: string }> {
  mask(url);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) {
    throw new Error(`download falhou (HTTP ${res.status})`);
  }
  await pipeline(Readable.fromWeb(res.body as unknown as WebReadableStream), createWriteStream(dest));
  const { size } = await stat(dest);
  if (size < 1024) throw new Error('arquivo baixado é pequeno demais para ser um APK');

  const hash = createHash('sha256');
  let header: Buffer | null = null;
  for await (const chunk of createReadStream(dest)) {
    const buf = chunk as Buffer;
    if (!header) header = buf.subarray(0, 2);
    hash.update(buf);
  }
  if (!header || header.toString('latin1') !== 'PK') {
    throw new Error('o arquivo baixado não é um APK válido (não é um zip)');
  }
  return { bytes: size, sha256: hash.digest('hex') };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function formatDateBR(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));
}
