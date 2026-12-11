# Meus Apps

Site para baixar e instalar os APKs dos meus apps Android (Expo / EAS Build).

- Os APKs ficam guardados nos **[Releases](../../releases)** deste repositório (nunca no código).
- O GitHub Actions copia sozinho cada build Android novo do Expo para cá (a cada 30 minutos).
- O site (Vite + React + TypeScript, na Vercel) lê os Releases e mostra um cartão por app.

## Como funciona

```
EAS Build (perfil preview, APK) ──► workflow sync-builds (a cada 30 min)
                                        │ baixa o APK e cria um Release
                                        ▼
                         GitHub Releases (tag: meu-treino-v1.4.0-1a2b3c4d)
                                        │
                     /api/apps (Vercel, cache de 5 min) ──► site
```

- **Tag:** `<projeto>-v<versão>-<id curto do build>`, ex.: `meu-treino-v1.4.0-1a2b3c4d`.
- **Arquivo:** `Meu-Treino-1.4.0.apk` (+ `icon.png`, o ícone do app).
- **Corpo do release:** nome, versão, data do build, link do build no Expo, commit e o changelog
  (mensagem do commit / mensagem do build). No fim há um comentário invisível `<!-- meus-apps:{...} -->`
  com esses dados, que o site e a automação usam. Não apague esse comentário ao editar um release.
- **Sem duplicar:** antes de criar, confere a tag, o id do build e o hash (SHA-256) do arquivo.
- Projetos novos da conta `paulohenriquesousa` aparecem sozinhos.

## 1. Criar o EXPO_TOKEN (uma vez só)

