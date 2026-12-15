import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Landmark,
  Printer,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { BRAZIL_FISCAL_LIMITS } from '../constants/bitcofreDefaults';
import { BitcoinEngineResult } from '../types/bitcoin';
import {
  formatBrl,
  formatBtc,
  formatDateBr,
  formatMonthGroupHeader,
} from '../utils/bitcoinFormatters';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

interface FiscalBrazilViewProps {
  engine: BitcoinEngineResult;
  hideValues: boolean;
  onOpenNewEntry: () => void;
}

export function FiscalBrazilView({ engine, hideValues, onOpenNewEntry }: FiscalBrazilViewProps) {
  const availableYears = useMemo(
    () => engine.annualIrpfByYear.map((a) => a.year),
    [engine.annualIrpfByYear]
  );
  const [selectedYear, setSelectedYear] = useState<string>(
    availableYears[0] || new Date().getFullYear().toString()
  );
  const [copiedIrText, setCopiedIrText] = useState(false);

  const selectedIr = useMemo(
    () =>
      engine.annualIrpfByYear.find((a) => a.year === selectedYear) || engine.annualIrpfByYear[0],
    [engine.annualIrpfByYear, selectedYear]
  );

  const monthlyForYear = useMemo(
    () => engine.monthlyFiscal.filter((m) => m.year === selectedYear),
    [engine.monthlyFiscal, selectedYear]
  );

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const currentMonthFiscal = useMemo(
    () =>
      engine.monthlyFiscal.find((m) => m.monthKey === currentMonthKey) || {
        monthKey: currentMonthKey,
        year: currentMonthKey.slice(0, 4),
        dueDateIso: '',
        offExchangeVolumeBrl: 0,
        decriptoStatus: 'dispensado' as const,
        brSalesTotalBrl: 0,
        brRealizedProfitBrl: 0,
        brTaxExempt: true,
        darf4600DueBrl: 0,
        foreignSalesTotalBrl: 0,
        foreignRealizedProfitBrl: 0,
        foreignTaxEstimatedBrl: 0,
      },
    [engine.monthlyFiscal, currentMonthKey]
  );

  const handleCopyDiscriminacao = async () => {
    if (!selectedIr) return;
    try {
      await navigator.clipboard.writeText(selectedIr.discriminacaoText);
      setCopiedIrText(true);
      window.setTimeout(() => setCopiedIrText(false), 2200);
    } catch {
      // ignore clipboard restriction
    }
  };

  const decriptoPct = Math.min(
    100,
    Math.round(
      (currentMonthFiscal.offExchangeVolumeBrl /
        BRAZIL_FISCAL_LIMITS.DECRIPTO_2291_AND_CAPITAL_GAIN_EXEMPT_BRL) *
        100
    )
  );
  const brSalesPct = Math.min(
    100,
    Math.round(
      (currentMonthFiscal.brSalesTotalBrl /
        BRAZIL_FISCAL_LIMITS.DECRIPTO_2291_AND_CAPITAL_GAIN_EXEMPT_BRL) *
        100
    )
  );

  return (
    <div className="space-y-5">
      {/* Print-only Header */}
      <div className="print-only mb-4 pb-3 border-b border-slate-300">
        <h1 className="text-xl font-bold font-display">
          BitCofre — Dossiê Fiscal Bitcoin Brasil (IRPF {selectedYear} / DARF 4600 / DeCripto)
        </h1>
        <p className="text-xs text-slate-600 mt-1">
          Gerado em {formatDateBr(new Date().toISOString().slice(0, 10))} · IN RFB 1.888/2019, IN
          RFB 2.291/2025 (DeCripto), Lei 13.259/2016 e Lei 14.754/2023
        </p>
      </div>

      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Apuração automática pelas leis brasileiras: <strong>IRPF Anual</strong> (Grupo 08 ·
            Código 01), <strong>DARF Mensal 4600</strong> e <strong>DeCripto / IN 1.888</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Selecionar ano-calendário"
            className="h-9 px-3 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-white/[0.08] text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                Ano-calendário {yr}
              </option>
            ))}
          </select>

          <Button size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" />
            Gerar PDF Fiscal
          </Button>
        </div>
      </div>

      {/* Monthly Thermometers: Current Month DeCripto + DARF 4600 */}
      <div
        data-tour="fiscal-thermometers"
        className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-2 gap-4 rounded-2xl"
      >
        <Card className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
                DeCripto / IN 1.888 · Mês Atual ({currentMonthKey})
              </p>
              <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white mt-1 font-mono-tabular">
                {formatBrl(currentMonthFiscal.offExchangeVolumeBrl, 2, hideValues)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Movimentações fora de corretora nacional (P2P / Autocustódia / Exterior)
              </p>
            </div>

            {currentMonthFiscal.decriptoStatus === 'obrigatorio_35k' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5" />
                Enviar DeCripto
              </span>
            ) : currentMonthFiscal.decriptoStatus === 'atencao_30k' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5" />
                Acima de R$ 30 mil
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Dispensado
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${decriptoPct}%`,
                  background:
                    currentMonthFiscal.decriptoStatus === 'obrigatorio_35k'
                      ? '#ef4444'
                      : currentMonthFiscal.decriptoStatus === 'atencao_30k'
                        ? '#f59e0b'
                        : '#10b981',
                }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              <span>R$ 0</span>
              <span>Marco IN 1.888: R$ 30 mil · DeCripto: R$ 35 mil</span>
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
                Isenção de Vendas &amp; DARF 4600 · Mês Atual ({currentMonthKey})
              </p>
              <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white mt-1 font-mono-tabular">
                {formatBrl(currentMonthFiscal.brSalesTotalBrl, 2, hideValues)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Total vendido no Brasil no mês (teto de isenção: R$ 35.000,00)
              </p>
            </div>

            {currentMonthFiscal.darf4600DueBrl > 0 ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0 font-mono-tabular">
                DARF: {formatBrl(currentMonthFiscal.darf4600DueBrl, 2, hideValues)}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
                Isento de DARF
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${brSalesPct}%`,
                  background: currentMonthFiscal.brTaxExempt ? '#10b981' : '#ef4444',
                }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              <span>
                Lucro realizado no mês:{' '}
                {formatBrl(currentMonthFiscal.brRealizedProfitBrl, 2, hideValues)}
              </span>
              <span>Limite isenção: R$ 35.000</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Annual IRPF Card */}
      {selectedIr && (
        <Card className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#f59e0b]/12 border border-[#f59e0b]/25 flex items-center justify-center shrink-0">
                <Landmark className="w-5 h-5 text-[#f59e0b]" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  IRPF Anual {selectedIr.year} — Bens e Direitos (Grupo 08 · Código 01)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Declara-se pelo <strong>custo de aquisição</strong> em reais, obrigatório a partir
                  de R$ 5.000,00 em 31/12.
                </p>
              </div>
            </div>

            {selectedIr.mandatoryBensDireitos ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 self-start">
                Declaração obrigatória (&ge; R$ 5 mil)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 self-start">
                Abaixo de R$ 5.000 em 31/12
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.06]">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Situação em 31/12/{selectedIr.prevYear}
              </p>
              <p className="mt-1.5 font-display font-bold text-lg text-slate-900 dark:text-white font-mono-tabular">
                {formatBrl(selectedIr.costStartOfYearBrl, 2, hideValues)}
              </p>
              <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                {formatBtc(selectedIr.btcStartOfYear, hideValues)} BTC
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.06]">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Situação em 31/12/{selectedIr.year}
              </p>
              <p className="mt-1.5 font-display font-bold text-lg text-slate-900 dark:text-white font-mono-tabular">
                {formatBrl(selectedIr.costEndOfYearBrl, 2, hideValues)}
              </p>
              <p className="text-[11px] text-[#f59e0b] font-mono-tabular mt-0.5">
                {formatBtc(selectedIr.btcEndOfYear, hideValues)} BTC
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.06]">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Rendimentos Isentos (Lucro &le; 35k/mês)
              </p>
              <p className="mt-1.5 font-display font-bold text-lg text-emerald-600 dark:text-emerald-400 font-mono-tabular">
                {formatBrl(selectedIr.exemptProfitTotalBrl, 2, hideValues)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Ficha Rendimentos Isentos (Cód. 05)
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.06]">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                DARF 4600 + Exterior (Lei 14.754)
              </p>
              <p className="mt-1.5 font-display font-bold text-lg text-slate-900 dark:text-white font-mono-tabular">
                {formatBrl(
                  selectedIr.darf4600TotalBrl + selectedIr.foreignTaxTotalBrl,
                  2,
                  hideValues
                )}
              </p>
              <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                DARF: {formatBrl(selectedIr.darf4600TotalBrl, 2, hideValues)} · Ext.:{' '}
                {formatBrl(selectedIr.foreignTaxTotalBrl, 2, hideValues)}
              </p>
            </div>
          </div>

          {/* Ready-to-copy Discriminacao */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#f59e0b]" />
                Texto pronto para o campo Discriminação no Programa IRPF
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={handleCopyDiscriminacao}
                className="no-print"
              >
                {copiedIrText ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar texto
                  </>
                )}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 font-mono-tabular">
              {hideValues
                ? '•••••• (desative o modo privacidade para copiar)'
                : selectedIr.discriminacaoText}
            </p>
          </div>
        </Card>
      )}

      {/* Monthly DARF 4600 & DeCripto Ledger Table */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Scale className="w-4 h-4 text-[#f59e0b]" />
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Apuração Mensal — DARF 4600 &amp; DeCripto ({selectedYear})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Prazo de pagamento do DARF 4600 e envio da DeCripto no e-CAC: último dia útil do mês
                subsequente.
              </p>
            </div>
          </div>
        </div>

        {monthlyForYear.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nenhuma movimentação registrada em {selectedYear} para apuração mensal.
            </p>
            <Button size="sm" onClick={onOpenNewEntry} className="no-print">
              Lançar compra ou venda
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 dark:border-white/[0.08] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Mês</th>
                  <th className="py-2.5 px-3 text-right">Fora Exchange BR</th>
                  <th className="py-2.5 px-3">DeCripto</th>
                  <th className="py-2.5 px-3 text-right">Vendas BR</th>
                  <th className="py-2.5 px-3 text-right">Lucro BR</th>
                  <th className="py-2.5 px-3 text-right">DARF 4600</th>
                  <th className="py-2.5 pl-3 text-right">Vencimento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05] font-mono-tabular">
                {monthlyForYear.map((row) => (
                  <tr key={row.monthKey}>
                    <td className="py-3 pr-3 font-sans font-semibold text-slate-900 dark:text-white">
                      {formatMonthGroupHeader(row.monthKey)}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                      {formatBrl(row.offExchangeVolumeBrl, 2, hideValues)}
                    </td>
                    <td className="py-3 px-3 font-sans">
                      {row.decriptoStatus === 'obrigatorio_35k' ? (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                          Obrigatório
                        </span>
                      ) : row.decriptoStatus === 'atencao_30k' ? (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300">
                          Atenção (&gt;30k)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                          Dispensado
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                      {formatBrl(row.brSalesTotalBrl, 2, hideValues)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right ${
                        row.brRealizedProfitBrl > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : row.brRealizedProfitBrl < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {formatBrl(row.brRealizedProfitBrl, 2, hideValues)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">
                      {row.darf4600DueBrl > 0 ? (
                        <span className="text-rose-600 dark:text-rose-400">
                          {formatBrl(row.darf4600DueBrl, 2, hideValues)}
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">Isento</span>
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right text-slate-500 dark:text-slate-400">
                      {row.darf4600DueBrl > 0 || row.decriptoStatus !== 'dispensado'
                        ? formatDateBr(row.dueDateIso)
                        : '—'}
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
