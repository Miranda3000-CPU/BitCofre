import { HistoricalCdiPoint, HistoricalPricePoint, MarketQuote } from '../types/bitcoin';

export interface BrazilianRatesResult {
  cdiAnnualPercent: number | null;
  selicAnnualPercent: number | null;
  ipcaAnnualPercent: number | null;
  source: string;
}

function toBrDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function fromBrDate(brDate: string): string {
  const [d, m, y] = (brDate || '').trim().split('/');
  if (!d || !m || !y) return '';
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const ts = Date.parse(`${isoDate.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(ts)) return isoDate;
  return new Date(ts + deltaDays * 86_400_000).toISOString().slice(0, 10);
}

export async function fetchLiveUsdBrl(
  signal?: AbortSignal
): Promise<{ rate: number; source: string } | null> {
  // 1. Banco Central do Brasil (PTAX oficial - Série 1)
  try {
    const res = await fetch(
      'https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados/ultimos/3?formato=json',
      { signal }
    );
    if (res.ok) {
      const rows = (await res.json()) as Array<{ data: string; valor: string }>;
      if (Array.isArray(rows) && rows.length > 0) {
        const latest = rows[rows.length - 1];
        const rate = Number(String(latest.valor).replace(',', '.'));
        if (Number.isFinite(rate) && rate > 0) {
          return { rate: Number(rate.toFixed(4)), source: 'PTAX BCB' };
        }
      }
    }
  } catch {
    // fallback to FX market APIs
  }

  // 2. Open Exchange Rates API
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal });
    if (res.ok) {
      const json = await res.json();
      const rate = Number(json?.rates?.BRL);
      if (Number.isFinite(rate) && rate > 0) {
        return { rate: Number(rate.toFixed(4)), source: 'Open ER' };
      }
    }
  } catch {
    // try next
  }

  // 3. Frankfurter (ECB)
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=BRL', { signal });
    if (res.ok) {
      const json = await res.json();
      const rate = Number(json?.rates?.BRL);
      if (Number.isFinite(rate) && rate > 0) {
        return { rate: Number(rate.toFixed(4)), source: 'Frankfurter' };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

export async function fetchHistoricalUsdBrl(
  isoDate: string,
  fallbackRate: number,
  signal?: AbortSignal
): Promise<{ rate: number; source: string }> {
  const cleanDate = isoDate.slice(0, 10);

  // 1. PTAX BCB (Série 1) com janela de 10 dias anteriores para cobrir fins de semana/feriados
  try {
    const startBr = toBrDate(shiftIsoDate(cleanDate, -10));
    const endBr = toBrDate(cleanDate);
    const res = await fetch(
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial=${startBr}&dataFinal=${endBr}`,
      { signal }
    );
    if (res.ok) {
      const rows = (await res.json()) as Array<{ data: string; valor: string }>;
      if (Array.isArray(rows) && rows.length > 0) {
        const latest = rows[rows.length - 1];
        const rate = Number(String(latest.valor).replace(',', '.'));
        if (Number.isFinite(rate) && rate > 0) {
          return { rate: Number(rate.toFixed(4)), source: 'PTAX BCB' };
        }
      }
    }
  } catch {
    // try Frankfurter
  }

  // 2. Frankfurter histórico
  try {
    const res = await fetch(`https://api.frankfurter.app/${cleanDate}?from=USD&to=BRL`, { signal });
    if (res.ok) {
      const json = await res.json();
      const rate = Number(json?.rates?.BRL);
      if (Number.isFinite(rate) && rate > 0) {
        return { rate: Number(rate.toFixed(4)), source: 'Frankfurter' };
      }
    }
  } catch {
    // ignore
  }

  return { rate: Number((fallbackRate || 5.75).toFixed(4)), source: 'Referência' };
}

