/** Seção curta "Como instalar no Android". */
export function InstallGuide({ open = false }: { open?: boolean }) {
  return (
    <details className="guide" open={open}>
      <summary>
        <span>Como instalar no Android</span>
        <span className="guide__hint">3 passos</span>
      </summary>
      <ol className="guide__steps">
        <li>
          <strong>Baixe o APK</strong> e toque na notificação de download (ou abra pela pasta <em>Downloads</em>).
        </li>
        <li>
          <strong>Permita fontes desconhecidas.</strong> Se aparecer um aviso, toque em <em>Configurações</em> e ative{' '}
          <em>Permitir desta fonte</em> para o navegador (Chrome). Depois volte e toque em <em>Instalar</em>. Se o Play
          Protect perguntar, escolha <em>Mais detalhes → Instalar mesmo assim</em>.
        </li>
        <li>
          <strong>Para atualizar, instale por cima.</strong> Não desinstale a versão antiga: instalando a nova por cima,
          seus dados continuam no app.
        </li>
      </ol>
      <p className="guide__note">
        Só atualiza sem perder dados se o APK for da <strong>mesma série</strong> (mesmo app, assinado pela mesma conta
        no Expo). Se aparecer “App não instalado” ou “conflito com pacote existente”, o APK é de outra série: aí é
        preciso desinstalar o antigo, e os dados salvos só no celular se perdem.
      </p>
    </details>
  );
}
