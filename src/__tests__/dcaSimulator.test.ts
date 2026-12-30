import { HistoricalCdiPoint, HistoricalPricePoint } from '../types/bitcoin';
import {
  buildCdiAccumulator,
  computeXirrAnnualPercent,
  generateContributionDates,
  priceOnOrBefore,
  simulateDca,
} from '../utils/dcaSimulator';

describe('generateContributionDates', () => {
  it('gera aportes mensais mantendo o dia-âncora', () => {
    expect(generateContributionDates('2024-01-15', '2024-04-15', 'monthly')).toEqual([
      '2024-01-15',
      '2024-02-15',
      '2024-03-15',
      '2024-04-15',
    ]);
  });

  it('limita o dia em meses curtos e volta ao âncora (31/01 -> 29/02 -> 31/03)', () => {
    expect(generateContributionDates('2024-01-31', '2024-04-30', 'monthly')).toEqual([
      '2024-01-31',
      '2024-02-29',
      '2024-03-31',
      '2024-04-30',
    ]);
    expect(generateContributionDates('2023-01-31', '2023-03-31', 'monthly')).toEqual([
      '2023-01-31',
      '2023-02-28',
      '2023-03-31',
    ]);
  });

  it('gera aportes diários, semanais e quinzenais inclusive nas bordas', () => {
    expect(generateContributionDates('2024-03-01', '2024-03-03', 'daily')).toHaveLength(3);
    expect(generateContributionDates('2024-03-01', '2024-03-15', 'weekly')).toEqual([
      '2024-03-01',
      '2024-03-08',
      '2024-03-15',
    ]);
    expect(generateContributionDates('2024-03-01', '2024-03-29', 'biweekly')).toEqual([
      '2024-03-01',
      '2024-03-15',
      '2024-03-29',
    ]);
  });

  it('retorna vazio para intervalo invertido ou data inválida', () => {
    expect(generateContributionDates('2024-03-10', '2024-03-01', 'monthly')).toEqual([]);
    expect(generateContributionDates('inválida', '2024-03-01', 'monthly')).toEqual([]);
  });
});

describe('priceOnOrBefore', () => {
  const prices: HistoricalPricePoint[] = [
    { date: '2024-01-10', btcBrl: 200_000, btcUsd: 0 },
    { date: '2024-01-12', btcBrl: 210_000, btcUsd: 0 },
  ];

  it('usa o último preço conhecido (carry-forward)', () => {
    expect(priceOnOrBefore(prices, '2024-01-11')).toBe(200_000);
    expect(priceOnOrBefore(prices, '2024-01-12')).toBe(210_000);
    expect(priceOnOrBefore(prices, '2024-06-01')).toBe(210_000);
  });

  it('retorna null antes do início da série', () => {
    expect(priceOnOrBefore(prices, '2024-01-09')).toBeNull();
    expect(priceOnOrBefore([], '2024-01-09')).toBeNull();
  });
});

describe('computeXirrAnnualPercent', () => {
  it('calcula a TIR de um aporte único dobrado em 2 anos', () => {
    const xirr = computeXirrAnnualPercent(
      [{ date: '2022-01-01', amountBrl: 1000 }],
      2000,
      '2024-01-01'
    );
    expect(xirr).not.toBeNull();
    expect(xirr as number).toBeCloseTo(41.4, 0); // sqrt(2) - 1
  });

  it('retorna null em período menor que 1 ano', () => {
    expect(
      computeXirrAnnualPercent([{ date: '2024-01-01', amountBrl: 1000 }], 1500, '2024-07-01')
    ).toBeNull();
  });

  it('retorna TIR negativa quando o valor final é menor que o aportado', () => {
    const xirr = computeXirrAnnualPercent(
      [
        { date: '2022-01-01', amountBrl: 1000 },
        { date: '2023-01-01', amountBrl: 1000 },
      ],
      1500,
      '2024-01-01'
    );
    expect(xirr).not.toBeNull();
    expect(xirr as number).toBeLessThan(0);
  });
});

