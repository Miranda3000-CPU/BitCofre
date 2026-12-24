import {
  DEFAULT_BUCKETS,
  DEFAULT_MARKET_QUOTE,
  DEFAULT_SELL_TRANCHES,
  DEFAULT_SETTINGS,
} from '../constants/bitcofreDefaults';
import { BitcoinEntry } from '../types/bitcoin';
import { runBitcoinEngine } from '../utils/bitcoinEngine';
import {
  computeCycleZone,
  computeRealizationTranches,
  futureValueMonthly,
  simulateScenarios,
} from '../utils/realizationPlan';

describe('computeCycleZone', () => {
  it('classifica as quatro zonas pelos limites de drawdown', () => {
    expect(computeCycleZone(62)).toBe('acumulacao_forte');
    expect(computeCycleZone(50)).toBe('acumulacao_forte');
    expect(computeCycleZone(49.9)).toBe('dca_normal');
    expect(computeCycleZone(30)).toBe('dca_normal');
    expect(computeCycleZone(29.9)).toBe('reduzir_aportes');
    expect(computeCycleZone(0.1)).toBe('reduzir_aportes');
    expect(computeCycleZone(0)).toBe('euforia');
  });
});

describe('computeRealizationTranches', () => {
  const base = {
    tranches: DEFAULT_SELL_TRANCHES,
    currentBtc: 0.1,
    avgPriceBrl: 200_000,
    principalBrl: 20_000,
    athBrl: 700_000,
  };

  it('calcula gatilhos, sats, valores e recuperação acumulada do principal', () => {
    const [t1, t2, t3] = computeRealizationTranches({ ...base, currentPriceBrl: 250_000 });

    expect(t1.triggerPriceBrl).toBe(300_000); // +50% sobre o médio
    expect(t2.triggerPriceBrl).toBe(400_000); // +100% sobre o médio
    expect(t3.triggerPriceBrl).toBe(700_000); // ATH

    expect(t1.btcToSell).toBeCloseTo(0.025, 8);
    expect(t1.satsToSell).toBe(2_500_000);
    expect(t1.estimatedBrl).toBeCloseTo(7_500, 2);
    expect(t2.cumulativeRecoveredBrl).toBeCloseTo(17_500, 2);
    expect(t2.cumulativeRecoveredPctOfPrincipal).toBeCloseTo(87.5, 2);
    expect(t3.cumulativeRecoveredPctOfPrincipal).toBeGreaterThan(100);
  });

  it('marca gatilho atingido só quando o preço alcança o gatilho', () => {
    const below = computeRealizationTranches({ ...base, currentPriceBrl: 299_999 });
    expect(below.every((r) => !r.triggered)).toBe(true);

    const atFirst = computeRealizationTranches({ ...base, currentPriceBrl: 300_000 });
    expect(atFirst[0].triggered).toBe(true);
    expect(atFirst[1].triggered).toBe(false);
    expect(atFirst[2].triggered).toBe(false);
  });

  it('não dispara tranche já executada nem sem posição', () => {
    const executed = computeRealizationTranches({
      ...base,
      currentPriceBrl: 800_000,
      tranches: DEFAULT_SELL_TRANCHES.map((t) => ({ ...t, executedAt: '2026-12-01' })),
    });
    expect(executed.every((r) => !r.triggered)).toBe(true);

    const empty = computeRealizationTranches({
      ...base,
      currentBtc: 0,
      avgPriceBrl: 0,
      principalBrl: 0,
      currentPriceBrl: 800_000,
    });
    expect(empty.every((r) => !r.triggered && r.estimatedBrl === 0)).toBe(true);
  });

  it('limita a soma das tranches a 100% da posição', () => {
    const results = computeRealizationTranches({
      ...base,
      currentPriceBrl: 250_000,
      tranches: [
        { ...DEFAULT_SELL_TRANCHES[0], sellPercent: 60 },
        { ...DEFAULT_SELL_TRANCHES[1], sellPercent: 60 },
        { ...DEFAULT_SELL_TRANCHES[2], sellPercent: 60 },
      ],
    });
    expect(results.map((r) => r.effectiveSellPercent)).toEqual([60, 40, 0]);
  });
});

