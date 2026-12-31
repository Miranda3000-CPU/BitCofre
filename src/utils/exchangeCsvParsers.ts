import { SATS_PER_BTC } from '../constants/bitcofreDefaults';
import { BitcoinEntry, MarketQuote, TaxVenue } from '../types/bitcoin';
import { fetchHistoricalEurBrl, fetchHistoricalUsdBrl } from './bitcoinPriceService';

export type DetectedExchangeFormat =
  | 'binance_spot_trade'
  | 'binance_order_history'
  | 'binance_statement'
  | 'coinbase'
  | 'kraken'
  | 'bybit'
  | 'okx'
  | 'kucoin'
  | 'bitcofre_generic';

export type SupportedQuoteCurrency = 'BRL' | 'USD' | 'USDT' | 'USDC' | 'BUSD' | 'FDUSD' | 'EUR';

export interface ParsedExchangeEntry extends Omit<BitcoinEntry, 'id'> {
  quoteCurrency: SupportedQuoteCurrency;
  quoteTotal: number;
  quoteUnitPrice: number;
  quoteFee: number;
  feeAsset?: string;
  fxSource?: string;
  isDuplicate?: boolean;
  needsFxConversion: boolean;
}

export interface GlobalCsvParseResult {
  format: DetectedExchangeFormat;
  exchangeLabel: string;
  isForeignExchange: boolean;
  entries: ParsedExchangeEntry[];
  skippedRows: number;
  currenciesNeedingFx: SupportedQuoteCurrency[];
  warnings: string[];
}

export interface FxProgress {
  done: number;
  total: number;
  date: string;
  currency: 'USD' | 'EUR';
}

const USD_PEGGED = new Set<SupportedQuoteCurrency>(['USD', 'USDT', 'USDC', 'BUSD', 'FDUSD']);
const fxRateCache = new Map<string, { rate: number; source: string }>();

export function clearFxRateCache(): void {
  fxRateCache.clear();
}

export function normalizeQuoteCurrency(raw: string | undefined | null): SupportedQuoteCurrency {
  const up = (raw || '').trim().toUpperCase();
  if (up === 'BRL' || up === 'ZBRL') return 'BRL';
  if (up === 'USDT') return 'USDT';
  if (up === 'USDC') return 'USDC';
  if (up === 'BUSD') return 'BUSD';
  if (up === 'FDUSD') return 'FDUSD';
  if (up === 'EUR' || up === 'ZEUR') return 'EUR';
  if (up === 'USD' || up === 'ZUSD') return 'USD';
  return 'USD';
}

export function isBitcoinAsset(raw: string | undefined | null): boolean {
  const up = (raw || '').trim().toUpperCase();
  return up === 'BTC' || up === 'XBT' || up === 'XXBT';
}

/** RFC 4180 CSV parser supporting quoted fields, escaped quotes, and auto delimiter. */
export function parseCsvRows(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const firstLineEnd = clean.search(/\r?\n/);
  const headerSample = firstLineEnd === -1 ? clean : clean.slice(0, firstLineEnd);

  const countChar = (ch: string): number => {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < headerSample.length; i++) {
      const c = headerSample[i];
      if (c === '"') inQuotes = !inQuotes;
      else if (!inQuotes && c === ch) count++;
    }
    return count;
  };

  const commaCount = countChar(',');
  const semiCount = countChar(';');
  const tabCount = countChar('\t');
  const delimiter =
    semiCount > commaCount && semiCount >= tabCount
      ? ';'
      : tabCount > commaCount && tabCount > semiCount
        ? '\t'
        : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

export function parseFlexibleNumber(raw: string | undefined | null): number {
  const cleaned = (raw || '')
    .trim()
    .replace(/R\$|US\$|\$|€|\s/gi, '')
    .replace(/[^0-9,.\-+eE]/g, '');
  if (!cleaned) return 0;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
    }
    return Number(cleaned.replace(/,/g, '')) || 0;
  }
  if (cleaned.includes(',')) {
    return Number(cleaned.replace(',', '.')) || 0;
  }
  return Number(cleaned) || 0;
}

/** Splits values such as "0.00450000BTC" or "250.50 USDT" into number and asset. */
export function extractAmountAndAsset(raw: string | undefined | null): {
  value: number;
  asset: string | null;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { value: 0, asset: null };
  const match = trimmed.match(/^([+-]?[0-9][0-9.,eE+-]*)\s*([A-Za-z]{2,10})?$/);
  if (match) {
    return {
      value: parseFlexibleNumber(match[1]),
      asset: match[2] ? match[2].toUpperCase() : null,
    };
  }
  const trailingLetters = trimmed.match(/([A-Za-z]{2,10})$/);
  return {
    value: parseFlexibleNumber(trimmed),
    asset: trailingLetters ? trailingLetters[1].toUpperCase() : null,
  };
}

