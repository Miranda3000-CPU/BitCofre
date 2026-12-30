import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator, Loader2, RefreshCw } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HistoricalCdiPoint, HistoricalPricePoint, MarketQuote } from '../types/bitcoin';
import {
  formatBrl,
  formatBrlCompact,
  formatBtc,
  formatDateBr,
  formatPercentSigned,
  formatSats,
} from '../utils/bitcoinFormatters';
import { fetchHistoricalCdiSeries } from '../utils/bitcoinPriceService';
import { fetchDcaPriceHistory } from '../utils/dcaPriceHistory';
import { DcaFrequency, simulateDca } from '../utils/dcaSimulator';
import { Card } from './ui/Card';

interface SimuladorDcaViewProps {
  quote: MarketQuote;
  hideValues: boolean;
}

const FREQUENCIES: Array<{ id: DcaFrequency; label: string }> = [
  { id: 'daily', label: 'Diário' },
  { id: 'weekly', label: 'Semanal' },
  { id: 'biweekly', label: 'Quinzenal' },
  { id: 'monthly', label: 'Mensal' },
];

const PRESETS: Array<{ label: string; months: number }> = [
  { label: '6 meses', months: 6 },
  { label: '1 ano', months: 12 },
  { label: '2 anos', months: 24 },
  { label: '4 anos', months: 48 },
];

const OTHER_AMOUNTS = [50, 100, 250, 500, 1000];

