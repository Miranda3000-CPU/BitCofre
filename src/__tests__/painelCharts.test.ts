import { BitcoinEntry } from '../types/bitcoin';
import {
  buildBuyPriceVsAverage,
  buildDrawdownSeries,
  buildGoalProjection,
  buildMonthlyFlow,
  buildPlatformShare,
  buildSatsAccumulation,
} from '../utils/painelCharts';

function entry(partial: Partial<BitcoinEntry>): BitcoinEntry {
  return {
    id: Math.random().toString(36).slice(2),
    date: '2024-01-01',
    type: 'compra',
    brlTotal: 100,
    btcQty: 0.001,
    unitPriceBrl: 100_000,
    unitPriceUsd: 0,
    usdBrlAtDate: 5,
    source: 'manual',
    ...partial,
  };
}

const entries: BitcoinEntry[] = [
  entry({ date: '2024-01-10', brlTotal: 100, btcQty: 0.001, platform: 'Bipa' }),
  entry({
    date: '2024-01-20',
    brlTotal: 200,
    btcQty: 0.001,
    unitPriceBrl: 200_000,
    platform: 'Binance',
  }),
  entry({ date: '2024-02-05', type: 'venda', brlTotal: 150, btcQty: 0.0005, platform: 'Binance' }),
];

describe('buildSatsAccumulation', () => {
  it('acumula saldo líquido lançamento a lançamento', () => {
    const points = buildSatsAccumulation(entries);
    expect(points.map((p) => p.sats)).toEqual([100_000, 200_000, 150_000]);
  });

  it('vazio sem lançamentos', () => {
    expect(buildSatsAccumulation([])).toEqual([]);
  });
});

describe('buildMonthlyFlow', () => {
  it('agrupa compras e vendas por mês', () => {
    const flow = buildMonthlyFlow(entries);
    expect(flow).toEqual([
      { month: '2024-01', comprasBrl: 300, vendasBrl: 0, liquidoBrl: 300, aportes: 2 },
      { month: '2024-02', comprasBrl: 0, vendasBrl: 150, liquidoBrl: -150, aportes: 0 },
    ]);
  });
});

describe('buildBuyPriceVsAverage', () => {
  it('preço médio móvel após cada compra; venda não altera o médio', () => {
    const points = buildBuyPriceVsAverage([
      ...entries,
      entry({ date: '2024-03-01', brlTotal: 75, btcQty: 0.0005, unitPriceBrl: 150_000 }),
    ]);
    expect(points).toHaveLength(3);
    expect(points[0].precoMedioBrl).toBeCloseTo(100_000, 2);
    expect(points[1].precoMedioBrl).toBeCloseTo(150_000, 2);
    // Após vender 0,0005 ao custo médio, restam 0,0015 BTC custando R$ 225;
    // nova compra de 0,0005 por R$ 75 mantém o médio em R$ 150 mil.
    expect(points[2].precoMedioBrl).toBeCloseTo(150_000, 2);
  });
});

describe('buildPlatformShare', () => {
  it('saldo líquido e percentual por plataforma', () => {
    const share = buildPlatformShare(entries);
    expect(share[0]).toEqual({
      platform: 'Bipa',
      sats: 100_000,
      percent: expect.closeTo(66.67, 1),
    });
    expect(share[1].platform).toBe('Binance');
    expect(share[1].sats).toBe(50_000);
  });

  it('usa o venue quando a plataforma não foi informada', () => {
    const share = buildPlatformShare([entry({ platform: undefined, venue: 'br_exchange' })]);
    expect(share[0].platform).toBe('Exchange brasileira');
  });
});

describe('buildDrawdownSeries', () => {
  it('distância percentual até o ATH, limitada a 0', () => {
    const series = buildDrawdownSeries(
      [
        { date: '2024-01-01', btcBrl: 400_000, btcUsd: 0 },
        { date: '2024-01-02', btcBrl: 600_000, btcUsd: 0 },
      ],
      500_000
    );
    expect(series[0].drawdownPercent).toBeCloseTo(-20, 6);
    expect(series[1].drawdownPercent).toBe(0);
    expect(buildDrawdownSeries([], 0)).toEqual([]);
  });
});

describe('buildGoalProjection', () => {
  it('projeta meses até a meta pelo ritmo recente', () => {
    const monthly = Array.from({ length: 6 }, (_, i) =>
      entry({ date: `2024-0${i + 1}-01`, btcQty: 0.01, brlTotal: 1000 })
    );
    const projection = buildGoalProjection(monthly, 0.1, '2024-06-01');
    expect(projection.currentBtc).toBeCloseTo(0.06, 10);
    expect(projection.remainingBtc).toBeCloseTo(0.04, 10);
    expect(projection.percent).toBeCloseTo(60, 6);
    expect(projection.monthsToGoal).not.toBeNull();
    expect(projection.monthsToGoal as number).toBeGreaterThan(2);
    expect(projection.monthsToGoal as number).toBeLessThan(6);
  });

  it('sem ritmo positivo, não projeta data', () => {
    const projection = buildGoalProjection([], 0.1, '2024-06-01');
    expect(projection.monthsToGoal).toBeNull();
    expect(projection.percent).toBe(0);
  });
});
