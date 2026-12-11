import { useEffect } from 'react';
import { Header } from './components/Header';
import { IosNoticeProvider } from './components/IosNotice';
import { AppPage } from './pages/AppPage';
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';
import { Updates } from './pages/Updates';
import { usePath } from './lib/router';

export function App() {
  const path = usePath().replace(/\/+$/, '') || '/';
  const appMatch = path.match(/^\/app\/([^/]+)$/);

  useEffect(() => {
    document.title = appMatch
      ? `${decodeURIComponent(appMatch[1]!)} · Meus Apps`
      : path === '/novidades'
        ? 'Novidades · Meus Apps'
        : 'Meus Apps';
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  let page;
  if (path === '/') page = <Home />;
  else if (path === '/novidades') page = <Updates />;
  else if (appMatch) page = <AppPage slug={decodeURIComponent(appMatch[1]!).toLowerCase()} />;
  else page = <NotFound />;

  return (
    <IosNoticeProvider>
      <Header />
      {page}
    </IosNoticeProvider>
  );
}
