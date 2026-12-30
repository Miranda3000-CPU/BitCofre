import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { Plus, RefreshCw, Target, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import {
  BitcoinEngineResult,
  BitcoinEntry,
  BitcoinGoal,
  EvolutionPoint,
  HistoricalPricePoint,
  MarketQuote,
  StackrSettings,
} from '../types/bitcoin';
import {
  formatBrl,
  formatBrlCompact,
  formatBtc,
  formatPercent,
  formatPercentSigned,
  formatSats,
  formatUsd,
} from '../utils/bitcoinFormatters';
import { Card } from './ui/Card';
import { PainelChartsExtra } from './PainelChartsExtra';
import { Button } from './ui/Button';
import { useAppTheme } from '../hooks/useAppTheme';

type RangeFilter = '1D' | '1S' | '1A' | '2A' | '4A' | 'Tudo';
type QuoteRangeFilter = '1D' | '1S';
type ChartCurrency = 'BRL' | 'USD';
const RANGE_FILTERS: RangeFilter[] = ['1D', '1S', '1A', '2A', '4A', 'Tudo'];
const RANGE_STORAGE_KEY = 'bitcofre:painel:evolution-range';
const CURRENCY_STORAGE_KEY = 'bitcofre:painel:chart-currency';
const CHART_CURRENCIES: ChartCurrency[] = ['BRL', 'USD'];
const BTC_CHART_COLOR = '#F7931A';

const RANGE_LABELS: Record<RangeFilter, string> = {
  '1D': 'Último dia',
  '1S': 'Última semana',
  '1A': 'Último ano',
  '2A': 'Últimos 2 anos',
  '4A': 'Últimos 4 anos',
  Tudo: 'Todo o histórico',
};

const QUOTE_RANGE_LABELS: Record<QuoteRangeFilter, string> = {
  '1D': 'Último dia',
  '1S': 'Última semana',
};

function getInitialRange(): RangeFilter {
  if (typeof window === 'undefined') return 'Tudo';

  try {
    const storedRange = window.localStorage.getItem(RANGE_STORAGE_KEY);
    return RANGE_FILTERS.includes(storedRange as RangeFilter)
      ? (storedRange as RangeFilter)
      : 'Tudo';
  } catch {
    return 'Tudo';
  }
}

function getInitialCurrency(): ChartCurrency {
  if (typeof window === 'undefined') return 'BRL';

  try {
    const storedCurrency = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    return CHART_CURRENCIES.includes(storedCurrency as ChartCurrency)
      ? (storedCurrency as ChartCurrency)
      : 'BRL';
  } catch {
    return 'BRL';
  }
}

function formatChartAmount(
  value: number,
  currency: ChartCurrency,
  hideValues: boolean,
  decimals = 2
): string {
  return currency === 'USD'
    ? formatUsd(value, decimals, hideValues)
    : formatBrl(value, decimals, hideValues);
}

function formatChartAmountCompact(
  value: number,
  currency: ChartCurrency,
  hideValues: boolean
): string {
  return formatChartAmount(value, currency, hideValues, 0);
}

function formatBrlAsChartAmount(
  valueBrl: number,
  currency: ChartCurrency,
  usdBrl: number,
  hideValues: boolean,
  decimals = 2
): string {
  const value = currency === 'USD' ? valueBrl / usdBrl : valueBrl;
  return formatChartAmount(value, currency, hideValues, decimals);
}

function formatBrlAsChartAmountCompact(
  valueBrl: number,
  currency: ChartCurrency,
  usdBrl: number,
  hideValues: boolean
): string {
  return formatBrlAsChartAmount(valueBrl, currency, usdBrl, hideValues, 0);
}

function isEvolutionPoint(value: unknown): value is EvolutionPoint {
  return (
    typeof value === 'object' &&
    value !== null &&
    'btcValueBrl' in value &&
    'investedBrl' in value &&
    'cdiBrl' in value &&
    'date' in value
  );
}

function EvolutionChartTooltip({
  active,
  payload,
  label,
  hideValues,
  currency,
  usdBrl,
}: TooltipContentProps & {
  hideValues: boolean;
  currency: ChartCurrency;
  usdBrl: number;
}) {
  if (!active || !payload?.length) return null;

  const point = payload.map((item) => item.payload).find(isEvolutionPoint);
  if (!point) return null;

  const variationPct =
    point.investedBrl > 0
      ? ((point.btcValueBrl - point.investedBrl) / point.investedBrl) * 100
      : null;
  const variationLabel =
    variationPct === null ? '—' : `${variationPct > 0 ? '+' : ''}${formatPercent(variationPct, 2)}`;

  return (
    <div className="min-w-[220px] rounded-xl border border-slate-200 bg-white/95 px-3 py-2.5 text-xs text-slate-800 shadow-lg backdrop-blur-sm dark:border-slate-700 dark:bg-slate-950/95 dark:text-slate-100">
      <p className="mb-2 font-medium text-slate-500 dark:text-slate-400">{label ?? point.label}</p>
      <div className="space-y-1.5 tabular-nums">
        <p className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F7931A]" aria-hidden="true" />
            Carteira
          </span>
          <span className="font-medium">
            {formatBrlAsChartAmount(point.btcValueBrl, currency, usdBrl, hideValues)}{' '}
            <span
              className={
                hideValues
                  ? 'text-slate-500 dark:text-slate-400'
                  : variationPct !== null && variationPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
              }
            >
              {hideValues ? '••••' : `(${variationLabel})`}
            </span>
          </span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 border-t-2 border-dashed border-[#64748B]" aria-hidden="true" />
            Custo
          </span>
          <span className="font-medium">
            {formatBrlAsChartAmount(point.investedBrl, currency, usdBrl, hideValues)}
          </span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0EA5E9]" aria-hidden="true" />
            CDI
          </span>
          <span className="font-medium">
            {formatBrlAsChartAmount(point.cdiBrl, currency, usdBrl, hideValues)}
          </span>
        </p>
      </div>
    </div>
  );
}

