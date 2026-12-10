import type { ReactNode } from 'react';
import { AlertIcon, BoxIcon } from './Icons';

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid" aria-busy="true" aria-label="Carregando apps">
      {Array.from({ length: count }, (_, i) => (
        <div className="card card--skeleton" key={i}>
          <div className="card__head">
            <div className="sk sk--icon" />
            <div className="sk-lines">
              <div className="sk sk--line" style={{ width: '60%' }} />
              <div className="sk sk--line sk--thin" style={{ width: '40%' }} />
            </div>
          </div>
          <div className="sk sk--btn" />
        </div>
      ))}
    </div>
  );
}

export function StateBox({
  kind,
  title,
  children,
  action,
}: {
  kind: 'empty' | 'error';
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={`state state--${kind}`} role={kind === 'error' ? 'alert' : undefined}>
      <div className="state__icon">{kind === 'error' ? <AlertIcon /> : <BoxIcon />}</div>
      <h2>{title}</h2>
      {children && <div className="state__text">{children}</div>}
      {action}
    </div>
  );
}