export async function fetchHistoricalEurBrl(
  isoDate: string,
  fallbackUsdBrl: number,
  signal?: AbortSignal
): Promise<{ rate: number; source: string }> {
  const cleanDate = isoDate.slice(0, 10);

  try {
    const res = await fetch(`https://api.frankfurter.app/${cleanDate}?from=EUR&to=BRL`, { signal });
    if (res.ok) {
      const json = await res.json();
      const rate = Number(json?.rates?.BRL);
      if (Number.isFinite(rate) && rate > 0) {
        return { rate: Number(rate.toFixed(4)), source: 'Frankfurter' };
      }
    }
  } catch {
    // fallback below
  }

  return {
    rate: Number(((fallbackUsdBrl || 5.75) * 1.08).toFixed(4)),
    source: 'Referência',
  };
}

export async function fetchLiveBrazilianRates(signal?: AbortSignal): Promise<BrazilianRatesResult> {
  let cdiAnnualPercent: number | null = null;
  let selicAnnualPercent: number | null = null;
  let ipcaAnnualPercent: number | null = null;
  const sources: string[] = [];

  const [bcbCdiRes, bcbSelicRes, brasilApiRes] = await Promise.all([
    fetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.4389/dados/ultimos/1?formato=json', {
      signal,
    }).catch(() => null),
    fetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json', {
      signal,
    }).catch(() => null),
    fetch('https://brasilapi.com.br/api/taxas/v1', { signal }).catch(() => null),
  ]);

  if (bcbCdiRes && bcbCdiRes.ok) {
    try {
      const rows = (await bcbCdiRes.json()) as Array<{ valor: string }>;
      const val = Number(String(rows?.[0]?.valor || '').replace(',', '.'));
      if (Number.isFinite(val) && val > 0) {
        cdiAnnualPercent = Number(val.toFixed(2));
        sources.push('BCB SGS 4389');
      }
    } catch {
      // ignore
    }
  }

  if (bcbSelicRes && bcbSelicRes.ok) {
    try {
      const rows = (await bcbSelicRes.json()) as Array<{ valor: string }>;
      const val = Number(String(rows?.[0]?.valor || '').replace(',', '.'));
      if (Number.isFinite(val) && val > 0) {
        selicAnnualPercent = Number(val.toFixed(2));
      }
    } catch {
      // ignore
    }
  }

  if (brasilApiRes && brasilApiRes.ok) {
    try {
      const list = (await brasilApiRes.json()) as Array<{ nome: string; valor: number }>;
      if (Array.isArray(list)) {
        for (const item of list) {
          const name = (item.nome || '').toLowerCase();
          const val = Number(item.valor);
          if (!Number.isFinite(val) || val <= 0) continue;
          if (name === 'cdi' && cdiAnnualPercent === null) {
            cdiAnnualPercent = Number(val.toFixed(2));
            sources.push('BrasilAPI');
          } else if (name === 'selic' && selicAnnualPercent === null) {
            selicAnnualPercent = Number(val.toFixed(2));
          } else if (name === 'ipca' && ipcaAnnualPercent === null) {
            ipcaAnnualPercent = Number(val.toFixed(2));
          }
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    cdiAnnualPercent,
    selicAnnualPercent,
    ipcaAnnualPercent,
    source: sources[0] || 'Manual',
  };
}

export async function fetchHistoricalCdiSeries(
  startIsoDate: string
): Promise<HistoricalCdiPoint[]> {
  const cleanStart = startIsoDate.slice(0, 10);
  const todayIso = new Date().toISOString().slice(0, 10);
  if (!cleanStart || cleanStart > todayIso) return [];

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 9000);

  try {
    // Divide em janelas de até 4 anos para respeitar limites da API SGS Série 12
    const chunks: Array<{ start: string; end: string }> = [];
    let cursor = cleanStart;
    while (cursor <= todayIso && chunks.length < 5) {
      const nextChunkEnd = shiftIsoDate(cursor, 365 * 4);
      const end = nextChunkEnd < todayIso ? nextChunkEnd : todayIso;
      chunks.push({ start: cursor, end });
      cursor = shiftIsoDate(end, 1);
    }

    const responses = await Promise.all(
      chunks.map((chunk) =>
        fetch(
          `https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=${toBrDate(chunk.start)}&dataFinal=${toBrDate(chunk.end)}`,
          { signal: controller.signal }
        ).catch(() => null)
      )
    );

    const byDate = new Map<string, HistoricalCdiPoint>();
    for (const res of responses) {
      if (!res || !res.ok) continue;
      const rows = (await res.json()) as Array<{ data: string; valor: string }>;
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        const iso = fromBrDate(row.data);
        const dailyRatePct = Number(String(row.valor).replace(',', '.'));
        if (iso && Number.isFinite(dailyRatePct) && dailyRatePct >= 0) {
          byDate.set(iso, { date: iso, dailyRatePct });
        }
      }
    }

    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchLiveBitcoinQuote(current: MarketQuote): Promise<MarketQuote> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 9500);

  try {
    const [fxLive, brRates, cgRes] = await Promise.all([
      fetchLiveUsdBrl(controller.signal),
      fetchLiveBrazilianRates(controller.signal),
      fetch(
        'https://api.coingecko.com/api/v3/coins/bitcoin?localization=false&tickers=false&community_data=false&developer_data=false',
        { signal: controller.signal }
      ).catch(() => null),
    ]);

    const cdiAnnualPercent = brRates.cdiAnnualPercent ?? current.cdiAnnualPercent;
    const selicAnnualPercent = brRates.selicAnnualPercent ?? current.selicAnnualPercent;
    const ipcaAnnualPercent = brRates.ipcaAnnualPercent ?? current.ipcaAnnualPercent;
    const cdiSource = brRates.cdiAnnualPercent !== null ? brRates.source : current.cdiSource;

    if (cgRes && cgRes.ok) {
      try {
        const data = await cgRes.json();
        const btcUsd = Number(data?.market_data?.current_price?.usd);
        const btcBrl = Number(data?.market_data?.current_price?.brl);
        const athUsd = Number(data?.market_data?.ath?.usd);
        const athBrl = Number(data?.market_data?.ath?.brl);
        if (Number.isFinite(btcUsd) && btcUsd > 0 && Number.isFinite(btcBrl) && btcBrl > 0) {
          const usdBrl = fxLive?.rate || Number((btcBrl / btcUsd).toFixed(4));
          const usdBrlSource = fxLive?.source || 'CoinGecko';
          return {
            btcBrl: Math.round(btcBrl),
            btcUsd: Math.round(btcUsd),
            usdBrl,
            usdBrlSource,
            athUsd: Number.isFinite(athUsd) && athUsd > 0 ? Math.round(athUsd) : current.athUsd,
            athBrl:
              Number.isFinite(athBrl) && athBrl > 0
                ? Math.round(athBrl)
                : Math.round((athUsd || current.athUsd) * usdBrl),
            cdiAnnualPercent,
            selicAnnualPercent,
            ipcaAnnualPercent,
            cdiSource,
            source: 'CoinGecko',
            updatedAt: new Date().toISOString(),
          };
        }
      } catch {
        // Fallback to Coinbase / Mempool.space
      }
    }

    const [cbUsdRes, cbBrlRes, mempoolRes] = await Promise.all([
      fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot', { signal: controller.signal }).catch(
        () => null
      ),
      fetch('https://api.coinbase.com/v2/prices/BTC-BRL/spot', { signal: controller.signal }).catch(
        () => null
      ),
      fetch('https://mempool.space/api/v1/prices', { signal: controller.signal }).catch(() => null),
    ]);

    let btcUsd = current.btcUsd;
    let btcBrl = current.btcBrl;
    let usdBrl = fxLive?.rate || current.usdBrl;
    const usdBrlSource = fxLive?.source || current.usdBrlSource || 'Referência';
    let source = '';

    if (cbUsdRes && cbUsdRes.ok) {
      const j = await cbUsdRes.json();
      const val = Number(j?.data?.amount);
      if (Number.isFinite(val) && val > 0) {
        btcUsd = Math.round(val);
        source = 'Coinbase';
      }
    }

    if (!source && mempoolRes && mempoolRes.ok) {
      const mj = await mempoolRes.json();
      const val = Number(mj?.USD);
      if (Number.isFinite(val) && val > 0) {
        btcUsd = Math.round(val);
        source = 'Mempool.space';
      }
    }

    if (cbBrlRes && cbBrlRes.ok) {
      const j = await cbBrlRes.json();
      const val = Number(j?.data?.amount);
      if (Number.isFinite(val) && val > 0) {
        btcBrl = Math.round(val);
        if (!source) source = 'Coinbase';
      }
    } else if (source) {
      btcBrl = Math.round(btcUsd * usdBrl);
    }

    if (!fxLive && btcUsd > 0 && btcBrl > 0 && source === 'Coinbase') {
      usdBrl = Number((btcBrl / btcUsd).toFixed(4));
    }

    if (!source && !fxLive && brRates.cdiAnnualPercent === null) {
      throw new Error('Não foi possível atualizar as cotações agora.');
    }

    return {
      btcBrl,
      btcUsd,
      usdBrl,
      usdBrlSource,
      athUsd: current.athUsd,
      athBrl: Math.round(current.athUsd * usdBrl),
      cdiAnnualPercent,
      selicAnnualPercent,
      ipcaAnnualPercent,
      cdiSource,
      source: source || current.source,
      updatedAt: new Date().toISOString(),
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchBitcoinIntradayChart(
  currentQuote: MarketQuote
): Promise<HistoricalPricePoint[]> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 9000);

  try {
    const [brlRes, usdRes] = await Promise.all([
      fetch('https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=brl&days=1', {
        signal: controller.signal,
      }).catch(() => null),
      fetch('https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=1', {
        signal: controller.signal,
      }).catch(() => null),
    ]);

    if (!brlRes || !brlRes.ok) return [];
    const brlJson = await brlRes.json();
    const usdJson = usdRes && usdRes.ok ? await usdRes.json() : null;
    const brlPrices: [number, number][] = Array.isArray(brlJson?.prices) ? brlJson.prices : [];
    const usdPrices: [number, number][] = Array.isArray(usdJson?.prices) ? usdJson.prices : [];
    const usdByTimestamp = new Map(usdPrices.map(([timestamp, price]) => [timestamp, price]));

    return brlPrices
      .filter(
        ([timestamp, price]) => Number.isFinite(timestamp) && Number.isFinite(price) && price > 0
      )
      .map(([timestamp, priceBrl]) => ({
        date: new Date(timestamp).toISOString(),
        btcBrl: Math.round(priceBrl),
        btcUsd: Math.round(
          usdByTimestamp.get(timestamp) || priceBrl / Math.max(1, currentQuote.usdBrl)
        ),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchBitcoinHistoricalChart(
  currentQuote: MarketQuote
): Promise<HistoricalPricePoint[]> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 9000);

  try {
    const [brlRes, usdRes] = await Promise.all([
      fetch(
        'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=brl&days=365&interval=daily',
        { signal: controller.signal }
      ).catch(() => null),
      fetch(
        'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily',
        { signal: controller.signal }
      ).catch(() => null),
    ]);

    if (brlRes && brlRes.ok) {
      const brlJson = await brlRes.json();
      const usdJson = usdRes && usdRes.ok ? await usdRes.json() : null;

      const brlPrices: [number, number][] = Array.isArray(brlJson?.prices) ? brlJson.prices : [];
      const usdPrices: [number, number][] = Array.isArray(usdJson?.prices) ? usdJson.prices : [];

      const usdByDate = new Map<string, number>();
      for (const [ts, price] of usdPrices) {
        const d = new Date(ts).toISOString().slice(0, 10);
        usdByDate.set(d, price);
      }

      const byDate = new Map<string, HistoricalPricePoint>();
      for (const [ts, priceBrl] of brlPrices) {
        const date = new Date(ts).toISOString().slice(0, 10);
        const priceUsd = usdByDate.get(date) || priceBrl / Math.max(1, currentQuote.usdBrl);
        byDate.set(date, {
          date,
          btcBrl: Math.round(priceBrl),
          btcUsd: Math.round(priceUsd),
        });
      }

      if (byDate.size > 0) {
        return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
      }
    }

    // Fallback via Mempool.space (12 checkpoints mensais) + USD/BRL
    const today = new Date();
    const checkpoints: string[] = [];
    for (let m = 11; m >= 0; m--) {
      const dt = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - m, 28));
      checkpoints.push(dt.toISOString().slice(0, 10));
    }
    const memPoints = await Promise.all(
      checkpoints.map(async (date) => {
        const unix = Math.floor(Date.parse(`${date}T12:00:00Z`) / 1000);
        try {
          const r = await fetch(
            `https://mempool.space/api/v1/historical-price?currency=USD&timestamp=${unix}`,
            { signal: controller.signal }
          );
          if (!r.ok) return null;
          const mj = await r.json();
          const priceObj = Array.isArray(mj?.prices) ? mj.prices[0] : mj?.prices;
          const btcUsd = Number(priceObj?.USD);
          if (!Number.isFinite(btcUsd) || btcUsd <= 0) return null;
          return {
            date,
            btcUsd: Math.round(btcUsd),
            btcBrl: Math.round(btcUsd * (currentQuote.usdBrl || 5.75)),
          };
        } catch {
          return null;
        }
      })
    );

    return memPoints.filter((p): p is HistoricalPricePoint => p !== null);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchBtcPriceForDate(
  isoDate: string,
  fallbackQuote: MarketQuote
): Promise<{ btcBrl: number; btcUsd: number; usdBrl: number; usdBrlSource?: string }> {
  const cleanDate = isoDate.slice(0, 10);
  const [yyyy, mm, dd] = cleanDate.split('-');
  if (!yyyy || !mm || !dd) {
    return {
      btcBrl: fallbackQuote.btcBrl,
      btcUsd: fallbackQuote.btcUsd,
      usdBrl: fallbackQuote.usdBrl,
      usdBrlSource: fallbackQuote.usdBrlSource,
    };
  }

  try {
    const unix = Math.floor(Date.parse(`${cleanDate}T12:00:00Z`) / 1000);
    if (Number.isFinite(unix) && unix > 1230940800) {
      const [memRes, historicalFx] = await Promise.all([
        fetch(`https://mempool.space/api/v1/historical-price?currency=USD&timestamp=${unix}`).catch(
          () => null
        ),
        fetchHistoricalUsdBrl(cleanDate, fallbackQuote.usdBrl),
      ]);
      if (memRes && memRes.ok) {
        const mj = await memRes.json();
        const priceObj = Array.isArray(mj?.prices) ? mj.prices[0] : mj?.prices;
        const btcUsd = Number(priceObj?.USD);
        if (Number.isFinite(btcUsd) && btcUsd > 0) {
          return {
            btcUsd: Math.round(btcUsd),
            usdBrl: historicalFx.rate,
            usdBrlSource: historicalFx.source,
            btcBrl: Math.round(btcUsd * historicalFx.rate),
          };
        }
      }
    }
  } catch {
    // fallback to CoinGecko
  }

  try {
    const cgRes = await fetch(
      `https://api.coingecko.com/api/v3/coins/bitcoin/history?date=${dd}-${mm}-${yyyy}&localization=false`
    );
    if (cgRes.ok) {
      const data = await cgRes.json();
      const btcUsd = Number(data?.market_data?.current_price?.usd);
      const btcBrl = Number(data?.market_data?.current_price?.brl);
      if (Number.isFinite(btcBrl) && btcBrl > 0 && Number.isFinite(btcUsd) && btcUsd > 0) {
        return {
          btcBrl: Math.round(btcBrl),
          btcUsd: Math.round(btcUsd),
          usdBrl: Number((btcBrl / btcUsd).toFixed(4)),
          usdBrlSource: 'CoinGecko',
        };
      }
    }
  } catch {
    // ignore
  }

  return {
    btcBrl: fallbackQuote.btcBrl,
    btcUsd: fallbackQuote.btcUsd,
    usdBrl: fallbackQuote.usdBrl,
    usdBrlSource: fallbackQuote.usdBrlSource,
  };
}