describe('buildCdiAccumulator', () => {
  const cdi: HistoricalCdiPoint[] = [
    { date: '2024-01-02', dailyRatePct: 0.05 },
    { date: '2024-01-03', dailyRatePct: 0.05 },
    { date: '2024-01-04', dailyRatePct: 0.05 },
  ];

  it('capitaliza apenas as taxas posteriores ao aporte', () => {
    const acc = buildCdiAccumulator(cdi);
    const value = acc.valueAt([{ date: '2024-01-02', amountBrl: 1000 }], '2024-01-04');
    expect(value).not.toBeNull();
    expect(value as number).toBeCloseTo(1000 * Math.pow(1.0005, 2), 6);
  });

  it('retorna null sem série', () => {
    expect(
      buildCdiAccumulator([]).valueAt([{ date: '2024-01-02', amountBrl: 1 }], '2024-01-04')
    ).toBeNull();
  });
});

describe('simulateDca', () => {
  const prices: HistoricalPricePoint[] = [
    { date: '2023-01-01', btcBrl: 100_000, btcUsd: 0 },
    { date: '2023-02-01', btcBrl: 200_000, btcUsd: 0 },
    { date: '2023-03-01', btcBrl: 50_000, btcUsd: 0 },
  ];

  it('acumula BTC, preço médio, lucro e evolução', () => {
    const r = simulateDca({
      amountBrl: 100,
      frequency: 'monthly',
      startIsoDate: '2023-01-01',
      endIsoDate: '2023-03-01',
      prices,
      currentPriceBrl: 150_000,
    });
    expect(r.contributionCount).toBe(3);
    expect(r.totalInvestedBrl).toBe(300);
    // 100/100k + 100/200k + 100/50k = 0,001 + 0,0005 + 0,002
    expect(r.totalBtc).toBeCloseTo(0.0035, 10);
    expect(r.totalSats).toBe(350_000);
    expect(r.averagePriceBrl).toBeCloseTo(300 / 0.0035, 2);
    expect(r.currentValueBrl).toBeCloseTo(525, 6);
    expect(r.profitBrl).toBeCloseTo(225, 6);
    expect(r.profitPercent).toBeCloseTo(75, 6);
    expect(r.cashValueBrl).toBe(300);
    expect(r.evolution).toHaveLength(3);
    expect(r.evolution[2].investedBrl).toBe(300);
    expect(r.xirrAnnualPercent).toBeNull(); // menos de 1 ano
  });

  it('ignora aportes anteriores ao histórico e registra os pulados', () => {
    const r = simulateDca({
      amountBrl: 100,
      frequency: 'monthly',
      startIsoDate: '2022-11-01',
      endIsoDate: '2023-01-01',
      prices,
    });
    expect(r.skippedDates).toEqual(['2022-11-01', '2022-12-01']);
    expect(r.contributionCount).toBe(1);
  });

  it('valor zero ou inválido não gera aportes', () => {
    const r = simulateDca({
      amountBrl: 0,
      frequency: 'weekly',
      startIsoDate: '2023-01-01',
      endIsoDate: '2023-03-01',
      prices,
    });
    expect(r.contributionCount).toBe(0);
    expect(r.totalInvestedBrl).toBe(0);
    expect(r.averagePriceBrl).toBe(0);
  });

  it('inclui comparação CDI quando a série é fornecida', () => {
    const cdiSeries: HistoricalCdiPoint[] = [
      { date: '2023-01-02', dailyRatePct: 0.1 },
      { date: '2023-02-02', dailyRatePct: 0.1 },
    ];
    const r = simulateDca({
      amountBrl: 100,
      frequency: 'monthly',
      startIsoDate: '2023-01-01',
      endIsoDate: '2023-02-01',
      prices,
      cdiSeries,
    });
    expect(r.cdiValueBrl).not.toBeNull();
    expect(r.cdiValueBrl as number).toBeGreaterThan(200);
  });
});
