import { jest } from '@jest/globals';
import { DEFAULT_MARKET_QUOTE } from '../constants/bitcofreDefaults';
import {
  fetchBtcPriceForDate,
  fetchHistoricalUsdBrl,
  fetchLiveBitcoinQuote,
  fetchLiveBrazilianRates,
  fetchLiveUsdBrl,
} from '../utils/bitcoinPriceService';

function mockResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as unknown as Response;
}

describe('bitcoinPriceService multi-source', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('consulta PTAX BCB para USD/BRL ao vivo quando disponível', async () => {
    globalThis.fetch = jest.fn(async (input) => {
      const url = String(input);
      if (url.includes('bcdata.sgs.1')) {
        return mockResponse([{ data: '14/12/2026', valor: '5.8123' }]);
      }
      return mockResponse({}, 404);
    }) as typeof fetch;

    const fx = await fetchLiveUsdBrl();
    expect(fx).toEqual({ rate: 5.8123, source: 'PTAX BCB' });
  });

  it('faz fallback para Open ER quando PTAX BCB falha', async () => {
    globalThis.fetch = jest.fn(async (input) => {
      const url = String(input);
      if (url.includes('bcdata.sgs.1')) {
        return mockResponse({}, 503);
      }
      if (url.includes('open.er-api.com')) {
        return mockResponse({ rates: { BRL: 5.79 } });
      }
      return mockResponse({}, 404);
    }) as typeof fetch;

    const fx = await fetchLiveUsdBrl();
    expect(fx).toEqual({ rate: 5.79, source: 'Open ER' });
  });

  it('consulta BCB SGS (CDI e Selic) e BrasilAPI (IPCA) em fetchLiveBrazilianRates', async () => {
    globalThis.fetch = jest.fn(async (input) => {
      const url = String(input);
      if (url.includes('bcdata.sgs.4389')) {
        return mockResponse([{ data: '14/12/2026', valor: '14.15' }]);
      }
      if (url.includes('bcdata.sgs.432')) {
        return mockResponse([{ data: '14/12/2026', valor: '14.25' }]);
      }
      if (url.includes('brasilapi.com.br')) {
        return mockResponse([
          { nome: 'CDI', valor: 14.1 },
          { nome: 'Selic', valor: 14.25 },
          { nome: 'IPCA', valor: 4.87 },
        ]);
      }
      return mockResponse({}, 404);
    }) as typeof fetch;

    const rates = await fetchLiveBrazilianRates();
    expect(rates).toEqual({
      cdiAnnualPercent: 14.15,
      selicAnnualPercent: 14.25,
      ipcaAnnualPercent: 4.87,
      source: 'BCB SGS 4389',
    });
  });

  it('combina Mempool.space + PTAX BCB histórica em fetchBtcPriceForDate', async () => {
    globalThis.fetch = jest.fn(async (input) => {
      const url = String(input);
      if (url.includes('mempool.space/api/v1/historical-price')) {
        return mockResponse({ prices: [{ USD: 90000 }] });
      }
      if (url.includes('bcdata.sgs.1')) {
        return mockResponse([{ data: '10/01/2026', valor: '6.0' }]);
      }
      return mockResponse({}, 404);
    }) as typeof fetch;

    const hist = await fetchBtcPriceForDate('2026-01-10', DEFAULT_MARKET_QUOTE);
    expect(hist).toEqual({
      btcUsd: 90000,
      usdBrl: 6,
      usdBrlSource: 'PTAX BCB',
      btcBrl: 540000,
    });
  });

  it('combina Mempool.space + PTAX BCB + BCB CDI em fetchLiveBitcoinQuote quando CoinGecko falha', async () => {
    globalThis.fetch = jest.fn(async (input) => {
      const url = String(input);
      if (url.includes('bcdata.sgs.1')) {
        return mockResponse([{ valor: '5.5' }]);
      }
      if (url.includes('bcdata.sgs.4389')) {
        return mockResponse([{ valor: '13.9' }]);
      }
      if (url.includes('bcdata.sgs.432')) {
        return mockResponse([{ valor: '14.0' }]);
      }
      if (url.includes('brasilapi.com.br')) {
        return mockResponse([{ nome: 'IPCA', valor: 4.5 }]);
      }
      if (url.includes('mempool.space/api/v1/prices')) {
        return mockResponse({ USD: 100000 });
      }
      return mockResponse({}, 500);
    }) as typeof fetch;

    const quote = await fetchLiveBitcoinQuote(DEFAULT_MARKET_QUOTE);
    expect(quote.btcUsd).toBe(100000);
    expect(quote.usdBrl).toBe(5.5);
    expect(quote.usdBrlSource).toBe('PTAX BCB');
    expect(quote.btcBrl).toBe(550000);
    expect(quote.cdiAnnualPercent).toBe(13.9);
    expect(quote.selicAnnualPercent).toBe(14.0);
    expect(quote.ipcaAnnualPercent).toBe(4.5);
    expect(quote.cdiSource).toBe('BCB SGS 4389');
    expect(quote.source).toBe('Mempool.space');
  });

  it('usa Frankfurter como fallback histórico quando PTAX BCB está indisponível', async () => {
    globalThis.fetch = jest.fn(async (input) => {
      const url = String(input);
      if (url.includes('bcdata.sgs.1')) {
        return mockResponse({}, 503);
      }
      if (url.includes('frankfurter.app')) {
        return mockResponse({ rates: { BRL: 5.64 } });
      }
      return mockResponse({}, 404);
    }) as typeof fetch;

    const fx = await fetchHistoricalUsdBrl('2026-01-10', 5.75);
    expect(fx).toEqual({ rate: 5.64, source: 'Frankfurter' });
  });
});
