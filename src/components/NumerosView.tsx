import React from 'react';
import { Flame } from 'lucide-react';
import { BitcoinEngineResult, StackrSettings } from '../types/bitcoin';
import {
  MONTH_NAMES_PT,
  formatBrlCompact,
  formatBtc,
  formatPercent,
  formatPercentSigned,
  formatUsd,
} from '../utils/bitcoinFormatters';
import { Card } from './ui/Card';

interface NumerosViewProps {
  engine: BitcoinEngineResult;
  settings: StackrSettings;
  hideValues: boolean;
}

export function NumerosView({ engine, settings, hideValues }: NumerosViewProps) {
  const shortMonths = MONTH_NAMES_PT.map((m) => m.slice(0, 3));

  return (
    <div className="space-y-5">
      {/* Top 4 Metrics */}
      <div
        data-tour="numbers-summary"
        className="scroll-mt-20 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 rounded-2xl"
      >
        <Card className="p-5">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Retorno anualizado
          </p>
          <p
            className={`mt-2 font-display font-bold text-2xl font-mono-tabular ${
              engine.buysCount === 0
                ? 'text-slate-900 dark:text-white'
                : engine.annualizedReturnPct >= settings.annualCdiPercent
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-white'
            }`}
          >
            {engine.buysCount > 0 ? `${formatPercentSigned(engine.annualizedReturnPct)} a.a.` : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            CDI ({settings.cdiSourceLabel || 'BCB'}): {formatPercent(settings.annualCdiPercent, 2)}{' '}
            a.a.
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Preço médio em dólar
          </p>
          <p className="mt-2 font-display font-bold text-2xl text-slate-900 dark:text-white font-mono-tabular">
            {formatUsd(engine.avgPriceUsd, 0, hideValues)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            Em reais: {formatBrlCompact(engine.avgPriceBrl, hideValues)}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Diferença vs. CDI
          </p>
          <p
            className={`mt-2 font-display font-bold text-2xl font-mono-tabular ${
              engine.buysCount === 0
                ? 'text-slate-900 dark:text-white'
                : engine.vsCdiDiffBrl >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {engine.buysCount > 0 && engine.vsCdiDiffBrl >= 0 ? '+' : ''}
            {formatBrlCompact(engine.vsCdiDiffBrl, hideValues)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            Acumulado no CDI ({settings.cdiSourceLabel || 'BCB'}):{' '}
            {formatBrlCompact(engine.cdiEquivalentBrl, hideValues)}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
              Constância no DCA
            </p>
            <Flame className="w-4 h-4 text-[#f7931a]" />
          </div>
          <p className="mt-2 font-display font-bold text-2xl text-slate-900 dark:text-white font-mono-tabular">
            {engine.dcaStreakMonths}{' '}
            {engine.dcaStreakMonths === 1 ? 'mês seguido' : 'meses seguidos'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Sequência mensal de compras
          </p>
        </Card>
      </div>

      {/* DCA Consistency Grid */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Constância no DCA, mês a mês
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cada quadrado aceso representa pelo menos um aporte registrado no mês.
          </p>
        </div>

        {engine.dcaConsistency.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
            Ainda não há compras registradas para montar o calendário de constância.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[540px] space-y-2.5">
              <div className="grid grid-cols-[64px_repeat(12,minmax(0,1fr))_56px] gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 text-center">
                <span className="text-left">Ano</span>
                {shortMonths.map((m) => (
                  <span key={m}>{m}</span>
                ))}
                <span className="text-right">Meses</span>
              </div>

              {engine.dcaConsistency.map((row) => (
                <div
                  key={row.year}
                  className="grid grid-cols-[64px_repeat(12,minmax(0,1fr))_56px] gap-1.5 items-center"
                >
                  <span className="text-xs font-semibold font-mono-tabular text-slate-900 dark:text-white">
                    {row.year}
                  </span>
                  {row.months.map((active, idx) => (
                    <div
                      key={idx}
                      title={`${MONTH_NAMES_PT[idx]} ${row.year}: ${
                        active ? 'Com aporte' : 'Sem aporte'
                      }`}
                      className={`h-7 rounded-md transition-colors ${
                        active
                          ? 'bg-[#f7931a] shadow-xs'
                          : 'bg-slate-100 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.04]'
                      }`}
                    />
                  ))}
                  <span className="text-right text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                    {row.activeCount}/12
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Yearly Table */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Quanto entrou em cada ano
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Resumo anual de aportes, volume acumulado em BTC e preço médio em reais e dólar.
          </p>
        </div>

        {engine.yearlyMetrics.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
            Nenhum lançamento anual disponível ainda.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 dark:border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Ano</th>
                  <th className="py-2.5 px-3 text-right">Aportes</th>
                  <th className="py-2.5 px-3 text-right">Aportado (R$)</th>
                  <th className="py-2.5 px-3 text-right">BTC comprado</th>
                  <th className="py-2.5 px-3 text-right">Preço médio (R$)</th>
                  <th className="py-2.5 pl-3 text-right">Preço médio (US$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05] font-mono-tabular">
                {engine.yearlyMetrics.map((row) => (
                  <tr key={row.year}>
                    <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                      {row.year}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300">
                      {row.aportesCount}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-900 dark:text-white">
                      {formatBrlCompact(row.aportadoBrl, hideValues)}
                    </td>
                    <td className="py-3 px-3 text-right text-[#f7931a] font-medium">
                      {formatBtc(row.btcComprado, hideValues)}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                      {formatBrlCompact(row.avgPriceBrl, hideValues)}
                    </td>
                    <td className="py-3 pl-3 text-right text-slate-700 dark:text-slate-300">
                      {formatUsd(row.avgPriceUsd, 0, hideValues)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
