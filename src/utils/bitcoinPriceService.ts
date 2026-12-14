import { HistoricalPricePoint, MarketQuote } from '../types/bitcoin';

async function fetchUsdBrlRate(signal: AbortSignal): Promise<number | null> {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal });
    if (res.ok) {
      const json = await res.json();
      const rate = Number(json?.rates?.BRL);
      if (Number.isFinite(rate) && rate > 0) return Number(rate.toFixed(4));
    }
  } catch {
    // try next
  }

  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=BRL', { signal });
    if (res.ok) {
      const json = await res.json();
      const rate = Number(json?.rates?.BRL);
      if (Number.isFinite(rate) && rate > 0) return Number(rate.toFixed(4));
    }
  } catch {
    // ignore
  }

  return null;
}

export async function fetchLiveBitcoinQuote(current: MarketQuote): Promise<MarketQuote> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 9000);

  try {
    // Try CoinGecko full coin endpoint first (provides BRL, USD & ATH)
    try {
      const cgRes = await fetch(
        'https://api.coingecko.com/api/v3/coins/bitcoin?localization=false&tickers=false&community_data=false&developer_data=false',
        { signal: controller.signal }
      );
      if (cgRes.ok) {
        const data = await cgRes.json();
        const btcUsd = Number(data?.market_data?.current_price?.usd);
        const btcBrl = Number(data?.market_data?.current_price?.brl);
        const athUsd = Number(data?.market_data?.ath?.usd);
        const athBrl = Number(data?.market_data?.ath?.brl);
        if (Number.isFinite(btcUsd) && btcUsd > 0 && Number.isFinite(btcBrl) && btcBrl > 0) {
          const usdBrl = Number((btcBrl / btcUsd).toFixed(4));
          return {
            btcBrl: Math.round(btcBrl),
            btcUsd: Math.round(btcUsd),
            usdBrl,
            athUsd: Number.isFinite(athUsd) && athUsd > 0 ? Math.round(athUsd) : current.athUsd,
            athBrl:
              Number.isFinite(athBrl) && athBrl > 0
                ? Math.round(athBrl)
                : Math.round((athUsd || current.athUsd) * usdBrl),
            source: 'CoinGecko',
            updatedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Fallback to Coinbase + FX
    }

    const [cbUsdRes, cbBrlRes, fxRate] = await Promise.all([
      fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot', { signal: controller.signal }).catch(
        () => null
      ),
      fetch('https://api.coinbase.com/v2/prices/BTC-BRL/spot', { signal: controller.signal }).catch(
        () => null
      ),
      fetchUsdBrlRate(controller.signal),
    ]);

    let btcUsd = current.btcUsd;
    let btcBrl = current.btcBrl;
    let usdBrl = fxRate || current.usdBrl;
    let gotLive = false;

    if (cbUsdRes && cbUsdRes.ok) {
      const j = await cbUsdRes.json();
      const val = Number(j?.data?.amount);
      if (Number.isFinite(val) && val > 0) {
        btcUsd = Math.round(val);
        gotLive = true;
      }
    }

    if (cbBrlRes && cbBrlRes.ok) {
      const j = await cbBrlRes.json();
      const val = Number(j?.data?.amount);
      if (Number.isFinite(val) && val > 0) {
        btcBrl = Math.round(val);
        gotLive = true;
      }
    } else if (gotLive) {
      btcBrl = Math.round(btcUsd * usdBrl);
    }

    if (btcUsd > 0 && btcBrl > 0) {
      usdBrl = Number((btcBrl / btcUsd).toFixed(4));
    }

    if (!gotLive && !fxRate) {
      throw new Error('Não foi possível atualizar a cotação do Bitcoin agora.');
    }

    return {
      btcBrl,
      btcUsd,
      usdBrl,
      athUsd: current.athUsd,
      athBrl: Math.round(current.athUsd * usdBrl),
      source: 'Coinbase',
      updatedAt: new Date().toISOString(),
    };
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

    if (!brlRes || !brlRes.ok) return [];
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

    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchBtcPriceForDate(
  isoDate: string,
  fallbackQuote: MarketQuote
): Promise<{ btcBrl: number; btcUsd: number; usdBrl: number }> {
  const cleanDate = isoDate.slice(0, 10);
  const [yyyy, mm, dd] = cleanDate.split('-');
  if (!yyyy || !mm || !dd) {
    return {
      btcBrl: fallbackQuote.btcBrl,
      btcUsd: fallbackQuote.btcUsd,
      usdBrl: fallbackQuote.usdBrl,
    };
  }

  try {
    const unix = Math.floor(Date.parse(`${cleanDate}T12:00:00Z`) / 1000);
    if (Number.isFinite(unix) && unix > 1230940800) {
      const memRes = await fetch(
        `https://mempool.space/api/v1/historical-price?currency=USD&timestamp=${unix}`
      );
      if (memRes.ok) {
        const mj = await memRes.json();
        const priceObj = Array.isArray(mj?.prices) ? mj.prices[0] : mj?.prices;
        const btcUsd = Number(priceObj?.USD);
        const fxUsdBrl = Number(mj?.exchangeRates?.USDBRL) || fallbackQuote.usdBrl;
        if (Number.isFinite(btcUsd) && btcUsd > 0) {
          return {
            btcUsd: Math.round(btcUsd),
            usdBrl: Number(fxUsdBrl.toFixed(4)),
            btcBrl: Math.round(btcUsd * fxUsdBrl),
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
  };
}
