/**
 * Configuração central do projeto "Meus Apps".
 * Edite aqui se mudar o nome do repositório ou quiser ajustar algum app.
 */

/** Dono e nome do repositório onde os APKs ficam (nos Releases). */
export const REPO_OWNER = 'PauloHenriqueSousa2020';
export const REPO_NAME = 'meus-apps';

/** Endereço do site (usado no aviso que o Expo manda quando um build termina). */
export const SITE_URL = 'https://meus-apps-livid.vercel.app';
export const EXPO_WEBHOOK_PATH = '/api/expo-webhook';

/** Conta do Expo de onde vêm os builds. */
export const EXPO_ACCOUNT = 'paulohenriquesousa';

export interface AppOverride {
  /** Nome exibido (por padrão vem do Expo). */
  name?: string;
  /** Link da versão web, mostrado para quem abre no iPhone. */
  webUrl?: string;
  /** URL de um ícone (por padrão usa o ícone salvo junto do release). */
  iconUrl?: string;
  /** Descrição curta exibida no cartão. */
  description?: string;
  /** true para esconder o app do site. */
  hidden?: boolean;
}

/**
 * Ajustes opcionais por app (chave = slug do projeto no Expo).
 * Apps novos da conta aparecem sozinhos, sem precisar estar aqui.
 */
export const APP_OVERRIDES: Record<string, AppOverride> = {
  'meu-treino': {
    name: 'Meu Treino',
    webUrl: 'https://meu-treino-app-weld.vercel.app',
  },
  'contas-do-mes': { name: 'Contas do Mês' },
  'lista-compras': { name: 'Lista de Compras' },
};
