import { isEmptyChangelog } from '../../shared/model';

type Block = { kind: 'p'; text: string } | { kind: 'ul'; items: string[] };

/** Divide o texto em parágrafos e listas ("- item" ou "* item"). */
function parse(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const last = blocks[blocks.length - 1];
    if (bullet) {
      if (last?.kind === 'ul') last.items.push(bullet[1]!);
      else blocks.push({ kind: 'ul', items: [bullet[1]!] });
    } else if (raw.startsWith('  ') && last?.kind === 'ul') {
      // continuação de um item quebrado em duas linhas
      last.items[last.items.length - 1] += ` ${line}`;
    } else {
      blocks.push({ kind: 'p', text: line.replace(/^#+\s*/, '') });
    }
  }
  return blocks;
}

/** Notas da versão formatadas. `compact` limita a altura (usado nos resumos). */
export function Changelog({ text, compact = false }: { text: string; compact?: boolean }) {
  if (isEmptyChangelog(text)) {
    return <p className="changelog changelog--empty">Sem descrição das mudanças.</p>;
  }
  const blocks = parse(text);
  return (
    <div className={`changelog${compact ? ' changelog--compact' : ''}`}>
      {blocks.map((b, i) =>
        b.kind === 'p' ? (
          <p key={i} className={i === 0 && blocks.length > 1 ? 'changelog__title' : undefined}>
            {b.text}
          </p>
        ) : (
          <ul key={i}>
            {b.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

/** Primeira linha útil da nota (para o cartão). */
export function changelogHeadline(text: string): string | null {
  if (isEmptyChangelog(text)) return null;
  const first = text
    .split('\n')
    .map((l) => l.trim().replace(/^[-*•#]+\s*/, ''))
    .find(Boolean);
  return first ?? null;
}