function isHistoricalPricePoint(value: unknown): value is HistoricalPricePoint {
  return (
    typeof value === 'object' &&
    value !== null &&
    'date' in value &&
    'btcBrl' in value &&
    'btcUsd' in value
  );
}

function formatQuoteTooltipDate(value: string, range: QuoteRangeFilter): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;

  return range === '1D'
    ? date.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : date.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
}

function QuoteChartTooltip({
  active,
  payload,
  label,
  hideValues,
  currency,
  range,
}: TooltipContentProps & {
  hideValues: boolean;
  currency: ChartCurrency;
  range: QuoteRangeFilter;
}) {
  if (!active || !payload?.length) return null;

  const point = payload.map((item) => item.payload).find(isHistoricalPricePoint);
  if (!point) return null;

  const value = currency === 'USD' ? point.btcUsd : point.btcBrl;

  return (
    <div className="min-w-[200px] rounded-xl border border-slate-200 bg-white/95 px-3 py-2.5 text-xs text-slate-800 shadow-lg backdrop-blur-sm dark:border-slate-700 dark:bg-slate-950/95 dark:text-slate-100">
      <p className="mb-2 font-medium text-slate-500 dark:text-slate-400">
        {formatQuoteTooltipDate(String(label ?? point.date), range)}
      </p>
      <p className="flex items-center justify-between gap-4 tabular-nums">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#F7931A]" aria-hidden="true" />
          Bitcoin (BTC)
        </span>
        <span className="font-medium">{formatChartAmount(value, currency, hideValues)}</span>
      </p>
    </div>
  );
}

