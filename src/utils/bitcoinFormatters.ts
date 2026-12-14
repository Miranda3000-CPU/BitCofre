import { SATS_PER_BTC } from '../constants/bitcofreDefaults';

export const PRIVACY_MASK = '••••••';

export function formatBtc(btc: number, hide = false): string {
  if (hide) return '•,••••••••';
  const safe = Number.isFinite(btc) ? btc : 0;
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 8,
    maximumFractionDigits: 8,
  }).format(safe);
}

export function formatSats(sats: number, hide = false, includeUnit = true): string {
  if (hide) return includeUnit ? '•••••• sats' : '••••••';
  const rounded = Math.round(Number.isFinite(sats) ? sats : 0);
  const formatted = new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 0,
  }).format(rounded);
  return includeUnit ? `${formatted} sats` : formatted;
}

export function btcToSats(btc: number): number {
  return Math.round((Number.isFinite(btc) ? btc : 0) * SATS_PER_BTC);
}

export function satsToBtc(sats: number): number {
  return (Number.isFinite(sats) ? sats : 0) / SATS_PER_BTC;
}

export function formatBrl(value: number, decimals = 2, hide = false): string {
  if (hide) return 'R$ •••••';
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatBrlCompact(value: number, hide = false): string {
  return formatBrl(value, 0, hide);
}

export function formatUsd(value: number, decimals = 0, hide = false): string {
  if (hide) return 'US$ •••••';
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatPercentSigned(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const prefix = safe > 0 ? '+' : '';
  return `${prefix}${new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(safe)}%`;
}

export function formatPercent(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe)}%`;
}

const SHORT_MONTHS = [
  'jan.',
  'fev.',
  'mar.',
  'abr.',
  'mai.',
  'jun.',
  'jul.',
  'ago.',
  'set.',
  'out.',
  'nov.',
  'dez.',
];

const FULL_MONTHS_UPPER = [
  'JANEIRO',
  'FEVEREIRO',
  'MARÇO',
  'ABRIL',
  'MAIO',
  'JUNHO',
  'JULHO',
  'AGOSTO',
  'SETEMBRO',
  'OUTUBRO',
  'NOVEMBRO',
  'DEZEMBRO',
];

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function formatDateLongPt(isoDate: string): string {
  if (!isoDate) return '-';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  const idx = Number(m) - 1;
  if (!y || idx < 0 || idx > 11 || !d) return isoDate;
  return `${d} de ${SHORT_MONTHS[idx]} de ${y}`;
}

export function formatDateBr(isoDate: string): string {
  if (!isoDate) return '-';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatMonthGroupHeader(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  if (!y || idx < 0 || idx > 11) return monthKey;
  return `${FULL_MONTHS_UPPER[idx]} DE ${y}`;
}

export function formatDurationFromMonths(totalMonths: number): string {
  if (!Number.isFinite(totalMonths) || totalMonths <= 0) return 'menos de 1 mês';
  const rounded = Math.ceil(totalMonths);
  const years = Math.floor(rounded / 12);
  const months = rounded % 12;
  if (years === 0) {
    return `${months} ${months === 1 ? 'mês' : 'meses'}`;
  }
  if (months === 0) {
    return `${years} ${years === 1 ? 'ano' : 'anos'}`;
  }
  return `${years} ${years === 1 ? 'ano' : 'anos'} e ${months} ${months === 1 ? 'mês' : 'meses'}`;
}
