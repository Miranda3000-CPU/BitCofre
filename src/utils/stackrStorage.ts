import {
  DEFAULT_MARKET_QUOTE,
  DEFAULT_WORKSPACE_STATE,
  SATS_PER_BTC,
} from '../constants/bitcofreDefaults';
import { BitcoinEntry, MarketQuote, SellTranche, StackrWorkspaceState } from '../types/bitcoin';

const STORAGE_WORKSPACE_KEY = 'bitcofre_workspace_v1';
const STORAGE_QUOTE_KEY = 'bitcofre_quote_v1';
const STORAGE_PRIVACY_KEY = 'bitcofre_privacy_v1';

const PREVIOUS_STACKR_KEY = 'stackr_workspace_v1';

const LEGACY_KEYS = [
  'criptofisco_transactions_v1',
  'criptofisco_transactions_v2',
  'criptofisco_rates_v1',
  'criptofisco_etherscan_key_v1',
  'criptofisco_wallets_v1',
  'criptofisco_address_book_v1',
  'stackr_quote_v1',
  'stackr_privacy_v1',
  'stackr_theme_v1',
  'stackr_tour_seen_v1',
];

/** Migração segura: workspaces antigos não têm sellTranches; usa os padrões. */
function normalizeSellTranches(raw: unknown): SellTranche[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_WORKSPACE_STATE.sellTranches;
  }
  const valid = raw.filter(
    (t): t is SellTranche =>
      !!t &&
      typeof t === 'object' &&
      typeof (t as SellTranche).id === 'string' &&
      typeof (t as SellTranche).sellPercent === 'number'
  );
  return valid.length > 0 ? valid : DEFAULT_WORKSPACE_STATE.sellTranches;
}

