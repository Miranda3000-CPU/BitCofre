import { HistoricalPricePoint } from '../types/bitcoin';
import { indexedDbRepository } from './indexedDbStorage';

/**
 * Histórico diário BTC/BRL para o Simulador DCA, sem chave de API.
 *
 * Fontes (nesta ordem):
 * 1. Binance — klines diários BTCBRL (preço direto em reais).
 * 2. Coinbase Exchange — fechamento diário BTC/USD convertido pela PTAX
 *    oficial do BCB (SGS série 1), com carry-forward em fins de semana.
 * 3. CoinGecko — market_chart BRL, apenas para janelas de até 365 dias
 *    (limite do plano público).
 *
 * O resultado fica em cache por até 12h para a mesma data inicial
 * (IndexedDB, store `cache`, com espelho no localStorage como fallback),
 * evitando repetir chamadas a cada ajuste do simulador.
 */

export interface DcaPriceHistoryResult {
  prices: HistoricalPricePoint[];
  source: string;
  fromCache: boolean;
}

const CACHE_KEY = 'bitcofre.dcaPriceHistory.v1';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

interface CacheEntry {
  startIsoDate: string;
  fetchedAt: number;
  source: string;
  prices: HistoricalPricePoint[];
}

function usableCache(entry: CacheEntry | null, startIsoDate: string): CacheEntry | null {
  if (!entry) return null;
  if (entry.startIsoDate > startIsoDate) return null;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) return null;
  if (!Array.isArray(entry.prices) || entry.prices.length === 0) return null;
  return entry;
}

async function readCache(startIsoDate: string): Promise<CacheEntry | null> {
  try {
    const fromDb = await indexedDbRepository.loadCache<CacheEntry>(CACHE_KEY);
    const usable = usableCache(fromDb, startIsoDate);
    if (usable) return usable;
  } catch {
    // cai para o espelho no localStorage
  }
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return usableCache(JSON.parse(raw) as CacheEntry, startIsoDate);
  } catch {
    return null;
  }
}

function writeCache(entry: CacheEntry): void {
  void indexedDbRepository.saveCache(CACHE_KEY, entry, CACHE_TTL_MS).catch(() => {});
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Cache é otimização; falha de quota não deve quebrar a simulação.
  }
}

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchFromBinance(
  startIsoDate: string,
  signal: AbortSignal
): Promise<HistoricalPricePoint[]> {
  const points: HistoricalPricePoint[] = [];
  let cursor = Date.parse(`${startIsoDate}T00:00:00Z`);
  const now = Date.now();
  // Klines diários: até 1000 por chamada (~2,7 anos); pagina pelo startTime.
  for (let page = 0; page < 12 && cursor < now; page++) {
    const url = `https://api.binance.com/api/v3/klines?symbol=BTCBRL&interval=1d&limit=1000&startTime=${cursor}`;
    const rows = (await fetchJson(url, signal)) as Array<Array<number | string>>;
    if (!Array.isArray(rows) || rows.length === 0) break;
    for (const row of rows) {
      const openTime = Number(row[0]);
      const close = Number(row[4]);
      if (Number.isFinite(openTime) && Number.isFinite(close) && close > 0) {
        points.push({
          date: new Date(openTime).toISOString().slice(0, 10),
          btcBrl: close,
          btcUsd: 0,
        });
      }
    }
    const lastOpen = Number(rows[rows.length - 1][0]);
    if (!Number.isFinite(lastOpen) || rows.length < 1000) break;
    cursor = lastOpen + DAY_MS;
  }
  return points;
}

function toBrDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

