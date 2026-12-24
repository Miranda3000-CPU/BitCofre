import React, { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bell, BellOff, Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { DEFAULT_SELL_TRANCHES } from '../constants/bitcofreDefaults';
import {
  BitcoinEngineResult,
  CycleZone,
  DcaPlan,
  HistoricalPricePoint,
  MarketQuote,
  SellTranche,
  StackrSettings,
} from '../types/bitcoin';
import {
  formatBrl,
  formatBrlCompact,
  formatPercent,
  formatPercentSigned,
  formatSats,
} from '../utils/bitcoinFormatters';
import { CYCLE_ZONE_DESCRIPTIONS, CYCLE_ZONE_LABELS } from '../utils/realizationPlan';
import { Badge, BadgeTone } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

interface PlanoRealizacaoViewProps {
  engine: BitcoinEngineResult;
  quote: MarketQuote;
  history: HistoricalPricePoint[];
  dcaPlan: DcaPlan;
  settings: StackrSettings;
  tranches: SellTranche[];
  hideValues: boolean;
  onUpdateTranches: (next: SellTranche[]) => void;
}

const ZONE_ORDER: CycleZone[] = ['acumulacao_forte', 'dca_normal', 'reduzir_aportes', 'euforia'];

const ZONE_RANGES: Record<CycleZone, string> = {
  acumulacao_forte: '≥ 50% abaixo do ATH',
  dca_normal: '30–50% abaixo do ATH',
  reduzir_aportes: '< 30% abaixo do ATH',
  euforia: 'no ATH ou acima',
};

const ZONE_TONES: Record<CycleZone, BadgeTone> = {
  acumulacao_forte: 'success',
  dca_normal: 'info',
  reduzir_aportes: 'warning',
  euforia: 'danger',
};

const ZONE_SEGMENT_CLASSES: Record<CycleZone, string> = {
  acumulacao_forte: 'bg-emerald-500/70',
  dca_normal: 'bg-sky-500/70',
  reduzir_aportes: 'bg-amber-500/70',
  euforia: 'bg-red-500/70',
};

/** Posição do marcador no termômetro (0–100), por quartos iguais de zona. */
function thermometerMarkerPct(drawdownPct: number): number {
  const dd = Math.min(80, Math.max(0, drawdownPct));
  if (dd >= 50) return ((80 - dd) / 30) * 25;
  if (dd >= 30) return 25 + ((50 - dd) / 20) * 25;
  if (dd > 0) return 50 + ((30 - dd) / 30) * 25;
  return 97;
}

export function PlanoRealizacaoView({
  engine,
  quote,
  history,
  dcaPlan,
  settings,
  tranches,
  hideValues,
  onUpdateTranches,
}: PlanoRealizacaoViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ label: string; gainPercent: string; sellPercent: string }>({
    label: '',
    gainPercent: '50',
    sellPercent: '25',
  });
  const [scenarioYears, setScenarioYears] = useState<5 | 10>(10);

  const monthlyBtcBrl = (Math.max(0, dcaPlan.monthlyBrl) * Math.max(0, dcaPlan.btcPercent)) / 100;
  const scenarioRows = engine.scenarioRows.filter((r) => r.years === scenarioYears);
  const markerPct = thermometerMarkerPct(engine.drawdownFromAthPct);

  const chartData = useMemo(
    () =>
      [...history]
        .filter((p) => p.btcBrl > 0)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((p) => ({ date: p.date, preco: p.btcBrl })),
    [history]
  );

  const chartDomain = useMemo<[number, number]>(() => {
    const values = [
      ...chartData.map((p) => p.preco),
      quote.btcBrl,
      engine.avgPriceBrl,
      ...engine.realizationTranches.map((r) => r.triggerPriceBrl),
    ].filter((v) => v > 0);
    if (values.length === 0) return [0, 1];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = (max - min) * 0.08 || max * 0.1;
    return [Math.max(0, min - pad), max + pad];
  }, [chartData, quote.btcBrl, engine.avgPriceBrl, engine.realizationTranches]);

  const startEdit = (tranche: SellTranche) => {
    setEditingId(tranche.id);
    setDraft({
      label: tranche.label,
      gainPercent: String(tranche.gainPercent),
      sellPercent: String(tranche.sellPercent),
    });
  };

  const saveEdit = (trancheId: string) => {
    const gain = Math.min(1000, Math.max(1, Number(draft.gainPercent) || 50));
    const sell = Math.min(100, Math.max(1, Number(draft.sellPercent) || 25));
    onUpdateTranches(
      tranches.map((t) =>
        t.id === trancheId
          ? { ...t, label: draft.label.trim() || t.label, gainPercent: gain, sellPercent: sell }
          : t
      )
    );
    setEditingId(null);
  };

  const addTranche = () => {
    const id = `tranche-${Date.now().toString(36)}`;
    onUpdateTranches([
      ...tranches,
      {
        id,
        label: `Tranche ${tranches.length + 1} · +150% sobre o médio`,
        kind: 'avg_multiple',
        gainPercent: 150,
        sellPercent: 25,
        alertEnabled: true,
      },
    ]);
  };

  const inputClass =
    'w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0d0f17] border border-slate-200 dark:border-white/[0.1] text-sm font-mono-tabular';

  return (
    <div className="space-y-5">
      {/* Termômetro de ciclo */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Termômetro de ciclo
          </p>
          <Badge tone={ZONE_TONES[engine.cycleZone]}>{CYCLE_ZONE_LABELS[engine.cycleZone]}</Badge>
        </div>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {CYCLE_ZONE_DESCRIPTIONS[engine.cycleZone]}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
          BTC hoje: {formatBrlCompact(quote.btcBrl)} · ATH:{' '}
          {formatBrlCompact(engine.effectiveAthBrl)} · queda desde a máxima:{' '}
          {formatPercent(engine.drawdownFromAthPct)}
        </p>

        <div className="relative mt-5">
          <div className="flex h-3 rounded-full overflow-hidden">
            {ZONE_ORDER.map((zone) => (
              <div
                key={zone}
                className={`flex-1 ${ZONE_SEGMENT_CLASSES[zone]} ${
                  zone === engine.cycleZone ? 'opacity-100' : 'opacity-35'
                }`}
              />
            ))}
          </div>
          <div
            className="absolute -top-1 w-1.5 h-5 rounded bg-slate-900 dark:bg-white ring-2 ring-white dark:ring-slate-900"
            style={{ left: `calc(${markerPct}% - 3px)` }}
            aria-label={`Posição atual: ${formatPercent(engine.drawdownFromAthPct)} abaixo do ATH`}
          />
        </div>
        <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          {ZONE_ORDER.map((zone) => (
            <div
              key={zone}
              className={
                zone === engine.cycleZone ? 'font-semibold text-slate-800 dark:text-slate-100' : ''
              }
            >
              {CYCLE_ZONE_LABELS[zone]}
              <span className="block font-normal">{ZONE_RANGES[zone]}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Tranches de venda */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
              Tranches de realização
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
              Posição: {formatSats(engine.currentSats, hideValues)} · preço médio:{' '}
              {engine.avgPriceBrl > 0 ? formatBrlCompact(engine.avgPriceBrl) : '—'} · principal:{' '}
              {formatBrl(engine.remainingCostBrl, 2, hideValues)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={addTranche}>
              <Plus className="w-3.5 h-3.5" /> Tranche
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onUpdateTranches(DEFAULT_SELL_TRANCHES)}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Padrões
            </Button>
          </div>
        </div>

        {engine.currentBtc <= 0 && (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Sem posição em BTC ainda: os gatilhos aparecem quando houver aportes registrados.
          </p>
        )}

        <div className="mt-4 space-y-3">
          {engine.realizationTranches.map((result) => {
            const { tranche } = result;
            const isEditing = editingId === tranche.id;
            return (
              <div
                key={tranche.id}
                className="rounded-xl border border-slate-200 dark:border-white/[0.08] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-sm text-slate-900 dark:text-white">
                    {tranche.label}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {tranche.executedAt ? (
                      <Badge tone="neutral">Executada em {tranche.executedAt}</Badge>
                    ) : result.triggered ? (
                      <Badge tone="warning">Gatilho atingido</Badge>
                    ) : (
                      <Badge tone="info">Aguardando</Badge>
                    )}
                    <button
                      type="button"
                      title={tranche.alertEnabled ? 'Desativar alerta' : 'Ativar alerta'}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                      onClick={() =>
                        onUpdateTranches(
                          tranches.map((t) =>
                            t.id === tranche.id ? { ...t, alertEnabled: !t.alertEnabled } : t
                          )
                        )
                      }
                    >
                      {tranche.alertEnabled ? (
                        <Bell className="w-4 h-4 text-[#f7931a]" />
                      ) : (
                        <BellOff className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      title="Editar tranche"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                      onClick={() => (isEditing ? setEditingId(null) : startEdit(tranche))}
                    >
                      {isEditing ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      title="Excluir tranche"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                      onClick={() => onUpdateTranches(tranches.filter((t) => t.id !== tranche.id))}
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      className={inputClass}
                      value={draft.label}
                      onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                      aria-label="Nome da tranche"
                    />
                    {tranche.kind === 'avg_multiple' && (
                      <label className="text-[11px] text-slate-500 dark:text-slate-400">
                        Ganho sobre o médio (%)
                        <input
                          type="number"
                          className={inputClass}
                          value={draft.gainPercent}
                          onChange={(e) => setDraft({ ...draft, gainPercent: e.target.value })}
                        />
                      </label>
                    )}
                    <label className="text-[11px] text-slate-500 dark:text-slate-400">
                      Vender (% da posição)
                      <input
                        type="number"
                        className={inputClass}
                        value={draft.sellPercent}
                        onChange={(e) => setDraft({ ...draft, sellPercent: e.target.value })}
                      />
                    </label>
                    <div className="flex items-end">
                      <Button type="button" size="sm" onClick={() => saveEdit(tranche.id)}>
                        Salvar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                    <span>
                      Gatilho:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {result.triggerPriceBrl > 0
                          ? formatBrlCompact(result.triggerPriceBrl)
                          : '—'}
                      </strong>
                    </span>
                    <span>
                      Vender: {formatPercent(result.effectiveSellPercent, 0)} ·{' '}
                      {formatSats(result.satsToSell, hideValues)}
                    </span>
                    <span>Valor estimado: {formatBrl(result.estimatedBrl, 2, hideValues)}</span>
                    <span>
                      Principal recuperado (acum.):{' '}
                      {formatPercent(result.cumulativeRecoveredPctOfPrincipal, 0)}
                    </span>
                  </div>
                )}

                <div className="mt-3">
                  {tranche.executedAt ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onUpdateTranches(
                          tranches.map((t) =>
                            t.id === tranche.id ? { ...t, executedAt: undefined } : t
                          )
                        )
                      }
                    >
                      Desfazer execução
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onUpdateTranches(
                          tranches.map((t) =>
                            t.id === tranche.id
                              ? { ...t, executedAt: new Date().toISOString().slice(0, 10) }
                              : t
                          )
                        )
                      }
                    >
                      <Check className="w-3.5 h-3.5" /> Marcar como executada
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
          Percentuais são sobre a posição atual e a soma das tranches é limitada a 100%. Marcar como
          executada só silencia o alerta — registre a venda em Aportes para o fiscal e o preço médio
          refletirem a operação.
        </p>
      </Card>

      {/* Gráfico preço × médio × gatilhos (BRL) */}
      <Card className="p-5">
        <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
          Preço × preço médio × gatilhos (R$)
        </p>
        {chartData.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Histórico de preços ainda não carregado. Atualize a cotação no Painel para ver o
            gráfico.
          </p>
        ) : (
          <div className="mt-3 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={40} />
                <YAxis
                  domain={chartDomain}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v: number) => formatBrlCompact(v)}
                  width={92}
                />
                <Tooltip
                  formatter={(value) => [formatBrlCompact(Number(value ?? 0)), 'BTC']}
                  labelFormatter={(label) => String(label ?? '')}
                />
                <Area
                  type="monotone"
                  dataKey="preco"
                  stroke="#F7931A"
                  fill="#F7931A"
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
                {engine.avgPriceBrl > 0 && (
                  <ReferenceLine
                    y={engine.avgPriceBrl}
                    stroke="#38bdf8"
                    strokeDasharray="6 4"
                    label={{ value: 'Preço médio', fontSize: 11, fill: '#38bdf8' }}
                  />
                )}
                {engine.realizationTranches
                  .filter((r) => r.triggerPriceBrl > 0 && !r.tranche.executedAt)
                  .map((r) => (
                    <ReferenceLine
                      key={r.tranche.id}
                      y={r.triggerPriceBrl}
                      stroke={r.triggered ? '#f59e0b' : '#34d399'}
                      strokeDasharray="4 4"
                      label={{ value: r.tranche.label, fontSize: 11, fill: '#34d399' }}
                    />
                  ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Simulador de cenários */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
            Simulador de cenários · BTC vs CDI
          </p>
          <div className="flex gap-1.5">
            {([5, 10] as const).map((years) => (
              <Button
                key={years}
                type="button"
                size="sm"
                variant={scenarioYears === years ? 'primary' : 'outline'}
                onClick={() => setScenarioYears(years)}
              >
                {years} anos
              </Button>
            ))}
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
          Aporte mensal em BTC do plano: {formatBrl(monthlyBtcBrl, 2, hideValues)} (
          {dcaPlan.btcPercent}% de {formatBrl(dcaPlan.monthlyBrl, 2, hideValues)}) · CDI
          configurado: {formatPercent(settings.annualCdiPercent, 2)} a.a.
        </p>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm font-mono-tabular">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-semibold">BTC a.a.</th>
                <th className="py-2 pr-3 font-semibold">Investido</th>
                <th className="py-2 pr-3 font-semibold">BTC final</th>
                <th className="py-2 pr-3 font-semibold">Lucro BTC</th>
                <th className="py-2 pr-3 font-semibold">CDI final</th>
                <th className="py-2 font-semibold">Diferença</th>
              </tr>
            </thead>
            <tbody>
              {scenarioRows.map((row) => (
                <tr
                  key={`${row.years}-${row.annualRatePct}`}
                  className="border-t border-slate-100 dark:border-white/[0.06]"
                >
                  <td className="py-2 pr-3">{formatPercentSigned(row.annualRatePct)}</td>
                  <td className="py-2 pr-3">{formatBrl(row.investedBrl, 0, hideValues)}</td>
                  <td className="py-2 pr-3">{formatBrl(row.btcFinalBrl, 0, hideValues)}</td>
                  <td className="py-2 pr-3">{formatBrl(row.btcProfitBrl, 0, hideValues)}</td>
                  <td className="py-2 pr-3">{formatBrl(row.cdiFinalBrl, 0, hideValues)}</td>
                  <td
                    className={`py-2 font-semibold ${
                      row.diffBrl >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-500 dark:text-red-400'
                    }`}
                  >
                    {row.diffBrl >= 0 ? '+' : '−'}
                    {formatBrl(Math.abs(row.diffBrl), 0, hideValues)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
          Simulação com taxas constantes, valores brutos (sem IR, taxas ou variação cambial) — não é
          previsão. O BTC não rende uma taxa fixa: historicamente alterna anos de alta forte com
          quedas de 50–70%. Use a tabela para comparar ordens de grandeza, não como promessa.
        </p>
      </Card>
    </div>
  );
}
