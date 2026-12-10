import { StateBox } from '../components/States';
import { Link } from '../lib/router';

export function NotFound() {
  return (
    <main className="page">
      <StateBox kind="empty" title="Página não encontrada" action={<Link href="/" className="btn btn--primary">Ir para o início</Link>}>
        <p>O endereço pode estar errado ou o app foi removido.</p>
      </StateBox>
    </main>
  );
}