function isoMonthsAgo(months: number): string {
  const now = new Date();
  const date = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, now.getUTCDate())
  );
  return date.toISOString().slice(0, 10);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function SimuladorDcaView({ quote, hideValues }: SimuladorDcaViewProps) {
  const [amountInput, setAmountInput] = useState('100');
  const [frequency, setFrequency] = useState<DcaFrequency>('monthly');
  const [startDate, setStartDate] = useState(() => isoMonthsAgo(48));
  const [prices, setPrices] = useState<HistoricalPricePoint[]>([]);
  const [priceSource, setPriceSource] = useState('');
  const [cdiSeries, setCdiSeries] = useState<HistoricalCdiPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCdi, setShowCdi] = useState(true);
  const [showCash, setShowCash] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const amount = useMemo(() => {
    const parsed = Number(amountInput.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [amountInput]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      Promise.allSettled([fetchDcaPriceHistory(startDate), fetchHistoricalCdiSeries(startDate)])
        .then(([priceResult, cdiResult]) => {
          if (!active) return;
          if (priceResult.status === 'fulfilled') {
            setPrices(priceResult.value.prices);
            setPriceSource(priceResult.value.source);
          } else {
            setPrices([]);
            setError(
              priceResult.reason instanceof Error
                ? priceResult.reason.message
                : 'Não foi possível carregar o histórico de preços.'
            );
          }
          setCdiSeries(cdiResult.status === 'fulfilled' ? cdiResult.value : []);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [startDate, reloadKey]);

  const result = useMemo(
    () =>
      simulateDca({
        amountBrl: amount,
        frequency,
        startIsoDate: startDate,
        endIsoDate: todayIso(),
        prices,
        currentPriceBrl: quote.btcBrl,
        cdiSeries,
      }),
    [amount, frequency, startDate, prices, quote.btcBrl, cdiSeries]
  );

  const otherAmounts = useMemo(
    () =>
      OTHER_AMOUNTS.map((value) => ({
        amount: value,
        result: simulateDca({
          amountBrl: value,
          frequency,
          startIsoDate: startDate,
          endIsoDate: todayIso(),
          prices,
          currentPriceBrl: quote.btcBrl,
          cdiSeries,
        }),
      })),
    [frequency, startDate, prices, quote.btcBrl, cdiSeries]
  );

  const chartData = useMemo(
    () =>
      result.evolution.map((point) => ({
        date: formatDateBr(point.date),
        btc: Math.round(point.btcValueBrl),
        aportado: Math.round(point.investedBrl),
        cdi: point.cdiValueBrl !== null ? Math.round(point.cdiValueBrl) : null,
        guardado: Math.round(point.cashBrl),
      })),
    [result.evolution]
  );

  const hasResult = result.contributionCount > 0;
  const profitPositive = result.profitBrl >= 0;

  const metricCard = (label: string, value: string, detail?: string, tone?: string) => (
    <Card className="p-5">
      <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p
        className={`mt-2 font-display font-bold text-2xl font-mono-tabular ${tone ?? 'text-slate-900 dark:text-white'}`}
      >
        {value}
      </p>
      {detail && (
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
          {detail}
        </p>
      )}
    </Card>
  );

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[#f59e0b]" />
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Simulador DCA histórico
          </p>
        </div>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          E se você tivesse aportado um valor fixo em Bitcoin, na mesma frequência, desde uma data
          passada? A simulação usa o preço histórico real de cada aporte.
        </p>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Valor de cada aporte (R$)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white dark:bg-[#111928] border border-slate-200 dark:border-white/[0.08] text-sm font-mono-tabular text-slate-900 dark:text-white"
            />
          </label>

          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Frequência
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {FREQUENCIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFrequency(item.id)}
                  className={`h-10 px-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    frequency === item.id
                      ? 'bg-[#f59e0b] text-slate-950'
                      : 'bg-white dark:bg-[#111928] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:border-[#f59e0b]/50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Data inicial
            </span>
            <input
              type="date"
              value={startDate}
              max={todayIso()}
              onChange={(e) => e.target.value && setStartDate(e.target.value)}
              className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white dark:bg-[#111928] border border-slate-200 dark:border-white/[0.08] text-sm font-mono-tabular text-slate-900 dark:text-white"
            />
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.months}
                  type="button"
                  onClick={() => setStartDate(isoMonthsAgo(preset.months))}
                  className="px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Há {preset.label}
                </button>
              ))}
            </span>
          </label>
        </div>

        {loading && (
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" /> Carregando histórico de preços…
          </p>
        )}
        {error && !loading && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <p className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white dark:bg-[#111928] border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Tentar de novo
            </button>
          </div>
        )}
        {!loading && !error && amount <= 0 && (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            Informe um valor de aporte maior que zero para simular.
          </p>
        )}
        {!loading && !error && amount > 0 && !hasResult && prices.length > 0 && (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            Nenhum aporte caiu dentro do histórico disponível a partir de {formatDateBr(startDate)}.
            Tente uma data inicial mais recente.
          </p>
        )}
      </Card>

      {hasResult && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {metricCard(
              'Valor hoje',
              formatBrl(result.currentValueBrl, 2, hideValues),
              `${formatBtc(result.totalBtc, hideValues)} BTC · ${formatSats(result.totalSats, hideValues)}`
            )}
            {metricCard(
              'Total aportado',
              formatBrl(result.totalInvestedBrl, 2, hideValues),
              `${result.contributionCount} aportes desde ${formatDateBr(startDate)}`
            )}
            {metricCard(
              'Lucro / prejuízo',
              `${profitPositive ? '+' : ''}${formatBrl(result.profitBrl, 2, hideValues)}`,
              formatPercentSigned(result.profitPercent),
              profitPositive
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            )}
            {metricCard(
              'Preço médio',
              formatBrlCompact(result.averagePriceBrl, hideValues),
              result.xirrAnnualPercent !== null
                ? `TIR: ${formatPercentSigned(result.xirrAnnualPercent)} a.a.`
                : 'TIR exibida em períodos de 1 ano ou mais'
            )}
          </div>

          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
                Evolução: valor em BTC × total aportado
              </p>
              <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCdi}
                    onChange={(e) => setShowCdi(e.target.checked)}
                    className="accent-[#38bdf8]"
                  />
                  CDI
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCash}
                    onChange={(e) => setShowCash(e.target.checked)}
                    className="accent-slate-400"
                  />
                  Guardado em reais
                </label>
              </div>
            </div>
            <div className="mt-3 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={40} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v: number) => formatBrlCompact(v)}
                    width={92}
                  />
                  <Tooltip
                    formatter={(value, name) => [
                      formatBrlCompact(Number(value ?? 0)),
                      String(name),
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="btc"
                    name="Valor em BTC"
                    stroke="#F7931A"
                    fill="#F7931A"
                    fillOpacity={0.15}
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="aportado"
                    name="Total aportado"
                    stroke="#f59e0b"
                    strokeDasharray="6 4"
                    strokeWidth={2}
                    dot={false}
                  />
                  {showCdi && (
                    <Line
                      type="monotone"
                      dataKey="cdi"
                      name="Mesmos aportes no CDI"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      dot={false}
                      connectNulls
                    />
                  )}
                  {showCash && (
                    <Line
                      type="monotone"
                      dataKey="guardado"
                      name="Guardado em reais"
                      stroke="#94a3b8"
                      strokeDasharray="2 4"
                      strokeWidth={2}
                      dot={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <p className="text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-[#F7931A]">Bitcoin:</span>{' '}
                <span className="font-mono-tabular">
                  {formatBrl(result.currentValueBrl, 2, hideValues)}
                </span>
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-[#38bdf8]">CDI:</span>{' '}
                <span className="font-mono-tabular">
                  {result.cdiValueBrl !== null
                    ? formatBrl(result.cdiValueBrl, 2, hideValues)
                    : 'indisponível agora'}
                </span>
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-400">Guardado:</span>{' '}
                <span className="font-mono-tabular">
                  {formatBrl(result.cashValueBrl, 2, hideValues)}
                </span>
              </p>
            </div>
          </Card>

          <Card className="p-5">
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
              Mesma frequência e prazo, outros valores
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.08]">
                    <th className="py-2 pr-3 font-semibold">Aporte</th>
                    <th className="py-2 pr-3 font-semibold">Total aportado</th>
                    <th className="py-2 pr-3 font-semibold">Acumulado</th>
                    <th className="py-2 pr-3 font-semibold">Valor hoje</th>
                    <th className="py-2 font-semibold">Retorno</th>
                  </tr>
                </thead>
                <tbody>
                  {otherAmounts.map(({ amount: value, result: r }) => (
                    <tr
                      key={value}
                      className={`border-b border-slate-100 dark:border-white/[0.04] font-mono-tabular ${
                        value === amount
                          ? 'font-semibold text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <td className="py-2 pr-3">{formatBrlCompact(value, hideValues)}</td>
                      <td className="py-2 pr-3">
                        {formatBrlCompact(r.totalInvestedBrl, hideValues)}
                      </td>
                      <td className="py-2 pr-3">{formatSats(r.totalSats, hideValues)}</td>
                      <td className="py-2 pr-3">
                        {formatBrlCompact(r.currentValueBrl, hideValues)}
                      </td>
                      <td
                        className={`py-2 ${r.profitBrl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
                      >
                        {formatPercentSigned(r.profitPercent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Simulação histórica, não recomendação de investimento. Rentabilidade passada não garante
        resultado futuro. Preços BTC/BRL: {priceSource || 'fonte pública sem chave'} (fechamento
        diário; aporte em dia sem cotação usa o último preço conhecido). CDI: série diária oficial
        do BCB (SGS 12), bruto, sem desconto de IR. Não inclui taxas de corretora, spread, saque ou
        impostos sobre o BTC. Comparação limitada a CDI e reais guardados — Ibovespa, IPCA e dólar
        não são exibidos por não haver fonte pública simples e confiável sem chave nesta versão.
        {result.skippedDates.length > 0 &&
          ` ${result.skippedDates.length} aporte(s) anterior(es) ao início do histórico foram ignorados.`}
      </p>
    </div>
  );
}