export function parseFlexibleTimestamp(raw: string | undefined | null): {
  date: string;
  key: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    const today = new Date().toISOString().slice(0, 10);
    return { date: today, key: today };
  }

  // Unix epoch ms or s
  if (/^\d{10,13}$/.test(trimmed)) {
    const n = Number(trimmed);
    const ms = trimmed.length === 13 ? n : n * 1000;
    const dt = new Date(ms);
    if (!Number.isNaN(dt.getTime())) {
      const iso = dt.toISOString();
      return { date: iso.slice(0, 10), key: iso.slice(0, 16) };
    }
  }

  // ISO date or datetime
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const date = trimmed.slice(0, 10);
    return { date, key: trimmed.replace('T', ' ').slice(0, 16) };
  }

  // BR date DD/MM/YYYY
  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    const date = `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    return { date, key: date };
  }

  const ts = Date.parse(trimmed);
  if (!Number.isNaN(ts)) {
    const iso = new Date(ts).toISOString();
    return { date: iso.slice(0, 10), key: iso.slice(0, 16) };
  }

  const fallback = new Date().toISOString().slice(0, 10);
  return { date: fallback, key: fallback };
}

export function parseTradingPair(
  rawPair: string | undefined | null
): { base: string; quote: SupportedQuoteCurrency } | null {
  const clean = (rawPair || '').trim().toUpperCase();
  if (!clean) return null;

  const sepMatch = clean.match(/^([A-Z0-9]+)[/\-_]([A-Z0-9]+)$/);
  if (sepMatch) {
    const base = sepMatch[1];
    const quoteRaw = sepMatch[2];
    if (!isBitcoinAsset(base)) return null;
    if (
      !['BRL', 'USD', 'USDT', 'USDC', 'BUSD', 'FDUSD', 'EUR', 'ZUSD', 'ZEUR', 'ZBRL'].includes(
        quoteRaw
      )
    ) {
      return null;
    }
    return { base: 'BTC', quote: normalizeQuoteCurrency(quoteRaw) };
  }

  const knownBases = ['XXBT', 'XBT', 'BTC'];
  const knownQuotes = [
    'FDUSD',
    'USDT',
    'USDC',
    'BUSD',
    'ZUSD',
    'ZEUR',
    'ZBRL',
    'BRL',
    'USD',
    'EUR',
  ];

  for (const base of knownBases) {
    if (!clean.startsWith(base)) continue;
    const rest = clean.slice(base.length);
    if (knownQuotes.includes(rest)) {
      return { base: 'BTC', quote: normalizeQuoteCurrency(rest) };
    }
  }

  return null;
}

function normalizeHeader(raw: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function findExactOrPartial(headers: string[], candidates: string[]): number {
  const exact = headers.findIndex((h) => candidates.some((c) => h === c));
  if (exact !== -1) return exact;
  return headers.findIndex((h) => candidates.some((c) => h.includes(c)));
}

function buildEntryFromQuote(params: {
  date: string;
  type: BitcoinEntry['type'];
  btcQty: number;
  quoteTotal: number;
  quoteUnitPrice: number;
  quoteFee: number;
  quoteCurrency: SupportedQuoteCurrency;
  feeAsset?: string;
  venue: TaxVenue;
  platform: string;
  txid?: string;
  notes?: string;
  fallbackQuote: MarketQuote;
}): ParsedExchangeEntry | null {
  const btcQty = Math.abs(params.btcQty);
  let quoteTotal = Math.abs(params.quoteTotal);
  let quoteUnitPrice = Math.abs(params.quoteUnitPrice);
  const quoteFee = Math.abs(params.quoteFee);

  if (quoteUnitPrice <= 0 && quoteTotal > 0 && btcQty > 0) {
    quoteUnitPrice = quoteTotal / btcQty;
  }
  if (quoteTotal <= 0 && btcQty > 0 && quoteUnitPrice > 0) {
    quoteTotal = btcQty * quoteUnitPrice;
  }
  if (btcQty <= 0 && quoteTotal <= 0) return null;

  const usdBrlFallback = params.fallbackQuote.usdBrl || 5.75;
  const isBrl = params.quoteCurrency === 'BRL';
  const isEur = params.quoteCurrency === 'EUR';
  const fxFactor = isBrl ? 1 : isEur ? usdBrlFallback * 1.08 : usdBrlFallback;

  const feeInQuote =
    params.feeAsset && isBitcoinAsset(params.feeAsset) ? quoteFee * quoteUnitPrice : quoteFee;

  const brlTotal = Number((quoteTotal * fxFactor).toFixed(2));
  const unitPriceBrl = quoteUnitPrice > 0 ? Math.round(quoteUnitPrice * fxFactor) : 0;
  const feeBrl = feeInQuote > 0 ? Number((feeInQuote * fxFactor).toFixed(2)) : undefined;
  const unitPriceUsd = isBrl
    ? Math.round(unitPriceBrl / usdBrlFallback)
    : isEur
      ? Math.round(quoteUnitPrice * 1.08)
      : Math.round(quoteUnitPrice);

  return {
    date: params.date,
    type: params.type,
    brlTotal,
    btcQty: Number(btcQty.toFixed(8)),
    unitPriceBrl,
    unitPriceUsd,
    usdBrlAtDate: usdBrlFallback,
    feeBrl,
    source: 'importado',
    venue: params.venue,
    platform: params.platform,
    txid: params.txid || undefined,
    notes: params.notes || undefined,
    quoteCurrency: params.quoteCurrency,
    quoteTotal: Number(quoteTotal.toFixed(2)),
    quoteUnitPrice: Number(quoteUnitPrice.toFixed(2)),
    quoteFee: Number(quoteFee.toFixed(8)),
    feeAsset: params.feeAsset,
    fxSource: isBrl ? 'BRL' : undefined,
    needsFxConversion: !isBrl,
  };
}

function finalizeParseResult(
  format: DetectedExchangeFormat,
  exchangeLabel: string,
  isForeignExchange: boolean,
  entries: ParsedExchangeEntry[],
  skippedRows: number,
  warnings: string[] = []
): GlobalCsvParseResult {
  if (entries.length === 0) {
    throw new Error(
      `Formato detectado: ${exchangeLabel}, mas nenhuma operação válida de Bitcoin foi encontrada (${skippedRows} linha(s) ignorada(s)).`
    );
  }
  const currenciesNeedingFx = Array.from(
    new Set(entries.filter((e) => e.needsFxConversion).map((e) => e.quoteCurrency))
  );
  return {
    format,
    exchangeLabel,
    isForeignExchange,
    entries,
    skippedRows,
    currenciesNeedingFx,
    warnings,
  };
}

function isCanceledStatus(rawStatus: string): boolean {
  const s = (rawStatus || '').trim().toUpperCase();
  if (!s) return false;
  return (
    s.includes('CANCEL') ||
    s.includes('REJECT') ||
    s.includes('EXPIRED') ||
    s === 'NEW' ||
    s === 'OPEN' ||
    s === 'UNFILLED'
  );
}

export function detectExchangeFormat(rawHeaders: string[]): DetectedExchangeFormat {
  const h = rawHeaders.map(normalizeHeader);
  const has = (...terms: string[]) =>
    h.some((col) => terms.some((t) => col === t || col.includes(t)));
  const hasExact = (...terms: string[]) => h.some((col) => terms.includes(col));

  // Binance Transaction History Statement
  if (
    (has('user_id', 'user id') || hasExact('account')) &&
    has('operation') &&
    has('coin') &&
    has('change')
  ) {
    return 'binance_statement';
  }

  // Kraken trades
  if (
    hasExact('txid') &&
    hasExact('ordertxid') &&
    hasExact('pair') &&
    hasExact('vol') &&
    hasExact('cost')
  ) {
    return 'kraken';
  }

  // Coinbase transaction history
  if (
    hasExact('timestamp') &&
    (has('transaction type') || hasExact('type')) &&
    hasExact('asset') &&
    has('quantity transacted')
  ) {
    return 'coinbase';
  }

  // Binance Order History
  if (
    (has('orderno', 'order no', 'order id') || has('trading total')) &&
    has('pair', 'market') &&
    hasExact('status') &&
    (has('average price') || has('order price') || has('executed'))
  ) {
    return 'binance_order_history';
  }

  // Bybit spot order / trade history
  if (
    hasExact('symbol') &&
    has('side') &&
    (has('filled quantity') ||
      has('average filled price') ||
      has('order status') ||
      hasExact('uid'))
  ) {
    return 'bybit';
  }

  // OKX trade history
  if (
    has('instrument', 'instid') &&
    (has('filled amount') || has('filled qty') || has('fee currency')) &&
    has('trade id', 'order id')
  ) {
    return 'okx';
  }

  // KuCoin trade history
  if (
    hasExact('symbol') &&
    hasExact('side') &&
    hasExact('size') &&
    (hasExact('funds') || has('deal funds') || has('liquidity type'))
  ) {
    return 'kucoin';
  }

  // Binance Spot Trade History
  if (
    has('pair', 'symbol', 'market') &&
    has('side', 'type') &&
    has('price') &&
    has('amount', 'executed', 'quantity', 'qty') &&
    (has('date(utc)', 'utc_time', 'fee coin', 'base asset', 'quote asset') || hasExact('total'))
  ) {
    return 'binance_spot_trade';
  }

  return 'bitcofre_generic';
}

function parseBinanceSpotTrade(rows: string[][], fallbackQuote: MarketQuote): GlobalCsvParseResult {
  const headers = rows[0].map(normalizeHeader);
  const dateIdx = findExactOrPartial(headers, ['date(utc)', 'date', 'utc_time', 'time']);
  const pairIdx = findExactOrPartial(headers, ['pair', 'symbol', 'market']);
  const baseIdx = findExactOrPartial(headers, ['base asset']);
  const quoteIdx = findExactOrPartial(headers, ['quote asset']);
  const sideIdx = findExactOrPartial(headers, ['side', 'type']);
  const priceIdx = findExactOrPartial(headers, ['price']);
  const qtyIdx = findExactOrPartial(headers, ['executed', 'amount', 'quantity', 'qty']);
  const totalIdx = findExactOrPartial(headers, ['total', 'trading total']);
  const feeIdx = findExactOrPartial(headers, ['fee']);
  const feeCoinIdx = findExactOrPartial(headers, ['fee coin', 'fee currency']);
  const idIdx = findExactOrPartial(headers, ['order id', 'orderno', 'trade id']);

  const entries: ParsedExchangeEntry[] = [];
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rawPair = pairIdx !== -1 ? r[pairIdx] : '';
    const pair = parseTradingPair(rawPair);
    const baseAsset = baseIdx !== -1 ? r[baseIdx] : pair?.base;
    const quoteAssetRaw = quoteIdx !== -1 ? r[quoteIdx] : pair?.quote;

    if (!pair && !isBitcoinAsset(baseAsset)) {
      skipped++;
      continue;
    }

    const quoteCurrency = pair ? pair.quote : normalizeQuoteCurrency(quoteAssetRaw);
    const rawSide = (sideIdx !== -1 ? r[sideIdx] : '').toLowerCase();
    const type: BitcoinEntry['type'] =
      rawSide.includes('sell') || rawSide.includes('vend') ? 'venda' : 'compra';

    const qtyObj = extractAmountAndAsset(qtyIdx !== -1 ? r[qtyIdx] : '');
    const totalObj = extractAmountAndAsset(totalIdx !== -1 ? r[totalIdx] : '');
    const priceObj = extractAmountAndAsset(priceIdx !== -1 ? r[priceIdx] : '');
    const feeObj = extractAmountAndAsset(feeIdx !== -1 ? r[feeIdx] : '');
    const feeAsset = (feeCoinIdx !== -1 ? r[feeCoinIdx] : feeObj.asset)?.toUpperCase() || undefined;

    const { date } = parseFlexibleTimestamp(dateIdx !== -1 ? r[dateIdx] : '');
    const entry = buildEntryFromQuote({
      date,
      type,
      btcQty: qtyObj.value,
      quoteTotal: totalObj.value,
      quoteUnitPrice: priceObj.value,
      quoteFee: feeObj.value,
      quoteCurrency,
      feeAsset,
      venue: 'foreign_exchange',
      platform: 'Binance',
      txid: idIdx !== -1 ? r[idIdx] : undefined,
      notes: `Binance Spot ${rawPair || `BTC${quoteCurrency}`}`,
      fallbackQuote,
    });

    if (entry) entries.push(entry);
    else skipped++;
  }

  return finalizeParseResult(
    'binance_spot_trade',
    'Binance Spot Trade History',
    true,
    entries,
    skipped
  );
}

function parseBinanceOrderHistory(
  rows: string[][],
  fallbackQuote: MarketQuote
): GlobalCsvParseResult {
  const headers = rows[0].map(normalizeHeader);
  const dateIdx = findExactOrPartial(headers, ['date(utc)', 'time', 'date']);
  const idIdx = findExactOrPartial(headers, ['orderno', 'order no', 'order id']);
  const pairIdx = findExactOrPartial(headers, ['pair', 'market', 'symbol']);
  const sideIdx = findExactOrPartial(headers, ['side', 'type']);
  const avgPriceIdx = findExactOrPartial(headers, [
    'average price',
    'avg price',
    'order price',
    'price',
  ]);
  const executedIdx = findExactOrPartial(headers, ['executed', 'order amount', 'amount']);
  const totalIdx = findExactOrPartial(headers, ['trading total', 'total']);
  const statusIdx = findExactOrPartial(headers, ['status']);

  const entries: ParsedExchangeEntry[] = [];
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const status = statusIdx !== -1 ? r[statusIdx] : '';
    if (isCanceledStatus(status)) {
      skipped++;
      continue;
    }

    const rawPair = pairIdx !== -1 ? r[pairIdx] : '';
    const pair = parseTradingPair(rawPair);
    if (!pair) {
      skipped++;
      continue;
    }

    const qtyObj = extractAmountAndAsset(executedIdx !== -1 ? r[executedIdx] : '');
    if (Math.abs(qtyObj.value) <= 0) {
      skipped++;
      continue;
    }

    const totalObj = extractAmountAndAsset(totalIdx !== -1 ? r[totalIdx] : '');
    const priceObj = extractAmountAndAsset(avgPriceIdx !== -1 ? r[avgPriceIdx] : '');
    const rawSide = (sideIdx !== -1 ? r[sideIdx] : '').toLowerCase();
    const type: BitcoinEntry['type'] = rawSide.includes('sell') ? 'venda' : 'compra';
    const { date } = parseFlexibleTimestamp(dateIdx !== -1 ? r[dateIdx] : '');

    const entry = buildEntryFromQuote({
      date,
      type,
      btcQty: qtyObj.value,
      quoteTotal: totalObj.value,
      quoteUnitPrice: priceObj.value,
      quoteFee: 0,
      quoteCurrency: pair.quote,
      venue: 'foreign_exchange',
      platform: 'Binance',
      txid: idIdx !== -1 ? r[idIdx] : undefined,
      notes: `Binance Order ${rawPair}${status ? ` (${status})` : ''}`,
      fallbackQuote,
    });

    if (entry) entries.push(entry);
    else skipped++;
  }

  return finalizeParseResult(
    'binance_order_history',
    'Binance Order History',
    true,
    entries,
    skipped
  );
}

function parseBinanceStatement(rows: string[][], fallbackQuote: MarketQuote): GlobalCsvParseResult {
  const headers = rows[0].map(normalizeHeader);
  const timeIdx = findExactOrPartial(headers, ['utc_time', 'date(utc)', 'time', 'date']);
  const opIdx = findExactOrPartial(headers, ['operation', 'type']);
  const coinIdx = findExactOrPartial(headers, ['coin', 'asset']);
  const changeIdx = findExactOrPartial(headers, ['change', 'amount']);
  const remarkIdx = findExactOrPartial(headers, ['remark', 'note']);

  interface StmtRow {
    date: string;
    key: string;
    op: string;
    coin: string;
    change: number;
    remark: string;
  }

  const all: StmtRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const { date, key } = parseFlexibleTimestamp(timeIdx !== -1 ? r[timeIdx] : '');
    all.push({
      date,
      key,
      op: (opIdx !== -1 ? r[opIdx] : '').trim(),
      coin: (coinIdx !== -1 ? r[coinIdx] : '').trim().toUpperCase(),
      change: parseFlexibleNumber(changeIdx !== -1 ? r[changeIdx] : ''),
      remark: remarkIdx !== -1 ? r[remarkIdx] : '',
    });
  }

  const byKey = new Map<string, StmtRow[]>();
  for (const row of all) {
    const list = byKey.get(row.key) || [];
    list.push(row);
    byKey.set(row.key, list);
  }

  const entries: ParsedExchangeEntry[] = [];
  let skipped = 0;
  const tradeKeywords = [
    'buy',
    'sell',
    'spend',
    'sold',
    'convert',
    'trade',
    'transaction',
    'small assets',
    'swap',
  ];

  for (const [, group] of byKey.entries()) {
    const btcTradeRows = group.filter((g) => {
      if (!isBitcoinAsset(g.coin) || g.change === 0) return false;
      const opLow = g.op.toLowerCase();
      if (opLow.includes('fee')) return false;
      return tradeKeywords.some((kw) => opLow.includes(kw));
    });

    if (btcTradeRows.length === 0) {
      skipped += group.length;
      continue;
    }

    const feeRow = group.find((g) => g.op.toLowerCase().includes('fee'));
    const counterpartRow = group.find((g) => {
      if (isBitcoinAsset(g.coin) || g.op.toLowerCase().includes('fee')) return false;
      return ['BRL', 'USD', 'USDT', 'USDC', 'BUSD', 'FDUSD', 'EUR'].includes(g.coin);
    });

    for (const btcRow of btcTradeRows) {
      const type: BitcoinEntry['type'] = btcRow.change > 0 ? 'compra' : 'venda';
      const quoteCurrency: SupportedQuoteCurrency = counterpartRow
        ? normalizeQuoteCurrency(counterpartRow.coin)
        : 'USD';
      const quoteTotal = counterpartRow ? Math.abs(counterpartRow.change) : 0;
      const btcQty = Math.abs(btcRow.change);

      const entry = buildEntryFromQuote({
        date: btcRow.date,
        type,
        btcQty,
        quoteTotal,
        quoteUnitPrice: quoteTotal > 0 ? quoteTotal / btcQty : fallbackQuote.btcUsd || 0,
        quoteFee: feeRow ? Math.abs(feeRow.change) : 0,
        quoteCurrency: quoteTotal > 0 ? quoteCurrency : 'USD',
        feeAsset: feeRow?.coin,
        venue: 'foreign_exchange',
        platform: 'Binance',
        notes: `Binance Statement · ${btcRow.op}${btcRow.remark ? ` (${btcRow.remark})` : ''}`,
        fallbackQuote,
      });

      if (entry) entries.push(entry);
      else skipped++;
    }

    skipped += Math.max(0, group.length - btcTradeRows.length);
  }

  return finalizeParseResult(
    'binance_statement',
    'Binance Transaction Statement',
    true,
    entries,
    skipped,
    [
      'Operações sem par fiduciário/stablecoin no extrato usam a cotação BTC de referência; revise os valores antes de confirmar.',
    ]
  );
}

function parseCoinbase(rows: string[][], fallbackQuote: MarketQuote): GlobalCsvParseResult {
  const headers = rows[0].map(normalizeHeader);
  const tsIdx = findExactOrPartial(headers, ['timestamp', 'date']);
  const typeIdx = findExactOrPartial(headers, ['transaction type', 'type', 'side']);
  const assetIdx = findExactOrPartial(headers, ['asset']);
  const qtyIdx = findExactOrPartial(headers, ['quantity transacted', 'quantity', 'size']);
  const currencyIdx = findExactOrPartial(headers, ['spot price currency', 'currency']);
  const priceIdx = findExactOrPartial(headers, [
    'spot price at transaction',
    'spot price',
    'price',
  ]);
  const totalIdx = findExactOrPartial(headers, [
    'total (inclusive of fees and/or spread)',
    'total (inclusive of fees)',
    'total',
  ]);
  const subtotalIdx = findExactOrPartial(headers, ['subtotal']);
  const feesIdx = findExactOrPartial(headers, ['fees and/or spread', 'fees', 'fee']);
  const idIdx = findExactOrPartial(headers, ['id']);
  const notesIdx = findExactOrPartial(headers, ['notes']);

  const entries: ParsedExchangeEntry[] = [];
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const asset = assetIdx !== -1 ? r[assetIdx] : '';
    const txType = (typeIdx !== -1 ? r[typeIdx] : '').toLowerCase();
    const isTrade =
      txType.includes('buy') ||
      txType.includes('sell') ||
      txType.includes('convert') ||
      txType.includes('compra') ||
      txType.includes('venda');

    if (!isBitcoinAsset(asset) || !isTrade) {
      skipped++;
      continue;
    }

    const qty = parseFlexibleNumber(qtyIdx !== -1 ? r[qtyIdx] : '');
    const type: BitcoinEntry['type'] =
      txType.includes('sell') || txType.includes('vend') ? 'venda' : 'compra';
    const quoteCurrency = normalizeQuoteCurrency(currencyIdx !== -1 ? r[currencyIdx] : 'USD');
    const total = parseFlexibleNumber(
      (totalIdx !== -1 && r[totalIdx]) || (subtotalIdx !== -1 ? r[subtotalIdx] : '')
    );
    const unitPrice = parseFlexibleNumber(priceIdx !== -1 ? r[priceIdx] : '');
    const fee = parseFlexibleNumber(feesIdx !== -1 ? r[feesIdx] : '');
    const { date } = parseFlexibleTimestamp(tsIdx !== -1 ? r[tsIdx] : '');

    const entry = buildEntryFromQuote({
      date,
      type,
      btcQty: qty,
      quoteTotal: total,
      quoteUnitPrice: unitPrice,
      quoteFee: fee,
      quoteCurrency,
      venue: 'foreign_exchange',
      platform: 'Coinbase',
      txid: idIdx !== -1 ? r[idIdx] : undefined,
      notes: (notesIdx !== -1 && r[notesIdx]) || `Coinbase ${r[typeIdx] || ''}`.trim(),
      fallbackQuote,
    });

    if (entry) entries.push(entry);
    else skipped++;
  }

  return finalizeParseResult('coinbase', 'Coinbase', true, entries, skipped);
}

function parseKraken(rows: string[][], fallbackQuote: MarketQuote): GlobalCsvParseResult {
  const headers = rows[0].map(normalizeHeader);
  const txidIdx = findExactOrPartial(headers, ['txid']);
  const pairIdx = findExactOrPartial(headers, ['pair']);
  const timeIdx = findExactOrPartial(headers, ['time']);
  const typeIdx = findExactOrPartial(headers, ['type']);
  const priceIdx = findExactOrPartial(headers, ['price']);
  const costIdx = findExactOrPartial(headers, ['cost']);
  const feeIdx = findExactOrPartial(headers, ['fee']);
  const volIdx = findExactOrPartial(headers, ['vol']);

  const entries: ParsedExchangeEntry[] = [];
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rawPair = pairIdx !== -1 ? r[pairIdx] : '';
    const pair = parseTradingPair(rawPair);
    if (!pair) {
      skipped++;
      continue;
    }

    const rawType = (typeIdx !== -1 ? r[typeIdx] : '').toLowerCase();
    const type: BitcoinEntry['type'] =
      rawType === 's' || rawType.includes('sell') ? 'venda' : 'compra';
    const { date } = parseFlexibleTimestamp(timeIdx !== -1 ? r[timeIdx] : '');

    const entry = buildEntryFromQuote({
      date,
      type,
      btcQty: parseFlexibleNumber(volIdx !== -1 ? r[volIdx] : ''),
      quoteTotal: parseFlexibleNumber(costIdx !== -1 ? r[costIdx] : ''),
      quoteUnitPrice: parseFlexibleNumber(priceIdx !== -1 ? r[priceIdx] : ''),
      quoteFee: parseFlexibleNumber(feeIdx !== -1 ? r[feeIdx] : ''),
      quoteCurrency: pair.quote,
      venue: 'foreign_exchange',
      platform: 'Kraken',
      txid: txidIdx !== -1 ? r[txidIdx] : undefined,
      notes: `Kraken ${rawPair}`,
      fallbackQuote,
    });

    if (entry) entries.push(entry);
    else skipped++;
  }

  return finalizeParseResult('kraken', 'Kraken', true, entries, skipped);
}

function parseBybit(rows: string[][], fallbackQuote: MarketQuote): GlobalCsvParseResult {
  const headers = rows[0].map(normalizeHeader);
  const idIdx = findExactOrPartial(headers, ['order id', 'trade id', 'orderno']);
  const symbolIdx = findExactOrPartial(headers, ['symbol', 'pair']);
  const sideIdx = findExactOrPartial(headers, ['side', 'direction']);
  const priceIdx = findExactOrPartial(headers, [
    'average filled price',
    'exec price',
    'order price',
    'price',
  ]);
  const qtyIdx = findExactOrPartial(headers, [
    'filled quantity',
    'exec qty',
    'executed',
    'order qty',
    'qty',
  ]);
  const totalIdx = findExactOrPartial(headers, [
    'filled value',
    'exec value',
    'total',
    'order value',
  ]);
  const statusIdx = findExactOrPartial(headers, ['order status', 'status']);
  const feeIdx = findExactOrPartial(headers, ['fee']);
  const feeCurIdx = findExactOrPartial(headers, ['fee currency', 'fee coin']);
  const timeIdx = findExactOrPartial(headers, ['trade time', 'create time', 'timestamp', 'time']);

  const entries: ParsedExchangeEntry[] = [];
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (statusIdx !== -1 && isCanceledStatus(r[statusIdx])) {
      skipped++;
      continue;
    }

    const rawPair = symbolIdx !== -1 ? r[symbolIdx] : '';
    const pair = parseTradingPair(rawPair);
    if (!pair) {
      skipped++;
      continue;
    }

    const rawSide = (sideIdx !== -1 ? r[sideIdx] : '').toLowerCase();
    const type: BitcoinEntry['type'] = rawSide.includes('sell') ? 'venda' : 'compra';
    const qtyObj = extractAmountAndAsset(qtyIdx !== -1 ? r[qtyIdx] : '');
    const feeObj = extractAmountAndAsset(feeIdx !== -1 ? r[feeIdx] : '');
    const { date } = parseFlexibleTimestamp(timeIdx !== -1 ? r[timeIdx] : '');

    const entry = buildEntryFromQuote({
      date,
      type,
      btcQty: qtyObj.value,
      quoteTotal: totalIdx !== -1 ? parseFlexibleNumber(r[totalIdx]) : 0,
      quoteUnitPrice: priceIdx !== -1 ? parseFlexibleNumber(r[priceIdx]) : 0,
      quoteFee: feeObj.value,
      quoteCurrency: pair.quote,
      feeAsset: (feeCurIdx !== -1 ? r[feeCurIdx] : feeObj.asset)?.toUpperCase() || undefined,
      venue: 'foreign_exchange',
      platform: 'Bybit',
      txid: idIdx !== -1 ? r[idIdx] : undefined,
      notes: `Bybit Spot ${rawPair}`,
      fallbackQuote,
    });

    if (entry) entries.push(entry);
    else skipped++;
  }

  return finalizeParseResult('bybit', 'Bybit', true, entries, skipped);
}

function parseOkx(rows: string[][], fallbackQuote: MarketQuote): GlobalCsvParseResult {
  const headers = rows[0].map(normalizeHeader);
  const idIdx = findExactOrPartial(headers, ['trade id', 'order id']);
  const instIdx = findExactOrPartial(headers, ['instrument', 'instid']);
  const sideIdx = findExactOrPartial(headers, ['type', 'side']);
  const priceIdx = findExactOrPartial(headers, ['price', 'avg price']);
  const qtyIdx = findExactOrPartial(headers, ['filled amount', 'filled qty', 'size', 'amount']);
  const feeIdx = findExactOrPartial(headers, ['fee']);
  const feeCurIdx = findExactOrPartial(headers, ['fee currency']);
  const timeIdx = findExactOrPartial(headers, ['time', 'timestamp']);

  const entries: ParsedExchangeEntry[] = [];
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rawPair = instIdx !== -1 ? r[instIdx] : '';
    const pair = parseTradingPair(rawPair);
    if (!pair) {
      skipped++;
      continue;
    }

    const rawSide = (sideIdx !== -1 ? r[sideIdx] : '').toLowerCase();
    const type: BitcoinEntry['type'] = rawSide.includes('sell') ? 'venda' : 'compra';
    const qtyObj = extractAmountAndAsset(qtyIdx !== -1 ? r[qtyIdx] : '');
    const feeObj = extractAmountAndAsset(feeIdx !== -1 ? r[feeIdx] : '');
    const { date } = parseFlexibleTimestamp(timeIdx !== -1 ? r[timeIdx] : '');

    const entry = buildEntryFromQuote({
      date,
      type,
      btcQty: qtyObj.value,
      quoteTotal: 0,
      quoteUnitPrice: priceIdx !== -1 ? parseFlexibleNumber(r[priceIdx]) : 0,
      quoteFee: feeObj.value,
      quoteCurrency: pair.quote,
      feeAsset: (feeCurIdx !== -1 ? r[feeCurIdx] : feeObj.asset)?.toUpperCase() || undefined,
      venue: 'foreign_exchange',
      platform: 'OKX',
      txid: idIdx !== -1 ? r[idIdx] : undefined,
      notes: `OKX ${rawPair}`,
      fallbackQuote,
    });

    if (entry) entries.push(entry);
    else skipped++;
  }

  return finalizeParseResult('okx', 'OKX', true, entries, skipped);
}

function parseKucoin(rows: string[][], fallbackQuote: MarketQuote): GlobalCsvParseResult {
  const headers = rows[0].map(normalizeHeader);
  const idIdx = findExactOrPartial(headers, ['trade id', 'order id']);
  const symbolIdx = findExactOrPartial(headers, ['symbol', 'pair']);
  const sideIdx = findExactOrPartial(headers, ['side']);
  const priceIdx = findExactOrPartial(headers, ['price', 'deal price']);
  const sizeIdx = findExactOrPartial(headers, ['size', 'deal size', 'filled size']);
  const fundsIdx = findExactOrPartial(headers, ['funds', 'deal funds', 'volume']);
  const feeIdx = findExactOrPartial(headers, ['fee']);
  const feeCurIdx = findExactOrPartial(headers, ['fee currency']);
  const timeIdx = findExactOrPartial(headers, ['time', 'created at', 'timestamp']);

  const entries: ParsedExchangeEntry[] = [];
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rawPair = symbolIdx !== -1 ? r[symbolIdx] : '';
    const pair = parseTradingPair(rawPair);
    if (!pair) {
      skipped++;
      continue;
    }

    const rawSide = (sideIdx !== -1 ? r[sideIdx] : '').toLowerCase();
    const type: BitcoinEntry['type'] = rawSide.includes('sell') ? 'venda' : 'compra';
    const qtyObj = extractAmountAndAsset(sizeIdx !== -1 ? r[sizeIdx] : '');
    const feeObj = extractAmountAndAsset(feeIdx !== -1 ? r[feeIdx] : '');
    const { date } = parseFlexibleTimestamp(timeIdx !== -1 ? r[timeIdx] : '');

    const entry = buildEntryFromQuote({
      date,
      type,
      btcQty: qtyObj.value,
      quoteTotal: fundsIdx !== -1 ? parseFlexibleNumber(r[fundsIdx]) : 0,
      quoteUnitPrice: priceIdx !== -1 ? parseFlexibleNumber(r[priceIdx]) : 0,
      quoteFee: feeObj.value,
      quoteCurrency: pair.quote,
      feeAsset: (feeCurIdx !== -1 ? r[feeCurIdx] : feeObj.asset)?.toUpperCase() || undefined,
      venue: 'foreign_exchange',
      platform: 'KuCoin',
      txid: idIdx !== -1 ? r[idIdx] : undefined,
      notes: `KuCoin ${rawPair}`,
      fallbackQuote,
    });

    if (entry) entries.push(entry);
    else skipped++;
  }

  return finalizeParseResult('kucoin', 'KuCoin', true, entries, skipped);
}

function parseGenericBitCofre(rows: string[][], fallbackQuote: MarketQuote): GlobalCsvParseResult {
  const headers = rows[0].map(normalizeHeader);
  const dateIdx = findExactOrPartial(headers, ['data', 'date', 'dia']);
  const typeIdx = findExactOrPartial(headers, ['tipo', 'type', 'operacao']);
  const brlIdx = findExactOrPartial(headers, ['valor', 'brl', 'total', 'reais', 'investido']);
  const btcIdx = findExactOrPartial(headers, ['btc', 'quantidade', 'qty', 'amount']);
  const satsIdx = findExactOrPartial(headers, ['sat']);
  const priceIdx = findExactOrPartial(headers, ['preco', 'price', 'cotacao']);
  const platIdx = findExactOrPartial(headers, ['corretora', 'plataforma', 'exchange', 'origem']);
  const notesIdx = findExactOrPartial(headers, ['obs', 'nota', 'note', 'desc']);
  const venueIdx = findExactOrPartial(headers, ['ambiente', 'custodia', 'venue']);
  const txidIdx = findExactOrPartial(headers, ['txid', 'id']);

  if (dateIdx === -1 || (brlIdx === -1 && btcIdx === -1 && satsIdx === -1)) {
    throw new Error(
      'Colunas não reconhecidas. Envie um CSV do BitCofre, Binance, Coinbase, Kraken, Bybit, OKX ou KuCoin.'
    );
  }

  const entries: ParsedExchangeEntry[] = [];
  let skipped = 0;
  const usdBrl = fallbackQuote.usdBrl || 5.75;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 2) {
      skipped++;
      continue;
    }

    const { date } = parseFlexibleTimestamp(r[dateIdx] || '');
    const rawType = (typeIdx !== -1 ? r[typeIdx] : '').toLowerCase();
    const type: BitcoinEntry['type'] =
      rawType.includes('vend') || rawType.includes('sell') || rawType.includes('sa')
        ? 'venda'
        : 'compra';

    let brlTotal = brlIdx !== -1 ? Math.abs(parseFlexibleNumber(r[brlIdx])) : 0;
    let btcQty = btcIdx !== -1 ? Math.abs(parseFlexibleNumber(r[btcIdx])) : 0;
    if (btcQty === 0 && satsIdx !== -1) {
      btcQty = Math.abs(parseFlexibleNumber(r[satsIdx])) / SATS_PER_BTC;
    }
    let unitPriceBrl = priceIdx !== -1 ? Math.abs(parseFlexibleNumber(r[priceIdx])) : 0;

    if (unitPriceBrl <= 0 && brlTotal > 0 && btcQty > 0) {
      unitPriceBrl = brlTotal / btcQty;
    } else if (unitPriceBrl <= 0) {
      unitPriceBrl = fallbackQuote.btcBrl;
    }

    if (btcQty <= 0 && brlTotal > 0) {
      btcQty = brlTotal / unitPriceBrl;
    } else if (brlTotal <= 0 && btcQty > 0) {
      brlTotal = btcQty * unitPriceBrl;
    }

    if (btcQty <= 0 && brlTotal <= 0) {
      skipped++;
      continue;
    }

    const rawVenue = (venueIdx !== -1 ? r[venueIdx] : '').toLowerCase();
    const venue: TaxVenue =
      rawVenue.includes('foreign') || rawVenue.includes('exterior')
        ? 'foreign_exchange'
        : rawVenue.includes('self') || rawVenue.includes('p2p') || rawVenue.includes('autocust')
          ? 'br_self_p2p'
          : 'br_exchange';

    entries.push({
      date,
      type,
      brlTotal: Number(brlTotal.toFixed(2)),
      btcQty: Number(btcQty.toFixed(8)),
      unitPriceBrl: Math.round(unitPriceBrl),
      unitPriceUsd: Math.round(unitPriceBrl / usdBrl),
      usdBrlAtDate: usdBrl,
      source: 'importado',
      venue,
      platform: platIdx !== -1 ? r[platIdx] : undefined,
      notes: notesIdx !== -1 ? r[notesIdx] : undefined,
      txid: txidIdx !== -1 ? r[txidIdx] || undefined : undefined,
      quoteCurrency: 'BRL',
      quoteTotal: Number(brlTotal.toFixed(2)),
      quoteUnitPrice: Math.round(unitPriceBrl),
      quoteFee: 0,
      fxSource: 'BRL',
      needsFxConversion: false,
    });
  }

  return finalizeParseResult(
    'bitcofre_generic',
    'BitCofre / CSV genérico',
    false,
    entries,
    skipped
  );
}

/** Auto-detects exchange CSV format and parses all valid BTC buy/sell entries. */
export function parseGlobalExchangeCsv(
  csvText: string,
  fallbackQuote: MarketQuote
): GlobalCsvParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('O CSV precisa ter cabeçalho e pelo menos uma linha de operação.');
  }

  const format = detectExchangeFormat(rows[0]);
  switch (format) {
    case 'binance_spot_trade':
      return parseBinanceSpotTrade(rows, fallbackQuote);
    case 'binance_order_history':
      return parseBinanceOrderHistory(rows, fallbackQuote);
    case 'binance_statement':
      return parseBinanceStatement(rows, fallbackQuote);
    case 'coinbase':
      return parseCoinbase(rows, fallbackQuote);
    case 'kraken':
      return parseKraken(rows, fallbackQuote);
    case 'bybit':
      return parseBybit(rows, fallbackQuote);
    case 'okx':
      return parseOkx(rows, fallbackQuote);
    case 'kucoin':
      return parseKucoin(rows, fallbackQuote);
    default:
      return parseGenericBitCofre(rows, fallbackQuote);
  }
}

/**
 * Fetches deduplicated historical PTAX BCB (for USD/USDT/USDC/BUSD/FDUSD) and
 * Frankfurter (for EUR) rates for all dates in the parsed CSV, with caching
 * and bounded concurrency.
 */
export async function resolveForeignCsvFxRates(
  parsed: GlobalCsvParseResult,
  fallbackQuote: MarketQuote,
  onProgress?: (progress: FxProgress) => void,
  signal?: AbortSignal
): Promise<GlobalCsvParseResult> {
  const tasksMap = new Map<string, { currency: 'USD' | 'EUR'; date: string }>();
  for (const e of parsed.entries) {
    if (!e.needsFxConversion) continue;
    const fxCurrency: 'USD' | 'EUR' = e.quoteCurrency === 'EUR' ? 'EUR' : 'USD';
    const key = `${fxCurrency}:${e.date}`;
    if (!tasksMap.has(key)) {
      tasksMap.set(key, { currency: fxCurrency, date: e.date });
    }
  }

  const tasks = Array.from(tasksMap.entries());
  if (tasks.length === 0) return parsed;

  const usdFallback = fallbackQuote.usdBrl || 5.75;
  const resolved = new Map<string, { rate: number; source: string }>();
  let done = 0;

  const workerCount = Math.min(4, tasks.length);
  let cursor = 0;

  const runWorker = async () => {
    while (cursor < tasks.length) {
      const idx = cursor++;
      const [key, task] = tasks[idx];
      const cached = fxRateCache.get(key);
      if (cached) {
        resolved.set(key, cached);
      } else {
        const result =
          task.currency === 'EUR'
            ? await fetchHistoricalEurBrl(task.date, usdFallback, signal)
            : await fetchHistoricalUsdBrl(task.date, usdFallback, signal);
        fxRateCache.set(key, result);
        resolved.set(key, result);
      }
      done++;
      onProgress?.({ done, total: tasks.length, date: task.date, currency: task.currency });
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  const convertedEntries: ParsedExchangeEntry[] = parsed.entries.map((entry) => {
    if (!entry.needsFxConversion) return entry;
    const fxCurrency: 'USD' | 'EUR' = entry.quoteCurrency === 'EUR' ? 'EUR' : 'USD';
    const fx = resolved.get(`${fxCurrency}:${entry.date}`) || {
      rate: fxCurrency === 'EUR' ? usdFallback * 1.08 : usdFallback,
      source: 'Referência',
    };
    const usdFx =
      fxCurrency === 'USD'
        ? fx
        : resolved.get(`USD:${entry.date}`) || { rate: usdFallback, source: 'Referência' };

    const feeInQuote =
      entry.feeAsset && isBitcoinAsset(entry.feeAsset)
        ? entry.quoteFee * entry.quoteUnitPrice
        : entry.quoteFee;

    const brlTotal = Number((entry.quoteTotal * fx.rate).toFixed(2));
    const unitPriceBrl = entry.quoteUnitPrice > 0 ? Math.round(entry.quoteUnitPrice * fx.rate) : 0;
    const feeBrl = feeInQuote > 0 ? Number((feeInQuote * fx.rate).toFixed(2)) : undefined;
    const unitPriceUsd = USD_PEGGED.has(entry.quoteCurrency)
      ? Math.round(entry.quoteUnitPrice)
      : Math.round(unitPriceBrl / Math.max(0.01, usdFx.rate));

    return {
      ...entry,
      brlTotal,
      unitPriceBrl,
      unitPriceUsd,
      usdBrlAtDate: usdFx.rate,
      feeBrl,
      fxSource: fx.source,
    };
  });

  return {
    ...parsed,
    entries: convertedEntries,
  };
}

/** Flags imported rows that match an already saved entry by txid or date+type+btcQty+platform. */
export function markDuplicateEntries(
  candidates: ParsedExchangeEntry[],
  existingEntries: BitcoinEntry[]
): ParsedExchangeEntry[] {
  const txidSet = new Set(
    existingEntries.map((e) => (e.txid || '').trim().toLowerCase()).filter(Boolean)
  );
  const sigSet = new Set(
    existingEntries.map(
      (e) => `${e.date}|${e.type}|${e.btcQty.toFixed(8)}|${(e.platform || '').trim().toLowerCase()}`
    )
  );

  return candidates.map((c) => {
    const cleanTxid = (c.txid || '').trim().toLowerCase();
    const sig = `${c.date}|${c.type}|${c.btcQty.toFixed(8)}|${(c.platform || '').trim().toLowerCase()}`;
    const isDuplicate = (cleanTxid.length > 0 && txidSet.has(cleanTxid)) || sigSet.has(sig);
    return { ...c, isDuplicate };
  });
}

/** Strips importer-only metadata before persisting entries to the workspace. */
export function stripImportMetadata(entries: ParsedExchangeEntry[]): Omit<BitcoinEntry, 'id'>[] {
  return entries.map((e) => ({
    date: e.date,
    type: e.type,
    brlTotal: e.brlTotal,
    btcQty: e.btcQty,
    unitPriceBrl: e.unitPriceBrl,
    unitPriceUsd: e.unitPriceUsd,
    usdBrlAtDate: e.usdBrlAtDate,
    feeBrl: e.feeBrl,
    source: e.source,
    venue: e.venue,
    platform: e.platform,
    notes: e.notes,
    txid: e.txid,
    walletId: e.walletId,
  }));
}