async function fetchPtaxSeries(
  startIsoDate: string,
  signal: AbortSignal
): Promise<Map<string, number>> {
  const todayIso = new Date().toISOString().slice(0, 10);
  const url =
    'https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json' +
    `&dataInicial=${toBrDate(startIsoDate)}&dataFinal=${toBrDate(todayIso)}`;
  const rows = (await fetchJson(url, signal)) as Array<{ data: string; valor: string }>;
  const byDate = new Map<string, number>();
  if (Array.isArray(rows)) {
    for (const row of rows) {
      const [d, m, y] = String(row.data || '').split('/');
      const rate = Number(String(row.valor).replace(',', '.'));
      if (d && m && y && Number.isFinite(rate) && rate > 0) {
        byDate.set(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`, rate);
      }
    }
  }
  return byDate;
}

async function fetchFromCoinbasePtax(
  startIsoDate: string,
  signal: AbortSignal
): Promise<HistoricalPricePoint[]> {
  // Candles diários: máximo de 300 por chamada; pagina em janelas de 290 dias.
  const usdByDate = new Map<string, number>();
  let cursor = Date.parse(`${startIsoDate}T00:00:00Z`);
  const now = Date.now();
  for (let page = 0; page < 20 && cursor < now; page++) {
    const start = new Date(cursor).toISOString();
    const end = new Date(Math.min(cursor + 290 * DAY_MS, now)).toISOString();
    const url =
      'https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400' +
      `&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
    const rows = (await fetchJson(url, signal)) as Array<Array<number>>;
    if (!Array.isArray(rows) || rows.length === 0) break;
    for (const row of rows) {
      const [ts, , , , close] = row;
      if (Number.isFinite(ts) && Number.isFinite(close) && close > 0) {
        usdByDate.set(new Date(ts * 1000).toISOString().slice(0, 10), close);
      }
    }
    cursor += 290 * DAY_MS;
  }
  if (usdByDate.size === 0) return [];

  const ptax = await fetchPtaxSeries(startIsoDate, signal);
  if (ptax.size === 0) return [];

  const points: HistoricalPricePoint[] = [];
  let lastRate: number | null = null;
  const sortedDates = Array.from(usdByDate.keys()).sort();
  // Pré-carrega a última PTAX conhecida antes do início da janela, se houver.
  for (const [date, rate] of Array.from(ptax.entries()).sort()) {
    if (date <= sortedDates[0]) lastRate = rate;
  }
  for (const date of sortedDates) {
    const rate = ptax.get(date);
    if (rate) lastRate = rate;
    const btcUsd = usdByDate.get(date) ?? 0;
    if (lastRate && btcUsd > 0) {
      points.push({ date, btcUsd, btcBrl: btcUsd * lastRate });
    }
  }
  return points;
}

async function fetchFromCoinGecko(
  startIsoDate: string,
  signal: AbortSignal
): Promise<HistoricalPricePoint[]> {
  const days = Math.ceil((Date.now() - Date.parse(`${startIsoDate}T00:00:00Z`)) / DAY_MS) + 1;
  if (days > 365) return [];
  const url = `https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=brl&days=${Math.max(days, 2)}&interval=daily`;
  const json = (await fetchJson(url, signal)) as { prices?: Array<[number, number]> };
  const byDate = new Map<string, HistoricalPricePoint>();
  for (const [ts, price] of json.prices ?? []) {
    if (Number.isFinite(ts) && Number.isFinite(price) && price > 0) {
      const date = new Date(ts).toISOString().slice(0, 10);
      byDate.set(date, { date, btcBrl: price, btcUsd: 0 });
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

const SOURCES: Array<{
  label: string;
  fetch: (startIsoDate: string, signal: AbortSignal) => Promise<HistoricalPricePoint[]>;
}> = [
  { label: 'Binance (BTCBRL diário)', fetch: fetchFromBinance },
  { label: 'Coinbase BTC/USD × PTAX BCB', fetch: fetchFromCoinbasePtax },
  { label: 'CoinGecko (BTC/BRL diário)', fetch: fetchFromCoinGecko },
];

export async function fetchDcaPriceHistory(startIsoDate: string): Promise<DcaPriceHistoryResult> {
  const cached = await readCache(startIsoDate);
  if (cached) {
    return { prices: cached.prices, source: cached.source, fromCache: true };
  }

  let lastError: unknown = null;
  for (const source of SOURCES) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const prices = await source.fetch(startIsoDate, controller.signal);
      const usable = prices.filter((p) => p.date >= startIsoDate);
      if (usable.length > 0) {
        writeCache({
          startIsoDate,
          fetchedAt: Date.now(),
          source: source.label,
          prices: usable,
        });
        return { prices: usable, source: source.label, fromCache: false };
      }
    } catch (error) {
      lastError = error;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  throw new Error(
    'Não foi possível carregar o histórico de preços do BTC agora. Verifique a conexão e tente novamente.' +
      (lastError instanceof Error ? ` (${lastError.message})` : '')
  );
}
