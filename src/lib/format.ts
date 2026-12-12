export function formatCurrency(value: number | string | undefined | null): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDate(isoDate?: string | null): string {
  if (!isoDate) return '-';
  const clean = String(isoDate).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts;
    if (y.length === 4 && m.length === 2 && d.length === 2) {
      return `${d}/${m}/${y}`;
    }
  }
  const parsed = new Date(isoDate);
  if (!Number.isNaN(parsed.getTime())) {
    const day = String(parsed.getUTCDate()).padStart(2, '0');
    const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
    const year = parsed.getUTCFullYear();
    return `${day}/${month}/${year}`;
  }
  return String(isoDate);
}

export function formatDateTime(timestamp?: number | string | null): string {
  if (!timestamp) return '-';
  const num = typeof timestamp === 'number' ? timestamp : Number(timestamp);
  const date = Number.isNaN(num) ? new Date(timestamp) : new Date(num);
  if (Number.isNaN(date.getTime())) return String(timestamp);
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isDateOverdue(dueDate?: string | null, completed?: boolean): boolean {
  if (!dueDate || completed) return false;
  const clean = String(dueDate).split('T')[0];
  const today = new Date().toISOString().split('T')[0];
  return clean < today;
}
