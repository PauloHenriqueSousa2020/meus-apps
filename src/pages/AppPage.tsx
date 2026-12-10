import { lazy, Suspense, useState } from 'react';
import type { AppEntry, AppVersion } from '../../shared/model';
import { AppIcon } from '../components/AppIcon';
import { DownloadButton } from '../components/DownloadButton';
import { AppleIcon, BackIcon, CheckIcon, GlobeIcon, ShareIcon } from '../components/Icons';
import { InstallGuide } from '../components/InstallGuide';
import { StateBox } from '../components/States';
import { useApps } from '../lib/data';
import { formatBytes, formatDate, formatDateTime } from '../lib/format';
import { absoluteUrl, copyText, isIOS } from '../lib/platform';
import { Link } from '../lib/router';

const QrCode = lazy(() => import('../components/QrCode'));

function Changelog({ text }: { text: string }) {
  const clean = text.trim();
  if (!clean) return <p className="muted small">Sem descrição das mudanças.</p>;
  return <p className="changelog">{clean}</p>;
}

function CopyButton({ text, label, primary }: { text: string; label: string; primary?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className={`btn ${primary ? 'btn--outline' : 'btn--ghost btn--sm'}`}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 2200);
        }
      }}
    >
      {done ? <CheckIcon /> : <ShareIcon />}
      <span aria-live="polite">{done ? 'Link copiado!' : label}</span>
    </button>
  );
}

function VersionItem({ app, version, current }: { app: AppEntry; version: AppVersion; current: boolean }) {
  return (
    <li className="version">
      <div className="version__head">
        <div>
          <p className="version__name">
            Versão {version.version}
            {current && <span className="chip chip--lime">atual</span>}
          </p>
          <p className="version__meta">
            {formatDateTime(version.buildDate)} · {formatBytes(version.apk.size)}
            {version.versionCode ? ` · código ${version.versionCode}` : ''}
          </p>
        </div>
        <DownloadButton app={app} version={version} size="sm" />
      </div>
      <Changelog text={version.changelog} />
    </li>
  );
}

function SkeletonPage() {
  return (
    <div className="hero" aria-busy="true" aria-label="Carregando">
      <div className="hero__top">
        <div className="sk sk--icon sk--icon-lg" />
        <div className="sk-lines">
          <div className="sk sk--line" style={{ width: '70%', height: 22 }} />
          <div className="sk sk--line sk--thin" style={{ width: '50%' }} />
        </div>
      </div>
      <div className="sk sk--btn" />
    </div>
  );
}

export function AppPage({ slug }: { slug: string }) {
  const state = useApps();
  const app = state.status === 'ready' ? state.data.apps.find((a) => a.slug === slug) : undefined;

  return (
    <main className="page">
      <Link href="/" className="back">
        <BackIcon /> Todos os apps
      </Link>

      {state.status === 'loading' && <SkeletonPage />}

      {state.status === 'error' && (
        <StateBox
          kind="error"
          title="Não deu para carregar este app"
          action={<button className="btn btn--primary" onClick={state.retry}>Tentar de novo</button>}
        >
          <p>{state.error}</p>
        </StateBox>
      )}

      {state.status === 'ready' && !app && (
        <StateBox
          kind="empty"
          title="App não encontrado"
          action={<Link href="/" className="btn btn--primary">Ver todos os apps</Link>}
        >
          <p>
            Não há nenhuma versão publicada de <strong>{slug}</strong>. Pode ser que o primeiro build ainda esteja
            sendo copiado do Expo.
          </p>
        </StateBox>
      )}

      {app && <AppDetails app={app} />}
    </main>
  );
}

function AppDetails({ app }: { app: AppEntry }) {
  const latest = app.latest;
  const pageUrl = absoluteUrl(`/app/${app.slug}`);
  const downloadUrl = absoluteUrl(`/baixar/${app.slug}`);
  const ios = isIOS();

  return (
    <>
      <section className="hero">
        <div className="hero__top">
          <AppIcon name={app.name} url={app.iconUrl} size={76} />
          <div>
            <h1>{app.name}</h1>
            <p className="hero__meta">
              Versão <strong>{latest.version}</strong> · {formatDate(latest.buildDate)} · {formatBytes(latest.apk.size)}
            </p>
          </div>
        </div>

        {ios && (
          <div className="banner">
            <AppleIcon size={22} />
            <div>
              <strong>Você está num iPhone.</strong> O APK só funciona no Android.
              {app.webUrl && (
                <>
                  {' '}
                  <a href={app.webUrl} target="_blank" rel="noopener">Use a versão web</a>.
                </>
              )}
            </div>
          </div>
        )}

        <DownloadButton app={app} version={latest} label={`Baixar versão ${latest.version}`} />
        {app.webUrl && !ios && (
          <a className="btn btn--ghost btn--block" href={app.webUrl} target="_blank" rel="noopener">
            <GlobeIcon /> Abrir versão web
          </a>
        )}

        <div className="news">
          <h2>O que há de novo</h2>
          <Changelog text={latest.changelog} />
        </div>
      </section>

      <section className="share">
        <Suspense fallback={<div className="qr"><div className="qr__svg sk" /></div>}>
          <QrCode value={downloadUrl} label={`QR code para baixar ${app.name}`} />
        </Suspense>
        <div className="share__text">
          <h2>Instalar em outro celular</h2>
          <p className="muted">
            Aponte a câmera do Android para o código: ele baixa sempre a versão mais recente.
          </p>
          <CopyButton text={pageUrl} label="Copiar link para compartilhar" primary />
          <CopyButton text={downloadUrl} label="Copiar link direto do APK" />
        </div>
      </section>

      <InstallGuide />

      <section className="history">
        <h2>
          Histórico de versões <span className="count">{app.versions.length}</span>
        </h2>
        <ul className="versions">
          {app.versions.map((v, i) => (
            <VersionItem key={v.tag} app={app} version={v} current={i === 0} />
          ))}
        </ul>
      </section>
    </>
  );
}