function CurrencyToggle({
  currency,
  onChange,
  label,
}: {
  currency: ChartCurrency;
  onChange: (currency: ChartCurrency) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/[0.06] dark:bg-[#0d0f17]"
    >
      {CHART_CURRENCIES.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onChange(item)}
          aria-pressed={currency === item}
          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
            currency === item
              ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1d2233] dark:text-white'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

interface PainelViewProps {
  engine: BitcoinEngineResult;
  quote: MarketQuote;
  history: HistoricalPricePoint[];
  intradayHistory: HistoricalPricePoint[];
  entries: BitcoinEntry[];
  settings?: StackrSettings;
  primaryGoal: BitcoinGoal | undefined;
  hideValues: boolean;
  isRefreshingQuote: boolean;
  onRefreshQuote: () => void;
  onOpenNewEntry: () => void;
  onNavigateTab: (tab: 'wallets' | 'goals' | 'entries' | 'fiscal') => void;
}

export function PainelView({
  engine,
  quote,
  history,
  intradayHistory,
  entries,
  settings,
  primaryGoal,
  hideValues,
  isRefreshingQuote,
  onRefreshQuote,
  onOpenNewEntry,
  onNavigateTab,
}: PainelViewProps) {
  const [range, setRange] = useState<RangeFilter>(getInitialRange);
  const [quoteRange, setQuoteRange] = useState<QuoteRangeFilter>('1D');
  const [chartCurrency, setChartCurrency] = useState<ChartCurrency>(getInitialCurrency);
  const [chartReferenceTime, setChartReferenceTime] = useState<number | null>(null);
  const { isDark } = useAppTheme();
  const usdBrlForChart = Number.isFinite(quote.usdBrl) && quote.usdBrl > 0 ? quote.usdBrl : 1;

  useEffect(() => {
    const timer = window.setTimeout(() => setChartReferenceTime(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(RANGE_STORAGE_KEY, range);
    } catch {
      return;
    }
  }, [range]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, chartCurrency);
    } catch {
      return;
    }
  }, [chartCurrency]);

  const chartData = useMemo(() => {
    if (range === '1D' || range === '1S') {
      if (chartReferenceTime === null) return [];
      const cutoff = chartReferenceTime - (range === '1D' ? 24 : 168) * 60 * 60 * 1000;
      const prices = range === '1D' ? intradayHistory : history;
      const points = prices.filter((point) => {
        const timestamp = Date.parse(point.date);
        return Number.isFinite(timestamp) && timestamp >= cutoff;
      });
      const sortedEntries = [...entries].sort((a, b) => a.date.localeCompare(b.date));
      const annualCdi =
        Math.max(0, settings?.annualCdiPercent ?? quote.cdiAnnualPercent ?? 13.65) / 100;

      return points.map((point) => {
        const pointDate = point.date.slice(0, 10);
        let btcBalance = 0;
        let invested = 0;
        let cdiBalance = 0;

        for (const entry of sortedEntries) {
          if (entry.date.slice(0, 10) > pointDate) break;
          const elapsedDays = Math.max(
            0,
            (Date.parse(pointDate + 'T00:00:00Z') -
              Date.parse(entry.date.slice(0, 10) + 'T00:00:00Z')) /
              86400000
          );
          const cdiValue = entry.brlTotal * Math.pow(1 + annualCdi, elapsedDays / 365);
          if (entry.type === 'compra') {
            btcBalance += entry.btcQty;
            invested += entry.brlTotal;
            cdiBalance += cdiValue;
          } else {
            const sold = Math.min(btcBalance, entry.btcQty);
            const averageCost = btcBalance > 0 ? invested / btcBalance : 0;
            btcBalance = Math.max(0, btcBalance - entry.btcQty);
            invested = Math.max(0, invested - sold * averageCost);
            cdiBalance = Math.max(0, cdiBalance - cdiValue);
          }
        }

        const date = new Date(point.date);
        return {
          date: point.date,
          label:
            range === '1D'
              ? date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
              : date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
          btcValueBrl: Number((btcBalance * point.btcBrl).toFixed(2)),
          investedBrl: Number(invested.toFixed(2)),
          cdiBrl: Number(cdiBalance.toFixed(2)),
        };
      });
    }

    const series = engine.evolutionSeries;
    if (series.length === 0) return [];
    const monthsLimit =
      range === '1A' ? 12 : range === '2A' ? 24 : range === '4A' ? 48 : series.length;
    return series.slice(-monthsLimit);
  }, [
    engine.evolutionSeries,
    range,
    intradayHistory,
    history,
    entries,
    settings?.annualCdiPercent,
    quote.cdiAnnualPercent,
    chartReferenceTime,
  ]);

  const evolutionYDomain = useMemo<[number, number]>(() => {
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;

    for (const point of chartData) {
      for (const value of [point.btcValueBrl, point.investedBrl, point.cdiBrl]) {
        if (!Number.isFinite(value)) continue;
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }

    if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];

    const spread = max - min;
    const padding = spread > 0 ? spread * 0.2 : Math.max(Math.abs(max) * 0.2, 1);
    return [min - padding, max + padding];
  }, [chartData]);
  const [yMin, yMax] = evolutionYDomain;

  const quoteChartData = useMemo(() => {
    if (quoteRange === '1D') return intradayHistory;
    if (chartReferenceTime === null) return [];
    const cutoff = chartReferenceTime - 7 * 24 * 60 * 60 * 1000;
    return history.filter((point) => Date.parse(`${point.date}T23:59:59`) >= cutoff);
  }, [history, intradayHistory, quoteRange, chartReferenceTime]);

  const quoteValueKey = chartCurrency === 'USD' ? 'btcUsd' : 'btcBrl';
  const quoteYDomain = useMemo<[number, number]>(() => {
    const values = quoteChartData
      .map((point) => point[quoteValueKey])
      .filter((value) => Number.isFinite(value));
    if (values.length === 0) return [0, 1];

    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min;
    const padding = spread > 0 ? spread * 0.2 : Math.max(Math.abs(max) * 0.2, 1);
    return [min - padding, max + padding];
  }, [quoteChartData, quoteValueKey]);
  const [quoteYMin, quoteYMax] = quoteYDomain;

  const formatEvolutionDate = (value: string) => {
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const date = new Date(dateOnly ? `${value}T12:00:00` : value);
    return range === '1D'
      ? date.toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  const firstChartPoint = chartData[0];
  const latestChartPoint = chartData[chartData.length - 1];
  const currentCost = latestChartPoint?.investedBrl ?? 0;
  const costOffset =
    yMax > yMin ? Math.min(100, Math.max(0, ((yMax - currentCost) / (yMax - yMin)) * 100)) : 50;
  const evolutionChartSummary =
    firstChartPoint && latestChartPoint
      ? `Gráfico de evolução para ${RANGE_LABELS[range]} em ${chartCurrency}. Entre ${formatEvolutionDate(firstChartPoint.date)} e ${formatEvolutionDate(latestChartPoint.date)}, o valor estimado da carteira passou de ${formatBrlAsChartAmountCompact(firstChartPoint.btcValueBrl, chartCurrency, usdBrlForChart, hideValues)} para ${formatBrlAsChartAmountCompact(latestChartPoint.btcValueBrl, chartCurrency, usdBrlForChart, hideValues)}; o custo de aquisição do saldo atual é ${formatBrlAsChartAmountCompact(latestChartPoint.investedBrl, chartCurrency, usdBrlForChart, hideValues)} e o cenário equivalente no CDI é ${formatBrlAsChartAmountCompact(latestChartPoint.cdiBrl, chartCurrency, usdBrlForChart, hideValues)}.`
      : 'Gráfico de evolução do valor estimado da carteira em Bitcoin, do custo de aquisição do saldo atual e de um cenário equivalente no CDI.';
  const firstQuotePoint = quoteChartData[0];
  const latestQuotePoint = quoteChartData[quoteChartData.length - 1];
  const quoteChartSummary =
    firstQuotePoint && latestQuotePoint
      ? `Gráfico da cotação do Bitcoin em ${chartCurrency} para ${QUOTE_RANGE_LABELS[quoteRange]}, de ${formatChartAmountCompact(chartCurrency === 'USD' ? firstQuotePoint.btcUsd : firstQuotePoint.btcBrl, chartCurrency, hideValues)} a ${formatChartAmountCompact(chartCurrency === 'USD' ? latestQuotePoint.btcUsd : latestQuotePoint.btcBrl, chartCurrency, hideValues)}.`
      : `Gráfico do histórico da cotação do Bitcoin em ${chartCurrency}.`;

  const goalTargetBtc = primaryGoal?.targetBtc || 0.1;
  const goalPct =
    goalTargetBtc > 0 ? Math.min(100, Math.round((engine.currentBtc / goalTargetBtc) * 100)) : 0;

  const updatedTimeStr = useMemo(() => {
    try {
      const d = new Date(quote.updatedAt);
      return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '--:--';
    }
  }, [quote.updatedAt]);

  const isPositiveAppreciation = engine.appreciationBrl >= 0;
  const isAheadOfCdi = engine.vsCdiDiffBrl >= 0;

  return (
    <div className="space-y-5">
      {/* Hero Card */}
      <div
        data-tour="painel-hero"
        className="scroll-mt-20 relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#101726] p-6 sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden dark:block"
          style={{
            background:
              'radial-gradient(60% 105% at 15% 12%, rgba(16, 185, 129, 0.12), transparent 60%), radial-gradient(50% 95% at 90% 85%, rgba(245, 158, 11, 0.14), transparent 70%)',
          }}
        />

        <div className="relative flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          {/* Left: Balance */}
          <div className="space-y-4">
            <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-slate-500 dark:text-slate-400">
              Seu patrimônio em Bitcoin
            </p>

            <div>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="font-display font-bold text-3xl sm:text-[42px] leading-none tracking-tight text-slate-900 dark:text-white font-mono-tabular">
                  {formatBtc(engine.currentBtc, hideValues)}
                </span>
                <span className="font-display font-bold text-xl sm:text-2xl text-[#f7931a]">
                  BTC
                </span>
              </div>
              <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-600 dark:text-slate-300 font-mono-tabular">
                {formatBrl(engine.currentValueBrl, 2, hideValues)} ·{' '}
                {formatUsd(engine.currentValueUsd, 0, hideValues)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold font-mono-tabular ${
                  isPositiveAppreciation
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                    : 'bg-rose-500/12 text-rose-700 dark:text-rose-400'
                }`}
              >
                {isPositiveAppreciation ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                {formatPercentSigned(engine.appreciationPct)} ·{' '}
                {formatBrlCompact(engine.appreciationBrl, hideValues)}
              </span>

              <span className="inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 font-mono-tabular">
                {formatSats(engine.currentSats, hideValues)}
              </span>
            </div>

            {/* Primary goal progress strip */}
            {primaryGoal && (
              <button
                type="button"
                onClick={() => onNavigateTab('goals')}
                className="inline-flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.07] transition-colors cursor-pointer"
              >
                <Target className="w-4 h-4 text-[#f7931a] shrink-0" />
                <span className="text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Meta:{' '}
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {primaryGoal.title}
                  </strong>
                </span>
                <div className="w-24 sm:w-28 h-1.5 rounded-full bg-slate-200 dark:bg-white/[0.1] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${goalPct}%`,
                      background: 'linear-gradient(90deg, #10b981 0%, #f59e0b 100%)',
                    }}
                  />
                </div>
                <span className="text-xs font-semibold text-slate-900 dark:text-white font-mono-tabular">
                  {goalPct}%
                </span>
              </button>
            )}
          </div>

          {/* Right: Live Quote */}
          <div className="lg:text-right flex flex-col lg:items-end justify-between gap-2 pt-1 border-t lg:border-t-0 border-slate-200 dark:border-white/[0.06]">
            <div className="flex items-center gap-2 lg:justify-end pt-3 lg:pt-0">
              <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-slate-500 dark:text-slate-400">
                Bitcoin agora
              </p>
              <button
                type="button"
                onClick={onRefreshQuote}
                disabled={isRefreshingQuote}
                title="Atualizar cotação"
                aria-label="Atualizar cotação do Bitcoin"
                className="inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingQuote ? 'animate-spin text-[#f7931a]' : ''}`}
                />
              </button>
            </div>
            <p className="font-display font-bold text-2xl sm:text-[28px] text-slate-900 dark:text-white font-mono-tabular">
              {formatBrlCompact(quote.btcBrl)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
              {formatUsd(quote.btcUsd, 0)} × dólar {quote.usdBrl.toFixed(4).replace('.', ',')}
              {quote.usdBrlSource ? ` (${quote.usdBrlSource})` : ''}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-500 font-mono-tabular">
              {quote.source} · atualizado às {updatedTimeStr}
            </p>
          </div>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div data-tour="painel-kpis" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Preço médio
          </p>
          <p className="mt-2 font-display font-bold text-2xl text-slate-900 dark:text-white font-mono-tabular">
            {formatBrlCompact(engine.avgPriceBrl, hideValues)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {engine.avgPriceBrl > 0
              ? `${formatPercentSigned(engine.avgPriceVsTodayPct)} vs. hoje`
              : 'Sem compras registradas'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Total aportado
          </p>
          <p className="mt-2 font-display font-bold text-2xl text-slate-900 dark:text-white font-mono-tabular">
            {formatBrlCompact(engine.grossInvestedBrl, hideValues)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {engine.buysCount > 0
              ? `${engine.buysCount} ${engine.buysCount === 1 ? 'aporte' : 'aportes'}${
                  engine.firstEntryYear ? ` desde ${engine.firstEntryYear}` : ''
                }`
              : 'Nenhum aporte lançado'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Valorização
          </p>
          <p
            className={`mt-2 font-display font-bold text-2xl font-mono-tabular ${
              engine.buysCount === 0
                ? 'text-slate-900 dark:text-white'
                : isPositiveAppreciation
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatBrlCompact(engine.appreciationBrl, hideValues)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {engine.buysCount > 0
              ? formatPercentSigned(engine.appreciationPct)
              : 'Aguardando primeiro aporte'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Vs. CDI (
            {formatPercent(settings?.annualCdiPercent ?? quote.cdiAnnualPercent ?? 13.65, 2)})
          </p>
          <p
            className={`mt-2 font-display font-bold text-2xl font-mono-tabular ${
              engine.buysCount === 0
                ? 'text-slate-900 dark:text-white'
                : isAheadOfCdi
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {engine.buysCount > 0 && isAheadOfCdi ? '+' : ''}
            {formatBrlCompact(engine.vsCdiDiffBrl, hideValues)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            no CDI ({settings?.cdiSourceLabel || quote.cdiSource || 'BCB'}):{' '}
            {formatBrlCompact(engine.cdiEquivalentBrl, hideValues)}
          </p>
        </Card>
      </div>

      {/* Evolution Chart */}
      <Card data-tour="painel-evolution" className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Evolução
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compare o valor estimado da carteira com o custo da posição atual e o cenário
              equivalente no CDI em {chartCurrency}.
            </p>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-2 self-start">
            <div
              role="group"
              aria-label="Período do gráfico de evolução"
              className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/[0.06] dark:bg-[#0d0f17]"
            >
              {RANGE_FILTERS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRange(item)}
                  aria-label={RANGE_LABELS[item]}
                  aria-pressed={range === item}
                  title={RANGE_LABELS[item]}
                  className={`shrink-0 rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                    range === item
                      ? 'bg-white dark:bg-[#1d2233] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
            <CurrencyToggle
              currency={chartCurrency}
              onChange={setChartCurrency}
              label="Moeda dos gráficos do Painel"
            />
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="py-12 px-4 rounded-xl border border-dashed border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#0d0f17]/70 text-center">
            <p className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Seu painel começa limpo e privado no seu computador
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-lg mx-auto">
              Lance seu primeiro aporte manual, importe seu histórico em CSV ou conecte sua carteira
              Bitcoin (endereço ou xpub) para conferir o saldo direto na blockchain.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Button size="sm" onClick={onOpenNewEntry}>
                <Plus className="w-4 h-4" />
                Lançar primeiro aporte
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onNavigateTab('wallets')}>
                <Wallet className="w-4 h-4" />
                Conectar carteira Bitcoin
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p id="evolution-chart-summary" className="sr-only">
              {evolutionChartSummary}
            </p>
            <div
              className="h-[260px] sm:h-[310px] w-full"
              role="group"
              aria-describedby="evolution-chart-summary"
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  accessibilityLayer
                  data={chartData}
                  margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="stackrBtcArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity={0.18} />
                      <stop offset={`${costOffset}%`} stopColor="#10B981" stopOpacity={0.03} />
                      <stop offset={`${costOffset}%`} stopColor="#EF4444" stopOpacity={0.04} />
                      <stop offset="100%" stopColor="#EF4444" stopOpacity={0.16} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="#94A3B8"
                    strokeDasharray="3 3"
                    strokeOpacity={0.18}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    stroke={isDark ? '#64748b' : '#64748b'}
                    tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    domain={[yMin, yMax]}
                    tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                    width={78}
                    tickFormatter={(value: number) =>
                      formatBrlAsChartAmountCompact(
                        value,
                        chartCurrency,
                        usdBrlForChart,
                        hideValues
                      )
                    }
                  />
                  <Tooltip
                    cursor={{ stroke: '#94A3B8', strokeDasharray: '4 4' }}
                    content={(props) => (
                      <EvolutionChartTooltip
                        {...props}
                        hideValues={hideValues}
                        currency={chartCurrency}
                        usdBrl={usdBrlForChart}
                      />
                    )}
                  />
                  <Area
                    type="monotone"
                    dataKey="btcValueBrl"
                    name="Carteira em Bitcoin"
                    baseValue={currentCost}
                    stroke="#F7931A"
                    strokeWidth={2.5}
                    fill="url(#stackrBtcArea)"
                    dot={(props) => {
                      if (
                        props.index !== chartData.length - 1 ||
                        typeof props.cx !== 'number' ||
                        typeof props.cy !== 'number'
                      ) {
                        return null;
                      }

                      return (
                        <g>
                          <circle
                            cx={props.cx}
                            cy={props.cy}
                            r={8}
                            fill="#F7931A"
                            fillOpacity={0.2}
                          />
                          <circle cx={props.cx} cy={props.cy} r={4} fill="#F7931A" />
                        </g>
                      );
                    }}
                    activeDot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="cdiBrl"
                    name="Cenário equivalente no CDI"
                    stroke="#0EA5E9"
                    strokeWidth={1.75}
                    strokeDasharray="3 3"
                    dot={false}
                    activeDot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="investedBrl"
                    name="Custo de aquisição do saldo"
                    stroke="#64748B"
                    strokeWidth={1.5}
                    strokeDasharray="5 5"
                    dot={false}
                    activeDot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div
              role="group"
              aria-label="Legenda do gráfico de evolução"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300"
            >
              <span className="inline-flex items-center gap-2">
                <span
                  className="inline-block w-4 border-t-2 border-solid border-[#F7931A]"
                  aria-hidden="true"
                />
                Carteira em Bitcoin
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  className="inline-block w-4 border-t-2 border-dashed border-[#64748B]"
                  aria-hidden="true"
                />
                Custo de aquisição do saldo
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  className="inline-block w-4 border-t-2 border-dotted border-[#0EA5E9]"
                  aria-hidden="true"
                />
                Cenário equivalente no CDI
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              O custo de aquisição reflete o saldo após compras e vendas; não corresponde à soma
              bruta dos aportes. A comparação histórica é estimada conforme as cotações disponíveis.
              {chartCurrency === 'USD' &&
                ` Os valores em dólar usam a taxa USD/BRL atual (${usdBrlForChart.toFixed(4).replace('.', ',')}).`}
            </p>
            <details className="group rounded-lg border border-slate-200 dark:border-white/[0.08]">
              <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 focus-visible:outline-2 focus-visible:outline-amber-500">
                Consultar os valores do gráfico em tabela
              </summary>
              <div className="max-h-64 overflow-auto border-t border-slate-200 dark:border-white/[0.08]">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <caption className="sr-only">
                    Valores por data do gráfico de evolução do patrimônio em {chartCurrency}
                  </caption>
                  <thead className="sticky top-0 bg-slate-50 dark:bg-[#101726] text-slate-600 dark:text-slate-300">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        Data
                      </th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        Carteira em Bitcoin ({chartCurrency})
                      </th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        Custo de aquisição do saldo ({chartCurrency})
                      </th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        Cenário equivalente no CDI ({chartCurrency})
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.map((point) => (
                      <tr
                        key={point.date}
                        className="border-t border-slate-100 dark:border-white/[0.05] text-slate-700 dark:text-slate-300"
                      >
                        <th scope="row" className="px-3 py-2 font-medium">
                          {formatEvolutionDate(point.date)}
                        </th>
                        <td className="px-3 py-2 font-mono-tabular">
                          {formatBrlAsChartAmountCompact(
                            point.btcValueBrl,
                            chartCurrency,
                            usdBrlForChart,
                            hideValues
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular">
                          {formatBrlAsChartAmountCompact(
                            point.investedBrl,
                            chartCurrency,
                            usdBrlForChart,
                            hideValues
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular">
                          {formatBrlAsChartAmountCompact(
                            point.cdiBrl,
                            chartCurrency,
                            usdBrlForChart,
                            hideValues
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        )}
      </Card>
      {/* Bitcoin Price Chart */}
      <Card data-tour="painel-bitcoin-price" className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Cotação do Bitcoin
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Histórico de preço em {chartCurrency === 'BRL' ? 'reais' : 'dólares americanos'},
              independente da evolução da sua carteira
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start">
            <div
              role="group"
              aria-label="Período do gráfico de cotação"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/[0.06] dark:bg-[#0d0f17]"
            >
              {(['1D', '1S'] as QuoteRangeFilter[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setQuoteRange(item)}
                  aria-pressed={quoteRange === item}
                  aria-label={QUOTE_RANGE_LABELS[item]}
                  title={QUOTE_RANGE_LABELS[item]}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                    quoteRange === item
                      ? 'bg-white dark:bg-[#1d2233] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
            <CurrencyToggle
              currency={chartCurrency}
              onChange={setChartCurrency}
              label="Moeda dos gráficos do Painel"
            />
          </div>
        </div>
        {quoteChartData.length === 0 ? (
          <div className="h-[280px] flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#0d0f17]/70 px-4">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Histórico de cotação indisponível
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Não foi possível carregar os dados deste período. Tente novamente mais tarde.
            </p>
          </div>
        ) : (
          <>
            <p id="quote-chart-summary" className="sr-only">
              {quoteChartSummary}
            </p>
            <div
              className="h-[240px] sm:h-[280px] w-full"
              role="group"
              aria-describedby="quote-chart-summary"
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  accessibilityLayer
                  data={quoteChartData}
                  margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="stackrQuoteArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={BTC_CHART_COLOR} stopOpacity={0.24} />
                      <stop offset="100%" stopColor={BTC_CHART_COLOR} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="#94A3B8"
                    strokeDasharray="3 3"
                    strokeOpacity={0.18}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value: string) => {
                      const date = new Date(value);
                      return quoteRange === '1D'
                        ? date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                        : date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                    }}
                    stroke="#64748b"
                    tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    domain={[quoteYMin, quoteYMax]}
                    stroke="#64748B"
                    tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                    width={84}
                    tickFormatter={(value: number) =>
                      formatChartAmountCompact(value, chartCurrency, hideValues)
                    }
                  />
                  <Tooltip
                    cursor={{ stroke: '#94A3B8', strokeDasharray: '4 4' }}
                    content={(props) => (
                      <QuoteChartTooltip
                        {...props}
                        hideValues={hideValues}
                        currency={chartCurrency}
                        range={quoteRange}
                      />
                    )}
                  />
                  <Area
                    type="monotone"
                    dataKey={quoteValueKey}
                    name="Bitcoin (BTC)"
                    baseValue={quoteYMin}
                    stroke={BTC_CHART_COLOR}
                    strokeWidth={2.5}
                    fill="url(#stackrQuoteArea)"
                    dot={(props) => {
                      if (
                        props.index !== quoteChartData.length - 1 ||
                        typeof props.cx !== 'number' ||
                        typeof props.cy !== 'number'
                      ) {
                        return null;
                      }

                      return (
                        <g>
                          <circle
                            cx={props.cx}
                            cy={props.cy}
                            r={8}
                            fill={BTC_CHART_COLOR}
                            fillOpacity={0.2}
                          />
                          <circle cx={props.cx} cy={props.cy} r={4} fill={BTC_CHART_COLOR} />
                        </g>
                      );
                    }}
                    activeDot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3">
              {quoteRange === '1D'
                ? 'Variação intradiária com dados históricos de mercado.'
                : 'Cotação diária dos últimos sete dias disponíveis.'}{' '}
              A série {chartCurrency} usa preços nativos BTC/{chartCurrency}. Fonte: CoinGecko.
            </p>
            <div
              role="group"
              aria-label="Legenda do gráfico de cotação"
              className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-700 dark:text-slate-300"
            >
              <span className="inline-flex items-center gap-2">
                <span
                  className="inline-block w-4 border-t-2 border-solid border-[#F7931A]"
                  aria-hidden="true"
                />
                Bitcoin (BTC) · {chartCurrency}
              </span>
            </div>
          </>
        )}
      </Card>

      {/* Gráficos complementares: cada um responde a uma pergunta distinta */}
      <PainelChartsExtra
        entries={entries}
        history={history}
        quote={quote}
        primaryGoal={primaryGoal}
        hideValues={hideValues}
      />
    </div>
  );
}
