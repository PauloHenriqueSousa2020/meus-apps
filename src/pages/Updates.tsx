import { BackIcon } from '../components/Icons';
import { SkeletonCards, StateBox } from '../components/States';
import { UpdatesTimeline } from '../components/UpdatesFeed';
import { useApps } from '../lib/data';
import { Link } from '../lib/router';

export function Updates() {
  const state = useApps();
  return (
    <main className="page">
      <Link href="/" className="back">
        <BackIcon /> Todos os apps
      </Link>
      <section className="intro intro--tight">
        <h1>Novidades</h1>
        <p>O que mudou em cada versão, da mais nova para a mais antiga.</p>
      </section>

      {state.status === 'loading' && <SkeletonCards count={2} />}
      {state.status === 'error' && (
        <StateBox
          kind="error"
          title="Não deu para carregar as novidades"
          action={<button className="btn btn--primary" onClick={state.retry}>Tentar de novo</button>}
        >
          <p>{state.error}</p>
        </StateBox>
      )}
      {state.status === 'ready' && state.data.apps.length === 0 && (
        <StateBox kind="empty" title="Nenhuma versão publicada ainda" />
      )}
      {state.status === 'ready' && state.data.apps.length > 0 && <UpdatesTimeline apps={state.data.apps} />}
    </main>
  );
}
