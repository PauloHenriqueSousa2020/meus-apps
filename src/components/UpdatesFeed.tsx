import type { AppEntry, AppVersion } from '../../shared/model';
import { isEmptyChangelog } from '../../shared/model';
import { dayLabel, isRecent, relativeDate, timeOfDay } from '../lib/format';
import { Link } from '../lib/router';
import { AppIcon } from './AppIcon';
import { Changelog } from './Changelog';
import { DownloadButton } from './DownloadButton';

export interface Update {
  app: AppEntry;
  version: AppVersion;
}

/** Todas as versões de todos os apps, da mais nova para a mais antiga. */
export function allUpdates(apps: AppEntry[]): Update[] {
  return apps
    .flatMap((app) => app.versions.map((version) => ({ app, version })))
    .sort((a, b) => b.version.buildDate.localeCompare(a.version.buildDate));
}

function UpdateItem({ update, compact }: { update: Update; compact: boolean }) {
  const { app, version } = update;
  const isLatest = app.latest.tag === version.tag;
  return (
    <li className="update">
      <Link href={`/app/${app.slug}`} className="update__head">
        <AppIcon name={app.name} url={app.iconUrl} size={40} />
        <div className="update__title">
          <p>
            <strong>{app.name}</strong> <span className="update__version">{version.version}</span>
            {isLatest && isRecent(version.buildDate) && <span className="chip chip--lime">novo</span>}
          </p>
          <p className="update__when">{compact ? relativeDate(version.buildDate) : timeOfDay(version.buildDate)}</p>
        </div>
      </Link>
      <Changelog text={version.changelog} compact={compact} />
      {!compact && <DownloadButton app={app} version={version} size="sm" />}
    </li>
  );
}

/** Resumo para a página inicial: as últimas atualizações que têm descrição. */
export function UpdatesPreview({ apps, limit = 4 }: { apps: AppEntry[]; limit?: number }) {
  const updates = allUpdates(apps)
    .filter((u) => !isEmptyChangelog(u.version.changelog))
    .slice(0, limit);
  if (updates.length === 0) return null;
  return (
    <section className="updates">
      <div className="updates__header">
        <h2>Novidades</h2>
        <Link href="/novidades" className="link-quiet">Ver todas</Link>
      </div>
      <ul className="updates__list">
        {updates.map((u) => (
          <UpdateItem key={u.version.tag} update={u} compact />
        ))}
      </ul>
    </section>
  );
}

/** Lista completa, agrupada por dia. */
export function UpdatesTimeline({ apps }: { apps: AppEntry[] }) {
  const groups: { label: string; items: Update[] }[] = [];
  for (const u of allUpdates(apps)) {
    const label = dayLabel(u.version.buildDate);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(u);
    else groups.push({ label, items: [u] });
  }
  return (
    <div className="timeline">
      {groups.map((g) => (
        <section key={g.label} className="timeline__day">
          <h2>{g.label}</h2>
          <ul className="updates__list">
            {g.items.map((u) => (
              <UpdateItem key={u.version.tag} update={u} compact={false} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
