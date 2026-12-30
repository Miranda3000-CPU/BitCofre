import { HistoricalCdiPoint, HistoricalPricePoint } from '../types/bitcoin';

export type DcaFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface DcaContribution {
  date: string; // YYYY-MM-DD
  amountBrl: number;
  priceBrl: number;
  btc: number;
}

export interface DcaEvolutionPoint {
  date: string;
  investedBrl: number;
  btcValueBrl: number;
  cdiValueBrl: number | null;
  cashBrl: number;
}

export interface DcaSimulationResult {
  contributions: DcaContribution[];
  skippedDates: string[];
  contributionCount: number;
  totalInvestedBrl: number;
  totalBtc: number;
  totalSats: number;
  averagePriceBrl: number;
  currentPriceBrl: number;
  currentValueBrl: number;
  profitBrl: number;
  profitPercent: number;
  /** TIR anualizada em %; null quando o período é menor que 1 ano ou não converge. */
  xirrAnnualPercent: number | null;
  cdiValueBrl: number | null;
  cashValueBrl: number;
  evolution: DcaEvolutionPoint[];
}

const DAY_MS = 86_400_000;

function parseIsoDate(isoDate: string): Date | null {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return Number.isFinite(date.getTime()) ? date : null;
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Gera as datas de aporte entre start e end (inclusive).
 * Mensal: mantém o dia-âncora do início, limitado ao último dia de meses
 * mais curtos (ex.: 31/01 -> 28/02 -> 31/03).
 */
export function generateContributionDates(
  startIsoDate: string,
  endIsoDate: string,
  frequency: DcaFrequency
): string[] {
  const start = parseIsoDate(startIsoDate);
  const end = parseIsoDate(endIsoDate);
  if (!start || !end || start.getTime() > end.getTime()) return [];

  const dates: string[] = [];
  if (frequency === 'monthly') {
    const anchorDay = start.getUTCDate();
    let year = start.getUTCFullYear();
    let month = start.getUTCMonth();
    for (;;) {
      const day = Math.min(anchorDay, daysInMonth(year, month));
      const current = new Date(Date.UTC(year, month, day));
      if (current.getTime() > end.getTime()) break;
      dates.push(toIsoDate(current));
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
    }
    return dates;
  }

  const stepDays = frequency === 'daily' ? 1 : frequency === 'weekly' ? 7 : 14;
  for (let ts = start.getTime(); ts <= end.getTime(); ts += stepDays * DAY_MS) {
    dates.push(toIsoDate(new Date(ts)));
  }
  return dates;
}

/** Último preço conhecido até a data (carry-forward); null se a série começa depois. */
export function priceOnOrBefore(
  sortedPrices: HistoricalPricePoint[],
  isoDate: string
): number | null {
  let lo = 0;
  let hi = sortedPrices.length - 1;
  let found: number | null = null;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (sortedPrices[mid].date <= isoDate) {
      found = sortedPrices[mid].btcBrl;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found !== null && found > 0 ? found : null;
}

interface CashFlow {
  date: string;
  amountBrl: number;
}

/**
 * TIR anualizada (XIRR) por bisseção. Retorna % ao ano ou null se o
 * período for menor que 365 dias ou não houver raiz no intervalo.
 */
export function computeXirrAnnualPercent(
  contributions: CashFlow[],
  finalValueBrl: number,
  endIsoDate: string
): number | null {
  if (contributions.length === 0 || !(finalValueBrl > 0)) return null;
  const first = parseIsoDate(contributions[0].date);
  const end = parseIsoDate(endIsoDate);
  if (!first || !end) return null;
  const spanDays = (end.getTime() - first.getTime()) / DAY_MS;
  if (spanDays < 365) return null;

  const flows = contributions
    .map((c) => {
      const date = parseIsoDate(c.date);
      return date
        ? { years: (date.getTime() - first.getTime()) / (365.25 * DAY_MS), amount: -c.amountBrl }
        : null;
    })
    .filter((f): f is { years: number; amount: number } => f !== null);
  flows.push({ years: spanDays / 365.25, amount: finalValueBrl });

  const npv = (rate: number) =>
    flows.reduce((sum, f) => sum + f.amount / Math.pow(1 + rate, f.years), 0);

  let low = -0.9999;
  let high = 100;
  if (!(npv(low) > 0) || !(npv(high) < 0)) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2;
    if (npv(mid) > 0) low = mid;
    else high = mid;
  }
  return ((low + high) / 2) * 100;
}

/**
 * Valor acumulado no CDI: cada aporte rende pelas taxas diárias da série
 * (BCB SGS 12, % a.d.) posteriores à data do aporte até a data de avaliação.
 * Usa somas prefixadas em log para ser O(n log n).
 */
export function buildCdiAccumulator(cdiSeries: HistoricalCdiPoint[]) {
  const sorted = [...cdiSeries]
    .filter((p) => Number.isFinite(p.dailyRatePct) && p.dailyRatePct >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const prefixLog: number[] = [0];
  for (const point of sorted) {
    prefixLog.push(prefixLog[prefixLog.length - 1] + Math.log1p(point.dailyRatePct / 100));
  }
  const logUntil = (isoDate: string): number => {
    let lo = 0;
    let hi = sorted.length - 1;
    let idx = -1;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (sorted[mid].date <= isoDate) {
        idx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return prefixLog[idx + 1];
  };
  return {
    hasData: sorted.length > 0,
    valueAt(contributions: CashFlow[], atIsoDate: string): number | null {
      if (sorted.length === 0) return null;
      const target = logUntil(atIsoDate);
      let total = 0;
      for (const c of contributions) {
        if (c.date > atIsoDate) continue;
        total += c.amountBrl * Math.exp(target - logUntil(c.date));
      }
      return total;
    },
  };
}

export interface SimulateDcaInput {
  amountBrl: number;
  frequency: DcaFrequency;
  startIsoDate: string;
  endIsoDate: string;
  /** Série diária de preços BTC/BRL (qualquer ordem). */
  prices: HistoricalPricePoint[];
  /** Preço atual para valorar o acumulado; padrão: último preço da série. */
  currentPriceBrl?: number;
  /** Série diária do CDI (BCB SGS 12); opcional. */
  cdiSeries?: HistoricalCdiPoint[];
}

export function simulateDca(input: SimulateDcaInput): DcaSimulationResult {
  const prices = [...input.prices]
    .filter((p) => p.date && Number.isFinite(p.btcBrl) && p.btcBrl > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const amount = Number.isFinite(input.amountBrl) && input.amountBrl > 0 ? input.amountBrl : 0;
  const dates =
    amount > 0
      ? generateContributionDates(input.startIsoDate, input.endIsoDate, input.frequency)
      : [];

  const contributions: DcaContribution[] = [];
  const skippedDates: string[] = [];
  for (const date of dates) {
    const price = priceOnOrBefore(prices, date);
    if (price === null) {
      skippedDates.push(date);
      continue;
    }
    contributions.push({ date, amountBrl: amount, priceBrl: price, btc: amount / price });
  }

  const totalInvestedBrl = contributions.reduce((s, c) => s + c.amountBrl, 0);
  const totalBtc = contributions.reduce((s, c) => s + c.btc, 0);
  const lastPrice = prices.length > 0 ? prices[prices.length - 1].btcBrl : 0;
  const currentPriceBrl =
    input.currentPriceBrl && input.currentPriceBrl > 0 ? input.currentPriceBrl : lastPrice;
  const currentValueBrl = totalBtc * currentPriceBrl;
  const profitBrl = currentValueBrl - totalInvestedBrl;

  const cdi = buildCdiAccumulator(input.cdiSeries ?? []);

  let investedSoFar = 0;
  let btcSoFar = 0;
  const evolution: DcaEvolutionPoint[] = contributions.map((c, idx) => {
    investedSoFar += c.amountBrl;
    btcSoFar += c.btc;
    return {
      date: c.date,
      investedBrl: investedSoFar,
      btcValueBrl: btcSoFar * c.priceBrl,
      cdiValueBrl: cdi.valueAt(contributions.slice(0, idx + 1), c.date),
      cashBrl: investedSoFar,
    };
  });
  if (contributions.length > 0 && input.endIsoDate > contributions[contributions.length - 1].date) {
    evolution.push({
      date: input.endIsoDate,
      investedBrl: totalInvestedBrl,
      btcValueBrl: currentValueBrl,
      cdiValueBrl: cdi.valueAt(contributions, input.endIsoDate),
      cashBrl: totalInvestedBrl,
    });
  }

  return {
    contributions,
    skippedDates,
    contributionCount: contributions.length,
    totalInvestedBrl,
    totalBtc,
    totalSats: Math.round(totalBtc * 100_000_000),
    averagePriceBrl: totalBtc > 0 ? totalInvestedBrl / totalBtc : 0,
    currentPriceBrl,
    currentValueBrl,
    profitBrl,
    profitPercent: totalInvestedBrl > 0 ? (profitBrl / totalInvestedBrl) * 100 : 0,
    xirrAnnualPercent: computeXirrAnnualPercent(contributions, currentValueBrl, input.endIsoDate),
    cdiValueBrl: cdi.valueAt(contributions, input.endIsoDate),
    cashValueBrl: totalInvestedBrl,
    evolution,
  };
}
