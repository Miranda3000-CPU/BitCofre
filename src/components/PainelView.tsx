import React, { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, RefreshCw, Target, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { BitcoinEngineResult, BitcoinEntry, BitcoinGoal, HistoricalPricePoint, MarketQuote, StackrSettings } from '../types/bitcoin';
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
import { Button } from './ui/Button';
import { useAppTheme } from '../hooks/useAppTheme';

type RangeFilter = '1D' | '1S' | '1A' | '2A' | '4A' | 'Tudo';
type QuoteRangeFilter = '1D' | '1S';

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
  const [range, setRange] = useState<RangeFilter>('Tudo');
  const [quoteRange, setQuoteRange] = useState<QuoteRangeFilter>('1D');
  const { isDark } = useAppTheme();

  const chartData = useMemo(() => {
    if (range === '1D' || range === '1S') {
      const cutoff = Date.now() - (range === '1D' ? 24 : 168) * 60 * 60 * 1000;
      const prices = range === '1D' ? intradayHistory : history;
      const points = prices.filter((point) => {
        const timestamp = Date.parse(point.date);
        return Number.isFinite(timestamp) && timestamp >= cutoff;
      });
      const sortedEntries = [...entries].sort((a, b) => a.date.localeCompare(b.date));
      const annualCdi = Math.max(0, settings?.annualCdiPercent ?? quote.cdiAnnualPercent ?? 13.65) / 100;

      return points.map((point) => {
        const pointDate = point.date.slice(0, 10);
        let btcBalance = 0;
        let invested = 0;
        let cdiBalance = 0;

        for (const entry of sortedEntries) {
          if (entry.date.slice(0, 10) > pointDate) break;
          const elapsedDays = Math.max(0, (Date.parse(pointDate + 'T00:00:00Z') - Date.parse(entry.date.slice(0, 10) + 'T00:00:00Z')) / 86400000);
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
          label: range === '1D'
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
  }, [engine.evolutionSeries, range, intradayHistory, history, entries, settings?.annualCdiPercent, quote.cdiAnnualPercent]);

  const quoteChartData = useMemo(() => {
    if (quoteRange === '1D') return intradayHistory;
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return history.filter((point) => Date.parse(`${point.date}T23:59:59`) >= cutoff);
  }, [history, intradayHistory, quoteRange]);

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
              {range === '1D' || range === '1S'
                ? 'Patrimônio estimado pelo saldo de BTC e preço histórico × aportes × CDI'
                : 'Valor da carteira × quanto você investiu × o mesmo dinheiro no CDI'}
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0d0f17] border border-slate-200 dark:border-white/[0.06] self-start">
            {(['1D', '1S', '1A', '2A', '4A', 'Tudo'] as RangeFilter[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setRange(item)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  range === item
                    ? 'bg-white dark:bg-[#1d2233] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item}
              </button>
            ))}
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
            <div className="h-[310px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: 6, bottom: 0 }}>
                  <defs>
                    <linearGradient id="stackrBtcArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f7931a" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#f7931a" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke={isDark ? 'rgba(255,255,255,0.06)' : '#e2e8f0'}
                    strokeDasharray="3 3"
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
                    stroke={isDark ? '#64748b' : '#64748b'}
                    tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                    width={72}
                    tickFormatter={(val: number) => {
                      if (hideValues) return 'R$ •••';
                      if (val === 0) return 'R$ 0';
                      if (val >= 1_000_000) return `R$ ${(val / 1_000_000).toFixed(1)}M`;
                      if (val >= 1000) return `R$ ${Math.round(val / 1000)} mil`;
                      return `R$ ${Math.round(val)}`;
                    }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0d0f17' : '#ffffff',
                      borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: isDark ? '#f8fafc' : '#0f172a',
                    }}
                    formatter={(value, name) => [
                      formatBrlCompact(Number(value ?? 0), hideValues),
                      String(name ?? ''),
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="btcValueBrl"
                    name="Carteira em Bitcoin"
                    stroke="#f7931a"
                    strokeWidth={2.5}
                    fill="url(#stackrBtcArea)"
                    dot={chartData.length <= 24 ? { r: 2.5, fill: '#f7931a' } : false}
                    activeDot={{ r: 5, fill: '#f7931a' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="cdiBrl"
                    name="Mesmo valor no CDI"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="investedBrl"
                    name="Total investido"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-0.5 bg-[#f7931a] inline-block rounded-full" />
                Carteira em Bitcoin
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-0.5 bg-[#8b5cf6] inline-block rounded-full" />
                Total investido
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#38bdf8] inline-block" />
                Mesmo dinheiro no CDI
              </span>
            </div>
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
              Histórico de preço em reais, independente da evolução da sua carteira
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0d0f17] border border-slate-200 dark:border-white/[0.06] self-start">
            {(['1D', '1S'] as QuoteRangeFilter[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setQuoteRange(item)}
                aria-pressed={quoteRange === item}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  quoteRange === item
                    ? 'bg-white dark:bg-[#1d2233] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item}
              </button>
            ))}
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
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={quoteChartData} margin={{ top: 10, right: 12, left: 6, bottom: 0 }}>
                  <defs>
                    <linearGradient id="stackrQuoteArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f7931a" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#f7931a" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke={isDark ? 'rgba(255,255,255,0.06)' : '#e2e8f0'}
                    strokeDasharray="3 3"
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
                    stroke="#64748b"
                    tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                    width={82}
                    tickFormatter={(value: number) => hideValues ? 'R$ •••' : formatBrlCompact(value)}
                  />
                  <Tooltip
                    labelFormatter={(value) => new Date(String(value)).toLocaleString('pt-BR', {
                      day: '2-digit', month: '2-digit',
                      ...(quoteRange === '1D' ? { hour: '2-digit', minute: '2-digit' } : {}),
                    })}
                    contentStyle={{
                      backgroundColor: isDark ? '#0d0f17' : '#ffffff',
                      borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: isDark ? '#f8fafc' : '#0f172a',
                    }}
                    formatter={(value) => [formatBrlCompact(Number(value ?? 0), hideValues), 'Bitcoin (BTC)']}
                  />
                  <Area
                    type="monotone"
                    dataKey="btcBrl"
                    name="Bitcoin (BTC)"
                    stroke="#f7931a"
                    strokeWidth={2.5}
                    fill="url(#stackrQuoteArea)"
                    dot={false}
                    activeDot={{ r: 5, fill: '#f7931a' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3">
              {quoteRange === '1D'
                ? 'Variação intradiária com dados históricos de mercado.'
                : 'Cotação diária dos últimos sete dias disponíveis.'}
              {' '}Fonte: CoinGecko.
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
