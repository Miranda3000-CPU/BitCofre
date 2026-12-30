import { BitcoinEntry, HistoricalPricePoint } from '../types/bitcoin';

/** Agregações puras dos gráficos complementares do Painel. */

function sortedEntries(entries: BitcoinEntry[]): BitcoinEntry[] {
  return [...entries]
    .filter((e) => e.date && Number.isFinite(e.btcQty) && e.btcQty > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface SatsAccumulationPoint {
  date: string;
  sats: number;
  btc: number;
}

/** Saldo líquido acumulado (compras - vendas) após cada lançamento. */
export function buildSatsAccumulation(entries: BitcoinEntry[]): SatsAccumulationPoint[] {
  let btc = 0;
  return sortedEntries(entries).map((entry) => {
    btc += entry.type === 'venda' ? -entry.btcQty : entry.btcQty;
    const safe = Math.max(0, btc);
    return { date: entry.date, btc: safe, sats: Math.round(safe * 100_000_000) };
  });
}

export interface MonthlyFlowPoint {
  month: string; // YYYY-MM
  comprasBrl: number;
  vendasBrl: number;
  liquidoBrl: number;
  aportes: number;
}

/** Fluxo mensal em reais: quanto entrou (compras) e saiu (vendas) por mês. */
export function buildMonthlyFlow(entries: BitcoinEntry[]): MonthlyFlowPoint[] {
  const byMonth = new Map<string, MonthlyFlowPoint>();
  for (const entry of sortedEntries(entries)) {
    const month = entry.date.slice(0, 7);
    const point = byMonth.get(month) ?? {
      month,
      comprasBrl: 0,
      vendasBrl: 0,
      liquidoBrl: 0,
      aportes: 0,
    };
    if (entry.type === 'venda') {
      point.vendasBrl += entry.brlTotal;
      point.liquidoBrl -= entry.brlTotal;
    } else {
      point.comprasBrl += entry.brlTotal;
      point.liquidoBrl += entry.brlTotal;
      point.aportes += 1;
    }
    byMonth.set(month, point);
  }
  return Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
}

export interface BuyPriceVsAveragePoint {
  date: string;
  precoCompraBrl: number;
  precoMedioBrl: number;
}

/**
 * Preço de cada compra comparado ao preço médio móvel logo após ela.
 * Vendas reduzem o saldo pelo custo médio (não alteram o médio), como no
 * custo de aquisição usado no restante do app.
 */
export function buildBuyPriceVsAverage(entries: BitcoinEntry[]): BuyPriceVsAveragePoint[] {
  let qty = 0;
  let cost = 0;
  const points: BuyPriceVsAveragePoint[] = [];
  for (const entry of sortedEntries(entries)) {
    if (entry.type === 'venda') {
      const avg = qty > 0 ? cost / qty : 0;
      const sold = Math.min(entry.btcQty, qty);
      qty -= sold;
      cost -= sold * avg;
      continue;
    }
    qty += entry.btcQty;
    cost += entry.brlTotal;
    points.push({
      date: entry.date,
      precoCompraBrl: entry.unitPriceBrl > 0 ? entry.unitPriceBrl : entry.brlTotal / entry.btcQty,
      precoMedioBrl: qty > 0 ? cost / qty : 0,
    });
  }
  return points;
}

export interface PlatformSharePoint {
  platform: string;
  sats: number;
  percent: number;
}

const VENUE_LABELS: Record<string, string> = {
  br_exchange: 'Exchange brasileira',
  br_self_p2p: 'P2P / autocustódia',
  foreign_exchange: 'Exchange estrangeira',
};

/** Saldo líquido por plataforma (ou tipo de venue, quando a plataforma não foi informada). */
export function buildPlatformShare(entries: BitcoinEntry[]): PlatformSharePoint[] {
  const byPlatform = new Map<string, number>();
  for (const entry of sortedEntries(entries)) {
    const label =
      entry.platform?.trim() ||
      (entry.venue ? VENUE_LABELS[entry.venue] : '') ||
      'Sem plataforma informada';
    const delta = entry.type === 'venda' ? -entry.btcQty : entry.btcQty;
    byPlatform.set(label, (byPlatform.get(label) ?? 0) + delta);
  }
  const rows = Array.from(byPlatform.entries())
    .map(([platform, btc]) => ({ platform, sats: Math.round(Math.max(0, btc) * 100_000_000) }))
    .filter((row) => row.sats > 0)
    .sort((a, b) => b.sats - a.sats);
  const total = rows.reduce((sum, row) => sum + row.sats, 0);
  return rows.map((row) => ({
    ...row,
    percent: total > 0 ? (row.sats / total) * 100 : 0,
  }));
}

export interface DrawdownPoint {
  date: string;
  drawdownPercent: number;
}

/** Distância percentual do preço em relação ao ATH, dia a dia (0% = no topo). */
export function buildDrawdownSeries(
  history: HistoricalPricePoint[],
  athBrl: number
): DrawdownPoint[] {
  if (!(athBrl > 0)) return [];
  return [...history]
    .filter((p) => p.date && Number.isFinite(p.btcBrl) && p.btcBrl > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p) => ({
      date: p.date,
      drawdownPercent: Math.min(0, (p.btcBrl / athBrl - 1) * 100),
    }));
}

export interface GoalProjection {
  currentBtc: number;
  targetBtc: number;
  remainingBtc: number;
  percent: number;
  /** Ritmo líquido médio de acumulação (BTC/mês) na janela recente. */
  paceBtcPerMonth: number;
  /** Meses estimados até a meta no ritmo atual; null sem ritmo positivo. */
  monthsToGoal: number | null;
}

/**
 * Projeção da meta pelo ritmo líquido de acumulação dos últimos 6 meses
 * de lançamentos (ou de todo o histórico, se ele for mais curto).
 */
export function buildGoalProjection(
  entries: BitcoinEntry[],
  targetBtc: number,
  todayIsoDate: string
): GoalProjection {
  const sorted = sortedEntries(entries);
  const currentBtc = Math.max(
    0,
    sorted.reduce((sum, e) => sum + (e.type === 'venda' ? -e.btcQty : e.btcQty), 0)
  );
  const remainingBtc = Math.max(0, targetBtc - currentBtc);

  const today = Date.parse(`${todayIsoDate.slice(0, 10)}T12:00:00Z`);
  const windowStart = today - 182.5 * 86_400_000;
  const recent = sorted.filter((e) => Date.parse(`${e.date}T12:00:00Z`) >= windowStart);
  const basis = recent.length > 0 ? recent : sorted;
  let paceBtcPerMonth = 0;
  if (basis.length > 0 && Number.isFinite(today)) {
    const firstTs = Date.parse(`${basis[0].date}T12:00:00Z`);
    const months = Math.max(1, (today - firstTs) / (30.44 * 86_400_000));
    const net = basis.reduce((sum, e) => sum + (e.type === 'venda' ? -e.btcQty : e.btcQty), 0);
    paceBtcPerMonth = net / months;
  }

  return {
    currentBtc,
    targetBtc,
    remainingBtc,
    percent: targetBtc > 0 ? Math.min(100, (currentBtc / targetBtc) * 100) : 0,
    paceBtcPerMonth,
    monthsToGoal:
      remainingBtc <= 0 ? 0 : paceBtcPerMonth > 0 ? remainingBtc / paceBtcPerMonth : null,
  };
}
