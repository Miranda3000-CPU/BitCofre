import {
  DEFAULT_BUCKETS,
  DEFAULT_MARKET_QUOTE,
  DEFAULT_SETTINGS,
} from '../constants/bitcofreDefaults';
import { BitcoinEntry } from '../types/bitcoin';
import { runBitcoinEngine } from '../utils/bitcoinEngine';

describe('runBitcoinEngine', () => {
  it('retorna estado zerado quando não há lançamentos', () => {
    const result = runBitcoinEngine({
      entries: [],
      quote: DEFAULT_MARKET_QUOTE,
      history: [],
      wallets: [],
      cushionMovements: [],
      buckets: DEFAULT_BUCKETS,
      settings: DEFAULT_SETTINGS,
    });

    expect(result.currentBtc).toBe(0);
    expect(result.currentSats).toBe(0);
    expect(result.avgPriceBrl).toBe(0);
    expect(result.buysCount).toBe(0);
    expect(result.evolutionSeries).toHaveLength(0);
    expect(result.monthlyFiscal).toHaveLength(0);
  });

  it('calcula preço médio ponderado, isenção de R$ 35 mil, DARF 4600 e IRPF anual', () => {
    const entries: BitcoinEntry[] = [
      {
        id: 'buy-1',
        date: '2026-01-10',
        type: 'compra',
        brlTotal: 40000,
        btcQty: 0.2,
        unitPriceBrl: 200000,
        unitPriceUsd: 40000,
        usdBrlAtDate: 5,
        source: 'manual',
        venue: 'br_self_p2p',
      },
      {
        id: 'sell-exempt',
        date: '2026-02-15',
        type: 'venda',
        brlTotal: 20000,
        btcQty: 0.05,
        unitPriceBrl: 400000,
        unitPriceUsd: 80000,
        usdBrlAtDate: 5,
        source: 'manual',
        venue: 'br_exchange',
      },
      {
        id: 'sell-taxable',
        date: '2026-03-20',
        type: 'venda',
        brlTotal: 45000,
        btcQty: 0.1,
        unitPriceBrl: 450000,
        unitPriceUsd: 90000,
        usdBrlAtDate: 5,
        source: 'manual',
        venue: 'br_exchange',
      },
    ];

    const result = runBitcoinEngine({
      entries,
      quote: DEFAULT_MARKET_QUOTE,
      history: [],
      wallets: [],
      cushionMovements: [{ id: 'c1', date: '2026-01-10', kind: 'deposito', amountBrl: 5000 }],
      buckets: DEFAULT_BUCKETS,
      settings: DEFAULT_SETTINGS,
    });

    expect(result.currentBtc).toBeCloseTo(0.05, 8);
    expect(result.avgPriceBrl).toBeCloseTo(200000, 2);
    expect(result.cushionBalanceBrl).toBe(5000);

    const jan = result.monthlyFiscal.find((m) => m.monthKey === '2026-01');
    expect(jan?.offExchangeVolumeBrl).toBe(40000);
    expect(jan?.decriptoStatus).toBe('obrigatorio_35k');

    const feb = result.monthlyFiscal.find((m) => m.monthKey === '2026-02');
    expect(feb?.brTaxExempt).toBe(true);
    expect(feb?.darf4600DueBrl).toBe(0);
    expect(feb?.brRealizedProfitBrl).toBeCloseTo(10000, 2);

    const mar = result.monthlyFiscal.find((m) => m.monthKey === '2026-03');
    expect(mar?.brTaxExempt).toBe(false);
    expect(mar?.brRealizedProfitBrl).toBeCloseTo(25000, 2);
    expect(mar?.darf4600DueBrl).toBeCloseTo(3750, 2);

    const ir2026 = result.annualIrpfByYear.find((y) => y.year === '2026');
    expect(ir2026).toBeDefined();
    expect(ir2026?.costEndOfYearBrl).toBeCloseTo(10000, 2);
    expect(ir2026?.mandatoryBensDireitos).toBe(true);
    expect(ir2026?.exemptProfitTotalBrl).toBeCloseTo(10000, 2);
    expect(ir2026?.darf4600TotalBrl).toBeCloseTo(3750, 2);
  });

  it('separa apuração de corretora no exterior sob a Lei 14.754/2023 (15% anual)', () => {
    const entries: BitcoinEntry[] = [
      {
        id: 'buy-ext',
        date: '2026-04-01',
        type: 'compra',
        brlTotal: 10000,
        btcQty: 0.1,
        unitPriceBrl: 100000,
        unitPriceUsd: 20000,
        usdBrlAtDate: 5,
        source: 'manual',
        venue: 'foreign_exchange',
      },
      {
        id: 'sell-ext',
        date: '2026-05-01',
        type: 'venda',
        brlTotal: 20000,
        btcQty: 0.1,
        unitPriceBrl: 200000,
        unitPriceUsd: 40000,
        usdBrlAtDate: 5,
        source: 'manual',
        venue: 'foreign_exchange',
      },
    ];

    const result = runBitcoinEngine({
      entries,
      quote: DEFAULT_MARKET_QUOTE,
      history: [],
      wallets: [],
      cushionMovements: [],
      buckets: DEFAULT_BUCKETS,
      settings: DEFAULT_SETTINGS,
    });

    const may = result.monthlyFiscal.find((m) => m.monthKey === '2026-05');
    expect(may?.foreignSalesTotalBrl).toBe(20000);
    expect(may?.foreignRealizedProfitBrl).toBe(10000);
    expect(may?.foreignTaxEstimatedBrl).toBe(1500);
    expect(may?.darf4600DueBrl).toBe(0);
  });

  it('usa série diária oficial do CDI (BCB SGS 12) quando cdiHistory é informado', () => {
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);

    const entries: BitcoinEntry[] = [
      {
        id: 'buy-cdi',
        date: twoDaysAgo,
        type: 'compra',
        brlTotal: 10000,
        btcQty: 0.02,
        unitPriceBrl: 500000,
        unitPriceUsd: 100000,
        usdBrlAtDate: 5,
        source: 'manual',
        venue: 'br_exchange',
      },
    ];

    const withDailyCdi = runBitcoinEngine({
      entries,
      quote: DEFAULT_MARKET_QUOTE,
      history: [],
      cdiHistory: [
        { date: twoDaysAgo, dailyRatePct: 0.05 },
        { date: yesterday, dailyRatePct: 1.0 },
        { date: today, dailyRatePct: 1.0 },
      ],
      wallets: [],
      cushionMovements: [],
      buckets: DEFAULT_BUCKETS,
      settings: { ...DEFAULT_SETTINGS, annualCdiPercent: 0 },
    });

    // 10000 * 1.01 * 1.01 = 10201
    expect(withDailyCdi.cdiEquivalentBrl).toBeCloseTo(10201, 2);
  });
});