1. Entre em <https://expo.dev> com a conta **paulohenriquesousa**.
2. Clique na sua foto → **Account settings** → **Access tokens**
   (link direto: <https://expo.dev/accounts/paulohenriquesousa/settings/access-tokens>).
3. Em **Personal access tokens** (ou crie um **Robot** com papel *Viewer*, que só lê), clique em
   **Create token**, dê o nome `meus-apps-github` e copie o valor (ele só aparece uma vez).

## 2. Guardar o token no GitHub

1. Neste repositório: **Settings** → **Secrets and variables** → **Actions**.
2. **New repository secret** → Nome: `EXPO_TOKEN` → Valor: o token copiado → **Add secret**.

Opcional, em **Variables** (mesma tela, aba *Variables*):

| Variável | Para quê | Exemplo |
|---|---|---|
| `BUILD_PROFILES` | Guardar só builds desses perfis do eas.json | `preview` |
| `EXPO_ACCOUNT` | Outra conta Expo | `paulohenriquesousa` |

Sem `BUILD_PROFILES`, todo build Android que gera **APK** é guardado (builds `.aab` de loja são ignorados).

## 3. Aviso do Expo ao terminar um build (recomendado)

O agendamento do GitHub ("a cada 30 min") não é garantido: em repositórios pouco movimentados ele
pode passar horas sem rodar. Por isso o Expo avisa o site quando um build termina, e o site
dispara o `sync-builds` na hora:

```
build termina no Expo ──► POST /api/expo-webhook (Vercel) ──► dispara sync-builds no GitHub
```

- O próprio `sync-builds` cadastra esse aviso (webhook de BUILD) em cada projeto da conta,
  inclusive nos projetos novos.
- Na Vercel, a variável **`GH_DISPATCH_TOKEN`** precisa existir. É um token *fine-grained* do GitHub:
  <https://github.com/settings/personal-access-tokens/new> → *Repository access: Only select
  repositories* → `meus-apps` → *Permissions → Actions: Read and write*. Cole o valor em
  **Vercel → meus-apps → Settings → Environment Variables** e faça um novo deploy.
- Para conferir: abra `https://meus-apps-livid.vercel.app/api/expo-webhook` no navegador.
  Deve aparecer "Pronto para receber avisos do Expo".
- Opcional: `EXPO_WEBHOOK_SECRET` (o mesmo valor na Vercel e nos Secrets do GitHub, passado ao
  passo "Sincronizar" do workflow) faz o site conferir a assinatura de cada aviso.
- O token vence na data escolhida ao criar. Quando vencer, os avisos param e o site volta a
  depender do agendamento: é só gerar outro e trocar na Vercel.

## 4. Rodar os workflows

**sync-builds** (automático a cada 30 min):
**Actions** → **sync-builds** → **Run workflow** para rodar na hora.
Ele traz todos os builds que ainda estão disponíveis no Expo (os links do Expo expiram em ~13 dias;
builds já expirados não podem mais ser copiados e aparecem como aviso no log).

**add-build** (manual, para um APK específico):
**Actions** → **add-build** → **Run workflow** e preencha:

- **projeto:** slug do Expo, ex.: `meu-treino`
- **versão:** ex.: `1.4.0`
- **URL do APK:** link `https://...` do arquivo `.apk`
- **notas:** o que mudou (opcional)
- **nome:** nome exibido, ex.: `Meu Treino` (opcional)
- **id do build no Expo** e **data do build** (opcionais): se vier de um build do Expo, informe o id
  (fica na URL da página do build) para o `sync-builds` reconhecer e não duplicar.

> Observações
> - Os logs nunca mostram o token nem as URLs dos arquivos (são mascarados).
> - O GitHub pausa agendamentos em repositórios sem nenhum commit há 60 dias. Se isso acontecer,
>   aparece um aviso em **Actions**: é só clicar em **Enable workflow**.

## Notas de cada versão ("O que mudou")

O site mostra as novidades na página inicial, na página de cada app e em `/novidades`.
O texto vem, nesta ordem:

1. Da mensagem do build: `eas build -p android --profile preview --message "Corrige o cronômetro"`.
2. Da mensagem do último commit do projeto, se o build não tiver mensagem.

Dica: escreva a primeira linha como título e as mudanças em lista, que o site formata:

```
Treinos favoritos e correções
- Marcar treino como favorito
- Cronômetro não zera ao trocar de app
```

Para **corrigir uma nota depois**, abra o release em **Releases → (versão) → Edit** e altere o texto
abaixo de `### O que mudou`. Não apague o comentário `<!-- meus-apps:... -->` no fim.
O site atualiza em até 5 minutos. Notas que só repetem o número da versão ("Versão 1.3.0")
aparecem como "Sem descrição das mudanças".

## Site

- Página inicial: um cartão por app, com ícone, última versão, data e botão **Baixar APK**.
- `/novidades`: tudo o que mudou em cada versão, de todos os apps, agrupado por dia.
- `/app/<projeto>`: versão atual, QR code, copiar link, histórico com changelog e tamanho de cada APK.
- `/baixar/<projeto>`: link curto que sempre baixa a versão mais recente (é o que o QR code usa).
- No iPhone mostra um aviso (APK não funciona no iOS) e o link da versão web, se houver.

Ajustes por app (nome, versão web, ícone, descrição, esconder) ficam em
[`shared/config.ts`](shared/config.ts).

### Vercel

O projeto da Vercel está ligado a este repositório: cada push na `main` publica o site.
Opcional: criar a variável de ambiente `GITHUB_TOKEN` na Vercel (um token *fine-grained* sem
nenhuma permissão, só leitura de repositórios públicos) para aumentar o limite da API do GitHub.
Sem ela o site funciona normalmente (há cache na Vercel e, se precisar, o navegador lê o GitHub direto).

### Desenvolvimento

```bash
npm install
npm run dev        # site + /api em http://localhost:5173
npm run build      # checa tipos e gera dist/
```

Tudo é TypeScript: o site (`src/`), as funções da Vercel (`api/`), os scripts da automação
(`scripts/`, rodados com `tsx`) e o código compartilhado (`shared/`).
