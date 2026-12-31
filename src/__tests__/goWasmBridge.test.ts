import { jest } from '@jest/globals';
import { DEFAULT_MARKET_QUOTE, DEFAULT_SETTINGS } from '../constants/bitcofreDefaults';
import {
  getEngineBackend,
  initGoWasmEngine,
  resetGoWasmBridgeForTests,
  runBitcoinEngineWithBridge,
} from '../utils/goWasmBridge';

describe('goWasmBridge', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetGoWasmBridgeForTests();
    delete (window as { bitcofreRunEngine?: unknown }).bitcofreRunEngine;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetGoWasmBridgeForTests();
    delete (window as { bitcofreRunEngine?: unknown }).bitcofreRunEngine;
  });

  it('usa fallback transparente em TypeScript quando o binário WASM não existe', async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValue({
      ok: false,
      headers: { get: () => 'text/html' },
    } as unknown as Response);

    const backend = await initGoWasmEngine('/wasm/bitcofre.wasm', '/wasm/wasm_exec.js');
    expect(backend).toBe('ts-fallback');
    expect(getEngineBackend()).toBe('ts-fallback');

    const { result, backend: usedBackend } = runBitcoinEngineWithBridge({
      entries: [
        {
          id: '1',
          date: '2026-05-01',
          type: 'compra',
          brlTotal: 1000,
          btcQty: 0.002,
          unitPriceBrl: 500000,
          unitPriceUsd: 86000,
          usdBrlAtDate: 5.8,
          source: 'manual',
          venue: 'br_exchange',
        },
      ],
      quote: DEFAULT_MARKET_QUOTE,
      history: [],
      wallets: [],
      cushionMovements: [],
      buckets: [],
      settings: DEFAULT_SETTINGS,
    });

    expect(usedBackend).toBe('ts-fallback');
    expect(result.currentBtc).toBeCloseTo(0.002, 8);
  });

  it('executa pelo binding Go WASM quando disponível', async () => {
    const mockResult = {
      currentBtc: 0.05,
      currentSats: 5_000_000,
    };
    const mockRunner = jest.fn<(s: string) => string>().mockReturnValue(JSON.stringify(mockResult));
    (window as { bitcofreRunEngine?: (s: string) => string }).bitcofreRunEngine = mockRunner;

    const backend = await initGoWasmEngine();
    expect(backend).toBe('go-wasm');

    const payload = runBitcoinEngineWithBridge({
      entries: [],
      quote: DEFAULT_MARKET_QUOTE,
      history: [],
      wallets: [],
      cushionMovements: [],
      buckets: [],
      settings: DEFAULT_SETTINGS,
    });

    expect(mockRunner).toHaveBeenCalledTimes(1);
    expect(payload.backend).toBe('go-wasm');
    expect(payload.result.currentBtc).toBe(0.05);
  });
});
