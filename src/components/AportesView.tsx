import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Download,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import { SATS_PER_BTC } from '../constants/bitcofreDefaults';
import { BitcoinEntry, DcaPlan, MarketQuote } from '../types/bitcoin';
import {
  MONTH_NAMES_PT,
  formatBrl,
  formatBrlCompact,
  formatBtc,
  formatDateBr,
  formatDateLongPt,
  formatMonthGroupHeader,
  formatSats,
} from '../utils/bitcoinFormatters';
import { exportAportesCsv } from '../utils/stackrStorage';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

type TypeFilter = 'todos' | 'compra' | 'venda';

interface AportesViewProps {
  entries: BitcoinEntry[];
  dcaPlan: DcaPlan;
  quote: MarketQuote;
  hideValues: boolean;
  onOpenNewEntry: () => void;
  onEditEntry: (entry: BitcoinEntry) => void;
  onDeleteEntry: (id: string) => void;
  onOpenEditPlan: () => void;
  onOpenImportCsv: () => void;
  onExecuteMonthlyPlanNow: () => void;
}

export function AportesView({
  entries,
  dcaPlan,
  hideValues,
  onOpenNewEntry,
  onEditEntry,
  onDeleteEntry,
  onOpenEditPlan,
  onOpenImportCsv,
  onExecuteMonthlyPlanNow,
}: AportesViewProps) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('todos');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const e of entries) {
      years.add(e.date.slice(0, 4));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const filtered = useMemo(() => {
    return [...entries]
      .filter((e) => {
        if (typeFilter !== 'todos' && e.type !== typeFilter) return false;
        if (yearFilter !== 'all' && e.date.slice(0, 4) !== yearFilter) return false;
        if (monthFilter !== 'all' && e.date.slice(5, 7) !== monthFilter) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [entries, typeFilter, yearFilter, monthFilter]);

  const periodStats = useMemo(() => {
    let totalBrl = 0;
    let totalBtc = 0;
    let buys = 0;
    for (const e of filtered) {
      if (e.type === 'compra') {
        totalBrl += e.brlTotal;
        totalBtc += e.btcQty;
        buys++;
      } else {
        totalBrl -= e.brlTotal;
        totalBtc -= e.btcQty;
      }
    }
    const avgBrl = totalBtc > 1e-8 ? totalBrl / totalBtc : 0;
    return {
      count: filtered.length,
      buys,
      totalBrl: Math.max(0, totalBrl),
      totalBtc: Math.max(0, totalBtc),
      avgBrl: Math.max(0, avgBrl),
    };
  }, [filtered]);

  const groupedByMonth = useMemo(() => {
    const groups = new Map<string, BitcoinEntry[]>();
    for (const e of filtered) {
      const key = e.date.slice(0, 7);
      const list = groups.get(key) || [];
      list.push(e);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const btcPlanBrl = (dcaPlan.monthlyBrl * dcaPlan.btcPercent) / 100;
  const cushionPlanBrl = (dcaPlan.monthlyBrl * dcaPlan.cushionPercent) / 100;

  const periodLabel =
    yearFilter === 'all' && monthFilter === 'all'
      ? 'Todo o período'
      : `${monthFilter !== 'all' ? `${MONTH_NAMES_PT[Number(monthFilter) - 1]} ` : ''}${
          yearFilter !== 'all' ? yearFilter : 'Todos os anos'
        }`;

  return (
    <div className="space-y-5">
      {/* Print-only PDF header */}
      <div className="print-only mb-4 pb-3 border-b border-slate-300">
        <h1 className="text-xl font-bold font-display">
          BitCofre — Relatório de Aportes em Bitcoin
        </h1>
        <p className="text-xs text-slate-600 mt-1">
          Período: {periodLabel} · Emitido em {formatDateBr(new Date().toISOString().slice(0, 10))}
        </p>
      </div>

      {/* Monthly DCA Plan Banner */}
      <Card data-tour="entries-plan" className="scroll-mt-20 p-4 sm:px-5 sm:py-4 no-print">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#f7931a]/12 border border-[#f7931a]/25 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5 text-[#f7931a]" />
            </div>
            <div>
              <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white font-mono-tabular">
                Plano: {formatBrl(dcaPlan.monthlyBrl, 2, hideValues)} todo dia {dcaPlan.dayOfMonth}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                {dcaPlan.btcPercent}% bitcoin ({formatBrl(btcPlanBrl, 2, hideValues)}) ·{' '}
                {dcaPlan.cushionPercent}% colchão ({formatBrl(cushionPlanBrl, 2, hideValues)})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={onExecuteMonthlyPlanNow}>
              Registrar mês agora
            </Button>
            <Button size="sm" variant="outline" onClick={onOpenEditPlan}>
              Editar plano
            </Button>
          </div>
        </div>
      </Card>

      {/* Filters & Actions Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#121520] border border-slate-200 dark:border-white/[0.08]">
            {(
              [
                { key: 'todos', label: 'Todos' },
                { key: 'compra', label: 'Compras' },
                { key: 'venda', label: 'Vendas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTypeFilter(tab.key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  typeFilter === tab.key
                    ? 'bg-white dark:bg-[#1e2334] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filtrar por ano"
            className="h-9 px-3 rounded-xl bg-white dark:bg-[#121520] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#f7931a] cursor-pointer"
          >
            <option value="all">Todos os anos</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filtrar por mês"
            className="h-9 px-3 rounded-xl bg-white dark:bg-[#121520] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#f7931a] cursor-pointer"
          >
            <option value="all">Mês</option>
            {MONTH_NAMES_PT.map((name, idx) => {
              const val = String(idx + 1).padStart(2, '0');
              return (
                <option key={val} value={val}>
                  {name}
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={onOpenImportCsv}>
            <Upload className="w-3.5 h-3.5" />
            Importar
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={filtered.length === 0}
            onClick={() => exportAportesCsv(filtered)}
          >
            <Download className="w-3.5 h-3.5" />
            Baixar CSV
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={filtered.length === 0}
            onClick={() => window.print()}
          >
            <Printer className="w-3.5 h-3.5" />
            Relatório PDF
          </Button>
          <Button size="sm" onClick={onOpenNewEntry}>
            <Plus className="w-4 h-4" />
            Lançar
          </Button>
        </div>
      </div>

      {/* Period Summary Strip */}
      <Card className="px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm font-mono-tabular">
          <span className="font-semibold font-sans text-slate-900 dark:text-white">
            {periodLabel}
          </span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600 dark:text-slate-300">
            {periodStats.count} {periodStats.count === 1 ? 'lançamento' : 'lançamentos'}
          </span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-700 dark:text-slate-200">
            {formatBrlCompact(periodStats.totalBrl, hideValues)}
          </span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-700 dark:text-slate-200">
            {formatBtc(periodStats.totalBtc, hideValues)} BTC
          </span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600 dark:text-slate-300">
            preço médio {formatBrlCompact(periodStats.avgBrl, hideValues)}
          </span>
        </div>
      </Card>

      {/* Grouped Entries List */}
      {groupedByMonth.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Nenhum lançamento encontrado
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
            Adicione seu primeiro aporte manual ou importe seu histórico em CSV para acompanhar seu
            preço médio e evolução em Bitcoin.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5 no-print">
            <Button size="sm" onClick={onOpenNewEntry}>
              <Plus className="w-4 h-4" />
              Lançar aporte
            </Button>
            <Button size="sm" variant="secondary" onClick={onOpenImportCsv}>
              <Upload className="w-3.5 h-3.5" />
              Importar planilha CSV
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="divide-y divide-slate-200 dark:divide-white/[0.06]">
          {groupedByMonth.map(([monthKey, items]) => (
            <div key={monthKey} className="p-5 space-y-3 print-break-inside-avoid">
              <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
                {formatMonthGroupHeader(monthKey)}
              </p>

              <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {items.map((entry) => {
                  const isBuy = entry.type === 'compra';
                  const sats = Math.round(entry.btcQty * SATS_PER_BTC);
                  const sourceLabel =
                    entry.source === 'carteira'
                      ? 'carteira on-chain'
                      : entry.source === 'importado'
                        ? 'importado'
                        : 'manual';

                  return (
                    <div
                      key={entry.id}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                            isBuy
                              ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                              : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isBuy ? (
                            <ArrowDown className="w-4 h-4" />
                          ) : (
                            <ArrowUp className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {isBuy ? 'Aporte' : 'Venda'}
                            {entry.platform ? ` · ${entry.platform}` : ''}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {formatDateLongPt(entry.date)} · {sourceLabel}
                            {entry.notes ? ` · ${entry.notes}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p
                            className={`text-sm font-semibold font-mono-tabular ${
                              isBuy
                                ? 'text-slate-900 dark:text-white'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {isBuy ? '+' : '-'}
                            {formatSats(sats, hideValues)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                            {formatBrl(entry.brlTotal, 2, hideValues)} ·{' '}
                            {formatBrlCompact(entry.unitPriceBrl, hideValues)}/BTC
                          </p>
                        </div>

                        <div className="flex items-center gap-1 no-print">
                          <button
                            type="button"
                            onClick={() => onEditEntry(entry)}
                            aria-label="Editar lançamento"
                            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.id)}
                            aria-label="Excluir lançamento"
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