export function loadWorkspaceState(): StackrWorkspaceState {
  try {
    for (const k of LEGACY_KEYS) {
      localStorage.removeItem(k);
    }
    let raw = localStorage.getItem(STORAGE_WORKSPACE_KEY);
    if (!raw) {
      const migrated = localStorage.getItem(PREVIOUS_STACKR_KEY);
      if (migrated) {
        raw = migrated;
        localStorage.setItem(STORAGE_WORKSPACE_KEY, migrated);
        localStorage.removeItem(PREVIOUS_STACKR_KEY);
      }
    }
    if (!raw) return DEFAULT_WORKSPACE_STATE;
    const parsed = JSON.parse(raw) as Partial<StackrWorkspaceState>;
    return {
      version: 1,
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      dcaPlan: parsed.dcaPlan || DEFAULT_WORKSPACE_STATE.dcaPlan,
      wallets: Array.isArray(parsed.wallets) ? parsed.wallets : [],
      cushionMovements: Array.isArray(parsed.cushionMovements) ? parsed.cushionMovements : [],
      buckets:
        Array.isArray(parsed.buckets) && parsed.buckets.length > 0
          ? parsed.buckets
          : DEFAULT_WORKSPACE_STATE.buckets,
      sellTranches: normalizeSellTranches(parsed.sellTranches),
      goals:
        Array.isArray(parsed.goals) && parsed.goals.length > 0
          ? parsed.goals
          : DEFAULT_WORKSPACE_STATE.goals,
      settings: {
        ...DEFAULT_WORKSPACE_STATE.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return DEFAULT_WORKSPACE_STATE;
  }
}

export function saveWorkspaceState(state: StackrWorkspaceState): void {
  try {
    localStorage.setItem(STORAGE_WORKSPACE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function loadStoredQuote(): MarketQuote {
  try {
    const raw = localStorage.getItem(STORAGE_QUOTE_KEY);
    if (!raw) return DEFAULT_MARKET_QUOTE;
    const parsed = JSON.parse(raw) as MarketQuote;
    if (parsed && typeof parsed.btcBrl === 'number' && parsed.btcBrl > 0) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_MARKET_QUOTE;
}

export function saveStoredQuote(quote: MarketQuote): void {
  try {
    localStorage.setItem(STORAGE_QUOTE_KEY, JSON.stringify(quote));
  } catch {
    // ignore
  }
}

export function loadPrivacyMode(): boolean {
  try {
    return localStorage.getItem(STORAGE_PRIVACY_KEY) === 'true';
  } catch {
    return false;
  }
}

export function savePrivacyMode(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_PRIVACY_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function exportWorkspaceJsonFile(state: StackrWorkspaceState): void {
  const payload = {
    app: 'BitCofre Bitcoin & Fisco Local',
    exportedAt: new Date().toISOString(),
    ...state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bitcofre-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseWorkspaceJsonFile(rawText: string): StackrWorkspaceState {
  const parsed = JSON.parse(rawText) as Partial<StackrWorkspaceState>;
  if (!parsed || !Array.isArray(parsed.entries)) {
    throw new Error('Arquivo JSON inválido. Use um backup exportado pelo BitCofre.');
  }
  return {
    version: 1,
    entries: parsed.entries,
    dcaPlan: parsed.dcaPlan || DEFAULT_WORKSPACE_STATE.dcaPlan,
    wallets: Array.isArray(parsed.wallets) ? parsed.wallets : [],
    cushionMovements: Array.isArray(parsed.cushionMovements) ? parsed.cushionMovements : [],
    buckets:
      Array.isArray(parsed.buckets) && parsed.buckets.length > 0
        ? parsed.buckets
        : DEFAULT_WORKSPACE_STATE.buckets,
    sellTranches: normalizeSellTranches(parsed.sellTranches),
    goals:
      Array.isArray(parsed.goals) && parsed.goals.length > 0
        ? parsed.goals
        : DEFAULT_WORKSPACE_STATE.goals,
    settings: {
      ...DEFAULT_WORKSPACE_STATE.settings,
      ...(parsed.settings || {}),
    },
  };
}

export function exportAportesCsv(entries: BitcoinEntry[]): void {
  const headers = [
    'Data',
    'Tipo',
    'Valor_BRL',
    'Quantidade_BTC',
    'Satoshis',
    'Preco_Unitario_BRL',
    'Preco_Unitario_USD',
    'Origem',
    'Ambiente_Fiscal',
    'Plataforma',
    'Observacoes',
    'TXID',
  ];

  const rows = [...entries]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((e) => [
      e.date,
      e.type === 'compra' ? 'Compra' : 'Venda',
      e.brlTotal.toFixed(2),
      e.btcQty.toFixed(8),
      String(Math.round(e.btcQty * SATS_PER_BTC)),
      e.unitPriceBrl.toFixed(2),
      e.unitPriceUsd.toFixed(2),
      e.source,
      e.venue || (e.source === 'carteira' ? 'br_self_p2p' : 'br_exchange'),
      `"${(e.platform || '').replace(/"/g, '""')}"`,
      `"${(e.notes || '').replace(/"/g, '""')}"`,
      e.txid || '',
    ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bitcofre-aportes-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function parseFlexibleNumber(raw: string): number {
  const cleaned = (raw || '').trim().replace(/R\$|\s|US\$/gi, '');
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

function parseFlexibleDate(raw: string): string {
  const clean = (raw || '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const brMatch = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }
  const ts = Date.parse(raw);
  if (!Number.isNaN(ts)) return new Date(ts).toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

export function parseAportesCsv(
  csvText: string,
  fallbackQuote: MarketQuote
): Omit<BitcoinEntry, 'id'>[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('O CSV precisa ter cabeçalho e pelo menos uma linha de aporte.');
  }

  const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const splitRow = (line: string) =>
    line.split(sep).map((cell) => cell.trim().replace(/^"|"$/g, ''));

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const dateIdx = findCol(['data', 'date', 'dia']);
  const typeIdx = findCol(['tipo', 'type', 'operacao', 'operação']);
  const brlIdx = findCol(['valor', 'brl', 'total', 'reais', 'investido']);
  const btcIdx = findCol(['btc', 'quantidade', 'qty', 'amount']);
  const satsIdx = findCol(['sat']);
  const priceIdx = findCol(['preco', 'preço', 'price', 'cotacao', 'cotação']);
  const platIdx = findCol(['corretora', 'plataforma', 'exchange', 'origem']);
  const notesIdx = findCol(['obs', 'nota', 'note', 'desc']);
  const venueIdx = findCol(['ambiente', 'custodia', 'custódia', 'venue']);

  if (dateIdx === -1 || (brlIdx === -1 && btcIdx === -1 && satsIdx === -1)) {
    throw new Error(
      'Colunas não reconhecidas. Inclua ao menos Data, Valor (BRL) e/ou Quantidade (BTC/sats).'
    );
  }

  const imported: Omit<BitcoinEntry, 'id'>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = splitRow(lines[i]);
    if (row.length < 2) continue;

    const date = parseFlexibleDate(row[dateIdx] || '');
    const rawType = (typeIdx !== -1 ? row[typeIdx] : '').toLowerCase();
    const type: BitcoinEntry['type'] =
      rawType.includes('vend') || rawType.includes('sell') || rawType.includes('sa')
        ? 'venda'
        : 'compra';

    let brlTotal = brlIdx !== -1 ? Math.abs(parseFlexibleNumber(row[brlIdx])) : 0;
    let btcQty = btcIdx !== -1 ? Math.abs(parseFlexibleNumber(row[btcIdx])) : 0;
    if (btcQty === 0 && satsIdx !== -1) {
      btcQty = Math.abs(parseFlexibleNumber(row[satsIdx])) / SATS_PER_BTC;
    }
    let unitPriceBrl = priceIdx !== -1 ? Math.abs(parseFlexibleNumber(row[priceIdx])) : 0;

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

    if (btcQty <= 0 && brlTotal <= 0) continue;

    const rawVenue = (venueIdx !== -1 ? row[venueIdx] : '').toLowerCase();
    const venue: BitcoinEntry['venue'] =
      rawVenue.includes('foreign') || rawVenue.includes('exterior')
        ? 'foreign_exchange'
        : rawVenue.includes('self') || rawVenue.includes('p2p') || rawVenue.includes('autocust')
          ? 'br_self_p2p'
          : 'br_exchange';

    const usdBrl = fallbackQuote.usdBrl || 5.75;
    imported.push({
      date,
      type,
      brlTotal: Number(brlTotal.toFixed(2)),
      btcQty: Number(btcQty.toFixed(8)),
      unitPriceBrl: Math.round(unitPriceBrl),
      unitPriceUsd: Math.round(unitPriceBrl / usdBrl),
      usdBrlAtDate: usdBrl,
      source: 'importado',
      venue,
      platform: platIdx !== -1 ? row[platIdx] : undefined,
      notes: notesIdx !== -1 ? row[notesIdx] : undefined,
    });
  }

  if (imported.length === 0) {
    throw new Error('Nenhuma linha válida de compra ou venda foi encontrada no arquivo.');
  }

  return imported;
}
