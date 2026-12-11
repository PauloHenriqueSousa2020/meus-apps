import { createHmac, timingSafeEqual } from 'node:crypto';
import { REPO_NAME, REPO_OWNER } from '../shared/config.js';

/**
 * POST /api/expo-webhook — o Expo chama este endereço quando um build termina.
 * Se for um build Android concluído, dispara o workflow sync-builds na hora.
 *
 * Variáveis na Vercel:
 * - GH_DISPATCH_TOKEN (obrigatória): token do GitHub com permissão "Actions: Read and write"
 *   só no repositório meus-apps.
 * - EXPO_WEBHOOK_SECRET (opcional): se existir, confere a assinatura do Expo.
 *
 * Mesmo sem assinatura o risco é baixo: o endpoint só pede ao GitHub para rodar o sync,
 * que confere tudo direto na API do Expo, e o GitHub mantém no máximo uma execução na fila.
 */

interface ExpoBuildEvent {
  id?: string;
  platform?: string;
  status?: string;
  projectName?: string;
}

function validSignature(raw: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const expected = `sha1=${createHmac('sha1', secret).update(raw).digest('hex')}`;
  const a = Buffer.from(expected);
  const b = Buffer.from(header.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

const reply = (status: number, message: string) =>
  new Response(JSON.stringify({ message }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text();

  const secret = process.env.EXPO_WEBHOOK_SECRET;
  if (secret && !validSignature(raw, request.headers.get('expo-signature'), secret)) {
    return reply(401, 'Assinatura inválida.');
  }

  let event: ExpoBuildEvent;
  try {
    event = JSON.parse(raw) as ExpoBuildEvent;
  } catch {
    return reply(400, 'Corpo inválido.');
  }

  if (event.platform !== 'android' || event.status !== 'finished') {
    return reply(200, 'Ignorado (não é um build Android concluído).');
  }

  const token = process.env.GH_DISPATCH_TOKEN?.trim();
  if (!token) {
    console.error('GH_DISPATCH_TOKEN não configurado na Vercel.');
    return reply(500, 'Servidor sem GH_DISPATCH_TOKEN.');
  }

  const res = await fetch(
    `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/actions/workflows/sync-builds.yml/dispatches`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'meus-apps-site',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref: 'main' }),
    },
  );
  if (!res.ok) {
    console.error('GitHub recusou o disparo:', res.status, (await res.text()).slice(0, 200));
    return reply(502, `GitHub respondeu ${res.status}.`);
  }
  console.log(`sync-builds disparado pelo build ${event.id ?? '?'} (${event.projectName ?? '?'})`);
  return reply(202, 'sync-builds disparado.');
}

/** GET só para conferir se o endereço está no ar (mostra só o formato do token, nunca o valor). */
export function GET(): Response {
  const raw = process.env.GH_DISPATCH_TOKEN ?? '';
  const token = raw.trim();
  if (!token) return reply(200, 'Falta GH_DISPATCH_TOKEN na Vercel.');
  const format = token.startsWith('github_pat_')
    ? 'token fine-grained'
    : token.startsWith('ghp_')
      ? 'token classic'
      : 'formato desconhecido (não começa com github_pat_)';
  const extra = raw !== token ? ', com espaços ou quebras de linha nas pontas' : '';
  return reply(200, `Pronto para receber avisos do Expo. Token: ${format}, ${token.length} caracteres${extra}.`);
}
