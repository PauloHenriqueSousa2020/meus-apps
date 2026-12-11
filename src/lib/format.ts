const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso)).replace(/ de /g, ' ').replace('.', '');
}

export function formatDateTime(iso: string): string {
  return dateTimeFmt.format(new Date(iso)).replace(',', ' às');
}

/** Dias de calendário entre a data e hoje (no fuso do aparelho). */
function daysAgo(iso: string): number {
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.round((startOf(new Date()) - startOf(new Date(iso))) / 86_400_000);
}

export function relativeDate(iso: string): string {
  const days = daysAgo(iso);
  if (days <= 0) return 'hoje';
  if (days === 1) return 'ontem';
  if (days < 30) return `há ${days} dias`;
  return formatDate(iso);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** Atualizado há menos de 3 dias. */
export function isRecent(iso: string, days = 3): boolean {
  return Date.now() - new Date(iso).getTime() < days * 86_400_000;
}

/** "Hoje", "Ontem" ou a data, para agrupar a lista de novidades. */
export function dayLabel(iso: string): string {
  const days = daysAgo(iso);
  if (days <= 0) return 'Hoje';
  if (days === 1) return 'Ontem';
  return formatDate(iso);
}

export function timeOfDay(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
