import { REPO_NAME, REPO_OWNER } from '../../shared/config';
import type { AppEntry } from '../../shared/model';
import { AppIcon } from '../components/AppIcon';
import { DownloadButton } from '../components/DownloadButton';
import { changelogHeadline } from '../components/Changelog';
import { ChevronIcon } from '../components/Icons';
import { InstallGuide } from '../components/InstallGuide';
import { SkeletonCards, StateBox } from '../components/States';
import { UpdatesPreview } from '../components/UpdatesFeed';
import { useApps } from '../lib/data';
import { isRecent, relativeDate } from '../lib/format';
import { Link } from '../lib/router';

function AppCard({ app }: { app: AppEntry }) {
  const href = `/app/${app.slug}`;
  const headline = changelogHeadline(app.latest.changelog);
  const recent = isRecent(app.latest.buildDate);
  return (
    <article className="card">
      <Link href={href} className="card__head card__link">
        <AppIcon name={app.name} url={app.iconUrl} />
        <div className="card__title">
          <h2>{app.name}</h2>
          <p className="card__meta">
            <span className="chip">v{app.latest.version}</span>
            {recent && <span className="chip chip--lime chip--tight">novo</span>}
            <span>{relativeDate(app.latest.buildDate)}</span>
          </p>
        </div>
        <span className="card__chev" aria-hidden><ChevronIcon /></span>
      </Link>
      {app.description && <p className="card__desc">{app.description}</p>}
      {headline && (
        <p className="card__news">
          <span>Novidade:</span> {headline}
        </p>
      )}
      <DownloadButton app={app} version={app.latest} />
      <Link href={href} className="card__more">
        Detalhes, QR code e versões anteriores
      </Link>
    </article>
  );
}

export function Home() {
  const state = useApps();

  return (
    <main className="page">
      <section className="intro">
        <h1>
          Apps para <span className="hl">Android</span>
        </h1>
        <p>Toque em “Baixar APK”, abra o arquivo e instale. Para atualizar, é só instalar a versão nova por cima.</p>
      </section>

      {state.status === 'loading' && <SkeletonCards />}

      {state.status === 'error' && (
        <StateBox
          kind="error"
          title="Não deu para carregar os apps"
          action={<button className="btn btn--primary" onClick={state.retry}>Tentar de novo</button>}
        >
          <p>{state.error}</p>
        </StateBox>
      )}

      {state.status === 'ready' && state.data.apps.length === 0 && (
        <StateBox kind="empty" title="Nenhum app publicado ainda">
          <p>
            Assim que um build Android terminar no Expo, ele aparece aqui sozinho (a sincronização roda a cada 30
            minutos).
          </p>
        </StateBox>
      )}

      {state.status === 'ready' && state.data.apps.length > 0 && (
        <div className="grid">
          {state.data.apps.map((app) => (
            <AppCard key={app.slug} app={app} />
          ))}
        </div>
      )}

      {state.status === 'ready' && <UpdatesPreview apps={state.data.apps} />}

      <InstallGuide />

      <footer className="footer">
        Arquivos guardados nos{' '}
        <a href={`https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`} target="_blank" rel="noopener">
          Releases do GitHub
        </a>
        .
      </footer>
    </main>
  );
}
