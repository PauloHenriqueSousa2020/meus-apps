import { Link } from '../lib/router';

export function Header() {
  return (
    <header className="header">
      <Link href="/" className="brand" aria-label="Meus Apps — início">
        <span className="brand__mark" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11m0 0-5-5m5 5 5-5M5 20h14" /></svg>
        </span>
        <span className="brand__name">Meus Apps</span>
      </Link>
      <Link href="/novidades" className="header__tag">Novidades</Link>
    </header>
  );
}
