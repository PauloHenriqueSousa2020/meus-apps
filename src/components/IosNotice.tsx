import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AppEntry, AppVersion } from '../../shared/model';
import { AppleIcon, GlobeIcon } from './Icons';

type Open = (app: AppEntry, version: AppVersion) => void;
const Ctx = createContext<Open>(() => {});

export const useIosNotice = () => useContext(Ctx);

/** Tela de aviso para iPhone: APK não instala no iOS. */
export function IosNoticeProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ app: AppEntry; version: AppVersion } | null>(null);
  const open = useCallback<Open>((app, version) => setCurrent({ app, version }), []);
  const close = () => setCurrent(null);

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setCurrent(null);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [current]);

  return (
    <Ctx.Provider value={open}>
      {children}
      {current && (
        <div className="sheet-backdrop" onClick={close}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet__icon"><AppleIcon /></div>
            <h2 id="ios-title">Este app não funciona no iPhone</h2>
            <p>
              O arquivo <strong>.apk</strong> é só para celulares <strong>Android</strong>. No iPhone ele não abre nem
              instala.
            </p>
            {current.app.webUrl ? (
              <>
                <p>
                  Boa notícia: o <strong>{current.app.name}</strong> tem uma versão web que funciona no Safari. Dica:
                  depois de abrir, toque em Compartilhar → <em>Adicionar à Tela de Início</em>.
                </p>
                <a className="btn btn--primary btn--lg" href={current.app.webUrl} target="_blank" rel="noopener">
                  <GlobeIcon /> <span>Abrir versão web</span>
                </a>
              </>
            ) : (
              <p className="muted">Este app ainda não tem versão para iPhone ou web.</p>
            )}
            <div className="sheet__actions">
              <a className="link-quiet" href={current.version.apk.url} onClick={close}>
                Baixar o APK mesmo assim
              </a>
              <button className="btn btn--ghost" onClick={close}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
