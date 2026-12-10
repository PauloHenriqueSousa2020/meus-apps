import type { MouseEvent } from 'react';
import type { AppEntry, AppVersion } from '../../shared/model';
import { formatBytes } from '../lib/format';
import { isIOS } from '../lib/platform';
import { DownloadIcon } from './Icons';
import { useIosNotice } from './IosNotice';

interface Props {
  app: AppEntry;
  version: AppVersion;
  size?: 'lg' | 'sm';
  label?: string;
}

export function DownloadButton({ app, version, size = 'lg', label = 'Baixar APK' }: Props) {
  const showIos = useIosNotice();
  const onClick = (e: MouseEvent) => {
    if (isIOS()) {
      e.preventDefault();
      showIos(app, version);
    }
  };
  if (size === 'sm') {
    return (
      <a className="btn btn--ghost btn--sm" href={version.apk.url} onClick={onClick} rel="noopener">
        <DownloadIcon size={18} /> Baixar
      </a>
    );
  }
  return (
    <a className="btn btn--primary btn--lg" href={version.apk.url} onClick={onClick} rel="noopener">
      <DownloadIcon />
      <span>{label}</span>
      <span className="btn__meta">{formatBytes(version.apk.size)}</span>
    </a>
  );
}