describe('simulateScenarios', () => {
  it('cenário 0% devolve só o investido e CDI rende acima dele', () => {
    const rows = simulateScenarios({ monthlyBrl: 800, cdiAnnualPercent: 13.65 });
    expect(rows).toHaveLength(8); // 4 taxas × 2 horizontes

    const flat10 = rows.find((r) => r.annualRatePct === 0 && r.years === 10);
    expect(flat10?.investedBrl).toBe(96_000);
    expect(flat10?.btcFinalBrl).toBe(96_000);
    expect(flat10?.btcProfitBrl).toBe(0);
    expect(flat10?.cdiFinalBrl).toBeGreaterThan(96_000);
    expect(flat10?.diffBrl).toBeLessThan(0);
  });

  it('cenário 35% supera o CDI e o lucro cresce com o horizonte', () => {
    const rows = simulateScenarios({ monthlyBrl: 800, cdiAnnualPercent: 13.65 });
    const strong5 = rows.find((r) => r.annualRatePct === 35 && r.years === 5);
    const strong10 = rows.find((r) => r.annualRatePct === 35 && r.years === 10);
    expect(strong10?.diffBrl).toBeGreaterThan(0);
    expect(strong10?.btcProfitBrl).toBeGreaterThan(strong5?.btcProfitBrl ?? 0);
  });

  it('futureValueMonthly com taxa zero é aporte × meses', () => {
    expect(futureValueMonthly(100, 0, 5)).toBe(6_000);
    expect(futureValueMonthly(0, 20, 10)).toBe(0);
  });
});

describe('runBitcoinEngine · Plano de Realização', () => {
  const entries: BitcoinEntry[] = [
    {
      id: 'buy-1',
      date: '2026-01-10',
      type: 'compra',
      brlTotal: 20_000,
      btcQty: 0.1,
      unitPriceBrl: 200_000,
      unitPriceUsd: 40_000,
      usdBrlAtDate: 5,
      source: 'manual',
      venue: 'br_exchange',
    },
  ];

  it('expõe zona, tranches e cenários e alerta tranche atingida', () => {
    const result = runBitcoinEngine({
      entries,
      quote: { ...DEFAULT_MARKET_QUOTE, btcBrl: 320_000, athBrl: 700_000 },
      history: [],
      wallets: [],
      cushionMovements: [],
      buckets: DEFAULT_BUCKETS,
      settings: DEFAULT_SETTINGS,
      sellTranches: DEFAULT_SELL_TRANCHES,
      dcaPlan: { monthlyBrl: 1000, dayOfMonth: 7, btcPercent: 80, cushionPercent: 20 },
    });

    // drawdown = (700k - 320k) / 700k ≈ 54,3% → acumulação forte
    expect(result.cycleZone).toBe('acumulacao_forte');
    expect(result.realizationTranches).toHaveLength(3);
    expect(result.triggeredTranchesCount).toBe(1); // só a de +50% (gatilho 300k)
    expect(result.activeAlerts.some((a) => a.kind === 'realization')).toBe(true);
    expect(result.scenarioRows).toHaveLength(8);
    // aporte mensal em BTC = 1000 × 80% = 800 → investido em 5 anos = 48.000
    expect(result.scenarioRows[0].investedBrl).toBe(48_000);
  });

  it('sem sellTranches/dcaPlan usa os padrões sem quebrar', () => {
    const result = runBitcoinEngine({
      entries: [],
      quote: DEFAULT_MARKET_QUOTE,
      history: [],
      wallets: [],
      cushionMovements: [],
      buckets: DEFAULT_BUCKETS,
      settings: DEFAULT_SETTINGS,
    });
    expect(result.realizationTranches).toHaveLength(DEFAULT_SELL_TRANCHES.length);
    expect(result.triggeredTranchesCount).toBe(0);
    expect(result.scenarioRows.length).toBeGreaterThan(0);
  });
});
