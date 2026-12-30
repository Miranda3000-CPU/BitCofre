import React, { useMemo } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BitcoinEntry, BitcoinGoal, HistoricalPricePoint, MarketQuote } from '../types/bitcoin';
import {
  formatBrlCompact,
  formatBtc,
  formatDateBr,
  formatPercent,
  formatSats,
} from '../utils/bitcoinFormatters';
import {
  buildBuyPriceVsAverage,
  buildDrawdownSeries,
  buildGoalProjection,
  buildMonthlyFlow,
  buildPlatformShare,
  buildSatsAccumulation,
} from '../utils/painelCharts';
import { Card } from './ui/Card';

interface PainelChartsExtraProps {
  entries: BitcoinEntry[];
  history: HistoricalPricePoint[];
  quote: MarketQuote;
  primaryGoal: BitcoinGoal | undefined;
  hideValues: boolean;
}

const MONTH_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

function monthLabel(month: string): string {
  const [year, m] = month.split('-');
  return `${MONTH_SHORT[Number(m) - 1] ?? m}/${year.slice(2)}`;
}

function ChartCard({
  title,
  context,
  empty,
  children,
}: {
  title: string;
  context: string;
  empty?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
        {title}
      </h3>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{context}</p>
      {empty ? (
        <p className="mt-6 mb-6 text-sm text-slate-500 dark:text-slate-400">{empty}</p>
      ) : (
        <div className="mt-3 h-56">
          <ResponsiveContainer width="100%" height="100%">
            {children as React.ReactElement}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

const axisTick = { fontSize: 11 };

export function PainelChartsExtra({
  entries,
  history,
  quote,
  primaryGoal,
  hideValues,
}: PainelChartsExtraProps) {
  const sats = useMemo(
    () =>
      buildSatsAccumulation(entries).map((p) => ({
        date: formatDateBr(p.date),
        sats: p.sats,
      })),
    [entries]
  );
  const flow = useMemo(
    () =>
      buildMonthlyFlow(entries).map((p) => ({
        month: monthLabel(p.month),
        compras: Math.round(p.comprasBrl),
        vendas: Math.round(p.vendasBrl),
        liquido: Math.round(p.liquidoBrl),
      })),
    [entries]
  );
  const buyVsAvg = useMemo(
    () =>
      buildBuyPriceVsAverage(entries).map((p) => ({
        date: formatDateBr(p.date),
        compra: Math.round(p.precoCompraBrl),
        medio: Math.round(p.precoMedioBrl),
      })),
    [entries]
  );
  const share = useMemo(() => buildPlatformShare(entries), [entries]);
  const drawdown = useMemo(
    () =>
      buildDrawdownSeries(history, quote.athBrl).map((p) => ({
        date: formatDateBr(p.date),
        drawdown: Number(p.drawdownPercent.toFixed(1)),
      })),
    [history, quote.athBrl]
  );
  const goal = useMemo(
    () =>
      buildGoalProjection(
        entries,
        primaryGoal?.targetBtc || 0.1,
        new Date().toISOString().slice(0, 10)
      ),
    [entries, primaryGoal]
  );
  const goalData = [
    { label: 'Acumulado', btc: Number(goal.currentBtc.toFixed(8)) },
    { label: 'Falta para a meta', btc: Number(goal.remainingBtc.toFixed(8)) },
  ];
  const hasEntries = entries.length > 0;
  const emptyEntries = 'Registre aportes em Aportes para ver este gráfico com os seus dados.';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <ChartCard
        title="Sats acumulados"
        context="Responde: estou acumulando? É o saldo líquido em satoshis após cada lançamento — sobe nas compras, desce nas vendas, independente do preço do dia."
        empty={hasEntries ? undefined : emptyEntries}
      >
        <ComposedChart data={sats} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
          <XAxis dataKey="date" tick={axisTick} minTickGap={40} />
          <YAxis
            tick={axisTick}
            width={76}
            tickFormatter={(v: number) =>
              new Intl.NumberFormat('pt-BR', { notation: 'compact' }).format(v)
            }
          />
          <Tooltip formatter={(value) => [formatSats(Number(value ?? 0), hideValues), 'Saldo']} />
          <Area
            type="stepAfter"
            dataKey="sats"
            name="Saldo em sats"
            stroke="#F7931A"
            fill="#F7931A"
            fillOpacity={0.18}
            strokeWidth={2}
          />
        </ComposedChart>
      </ChartCard>

      <ChartCard
        title="Aportes por mês"
        context="Responde: mantenho o ritmo? Barras mostram quanto entrou em compras e quanto saiu em vendas a cada mês — meses sem barra são meses sem aporte."
        empty={hasEntries ? undefined : emptyEntries}
      >
        <ComposedChart data={flow} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
          <XAxis dataKey="month" tick={axisTick} minTickGap={24} />
          <YAxis
            tick={axisTick}
            width={76}
            tickFormatter={(v: number) => formatBrlCompact(v, hideValues)}
          />
          <Tooltip
            formatter={(value, name) => [
              formatBrlCompact(Number(value ?? 0), hideValues),
              String(name),
            ]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="compras" name="Compras" fill="#34d399" radius={[4, 4, 0, 0]} />
          <Bar dataKey="vendas" name="Vendas" fill="#fb7185" radius={[4, 4, 0, 0]} />
        </ComposedChart>
      </ChartCard>

      <ChartCard
        title="Preço de cada compra × preço médio"
        context="Responde: comprei bem? Cada ponto é o preço pago numa compra; a linha é o seu preço médio logo depois dela. Compras abaixo da linha puxaram o médio para baixo."
        empty={buyVsAvg.length > 0 ? undefined : emptyEntries}
      >
        <ComposedChart data={buyVsAvg} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
          <XAxis dataKey="date" tick={axisTick} minTickGap={40} />
          <YAxis
            tick={axisTick}
            width={84}
            domain={['auto', 'auto']}
            tickFormatter={(v: number) => formatBrlCompact(v, hideValues)}
          />
          <Tooltip
            formatter={(value, name) => [
              formatBrlCompact(Number(value ?? 0), hideValues),
              String(name),
            ]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line
            type="monotone"
            dataKey="compra"
            name="Preço da compra"
            stroke="#F7931A"
            strokeWidth={0}
            dot={{ r: 3.5, fill: '#F7931A' }}
          />
          <Line
            type="stepAfter"
            dataKey="medio"
            name="Preço médio após a compra"
            stroke="#38bdf8"
            strokeWidth={2}
            dot={false}
          />
        </ComposedChart>
      </ChartCard>

      <ChartCard
        title="Onde está o seu BTC"
        context="Responde: onde está concentrado? Saldo líquido por plataforma informada nos lançamentos — concentração alta numa só é risco de contraparte a vigiar."
        empty={share.length > 0 ? undefined : emptyEntries}
      >
        <ComposedChart
          data={share}
          layout="vertical"
          margin={{ top: 8, right: 16, bottom: 0, left: 8 }}
        >
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
          <XAxis
            type="number"
            tick={axisTick}
            tickFormatter={(v: number) =>
              new Intl.NumberFormat('pt-BR', { notation: 'compact' }).format(v)
            }
          />
          <YAxis type="category" dataKey="platform" tick={axisTick} width={130} />
          <Tooltip
            formatter={(value, _name, item) => [
              `${formatSats(Number(value ?? 0), hideValues)} (${formatPercent(
                Number((item?.payload as { percent?: number })?.percent ?? 0),
                1
              )})`,
              'Saldo',
            ]}
          />
          <Bar dataKey="sats" name="Saldo em sats" fill="#f59e0b" radius={[0, 4, 4, 0]} />
        </ComposedChart>
      </ChartCard>

      <ChartCard
        title="Distância do topo (drawdown vs. ATH)"
        context="Responde: o momento é de desconto ou euforia? Mostra quantos % o preço esteve abaixo do recorde histórico (ATH) a cada dia do último ano; 0% é o topo."
        empty={
          drawdown.length > 0
            ? undefined
            : 'Histórico de preços ainda não carregado. Atualize a cotação para ver este gráfico.'
        }
      >
        <ComposedChart data={drawdown} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
          <XAxis dataKey="date" tick={axisTick} minTickGap={48} />
          <YAxis
            tick={axisTick}
            width={52}
            domain={['auto', 0]}
            tickFormatter={(v: number) => `${v}%`}
          />
          <Tooltip
            formatter={(value) => [
              `${Number(value ?? 0)
                .toFixed(1)
                .replace('.', ',')}%`,
              'Abaixo do ATH',
            ]}
          />
          <Area
            type="monotone"
            dataKey="drawdown"
            name="Drawdown"
            stroke="#38bdf8"
            fill="#38bdf8"
            fillOpacity={0.18}
            strokeWidth={2}
          />
        </ComposedChart>
      </ChartCard>

      <ChartCard
        title={`Meta ${primaryGoal ? `“${primaryGoal.title}”` : 'de 0,1 BTC'}: quanto falta`}
        context={
          goal.monthsToGoal !== null && goal.remainingBtc > 0
            ? `Responde: quando chego lá? No ritmo líquido dos últimos meses (${formatBtc(goal.paceBtcPerMonth, hideValues)} BTC/mês), faltam cerca de ${Math.ceil(goal.monthsToGoal)} ${Math.ceil(goal.monthsToGoal) === 1 ? 'mês' : 'meses'} — projeção pelo seu ritmo, sem assumir preço.`
            : 'Responde: quando chego lá? Compara o acumulado com a meta; a projeção de prazo aparece quando há ritmo líquido positivo de acumulação.'
        }
        empty={hasEntries ? undefined : emptyEntries}
      >
        <ComposedChart data={goalData} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
          <XAxis dataKey="label" tick={axisTick} />
          <YAxis
            tick={axisTick}
            width={64}
            tickFormatter={(v: number) =>
              new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(v)
            }
          />
          <Tooltip
            formatter={(value) => [
              `${formatBtc(Number(value ?? 0), hideValues)} BTC`,
              'Quantidade',
            ]}
          />
          <Bar dataKey="btc" name="BTC" fill="#34d399" radius={[4, 4, 0, 0]} />
        </ComposedChart>
      </ChartCard>
    </div>
  );
}
