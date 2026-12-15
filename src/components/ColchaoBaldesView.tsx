import React, { useState } from 'react';
import * as Switch from '@radix-ui/react-switch';
import {
  Bell,
  CheckCircle2,
  Droplets,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  ShoppingBag,
  TrendingDown,
} from 'lucide-react';
import { DEFAULT_BUCKETS } from '../constants/bitcofreDefaults';
import {
  BitcoinEngineResult,
  BucketTier,
  DcaPlan,
  LiquidityMovement,
  MarketQuote,
} from '../types/bitcoin';
import {
  formatBrl,
  formatBrlCompact,
  formatBtc,
  formatDateBr,
  formatPercent,
} from '../utils/bitcoinFormatters';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

interface ColchaoBaldesViewProps {
  engine: BitcoinEngineResult;
  quote: MarketQuote;
  dcaPlan: DcaPlan;
  buckets: BucketTier[];
  cushionMovements: LiquidityMovement[];
  customAthBrl: number | null;
  hideValues: boolean;
  onAddCushionMovement: (kind: 'deposito' | 'retirada', amountBrl: number, notes?: string) => void;
  onUpdateBuckets: (next: BucketTier[]) => void;
  onExecuteBucketBuy: (bucket: BucketTier, amountBrl: number) => void;
  onUpdateCustomAth: (athBrl: number | null) => void;
}

export function ColchaoBaldesView({
  engine,
  quote,
  dcaPlan,
  buckets,
  cushionMovements,
  customAthBrl,
  hideValues,
  onAddCushionMovement,
  onUpdateBuckets,
  onExecuteBucketBuy,
  onUpdateCustomAth,
}: ColchaoBaldesViewProps) {
  const [moveAmount, setMoveAmount] = useState('1000');
  const [moveNotes, setMoveNotes] = useState('');
  const [editingAth, setEditingAth] = useState(false);
  const [athInput, setAthInput] = useState(String(engine.effectiveAthBrl));
  const [editingBucketId, setEditingBucketId] = useState<string | null>(null);
  const [bucketDraft, setBucketDraft] = useState<{
    label: string;
    drawdownPercent: string;
    allocationPercent: string;
  }>({ label: '', drawdownPercent: '15', allocationPercent: '25' });

  const monthlyCushionSlice = (dcaPlan.monthlyBrl * dcaPlan.cushionPercent) / 100;
  const totalAllocationPct = buckets.reduce((acc, b) => acc + b.allocationPercent, 0);

  const handleSaveAth = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(athInput.replace(',', '.'));
    if (Number.isFinite(val) && val > 0) {
      onUpdateCustomAth(Math.round(val));
    } else {
      onUpdateCustomAth(null);
    }
    setEditingAth(false);
  };

  const startEditBucket = (bucket: BucketTier) => {
    setEditingBucketId(bucket.id);
    setBucketDraft({
      label: bucket.label,
      drawdownPercent: String(bucket.drawdownPercent),
      allocationPercent: String(bucket.allocationPercent),
    });
  };

  const saveEditBucket = (bucketId: string) => {
    const dd = Math.min(95, Math.max(1, Number(bucketDraft.drawdownPercent) || 15));
    const alloc = Math.min(100, Math.max(1, Number(bucketDraft.allocationPercent) || 25));
    const next = buckets
      .map((b) =>
        b.id === bucketId
          ? {
              ...b,
              label: bucketDraft.label.trim() || b.label,
              drawdownPercent: dd,
              allocationPercent: alloc,
            }
          : b
      )
      .sort((a, b) => a.drawdownPercent - b.drawdownPercent);
    onUpdateBuckets(next);
    setEditingBucketId(null);
  };

  const toggleBucketAlert = (bucketId: string, enabled: boolean) => {
    onUpdateBuckets(buckets.map((b) => (b.id === bucketId ? { ...b, alertEnabled: enabled } : b)));
  };

  const resetBucketExecuted = (bucketId: string) => {
    onUpdateBuckets(buckets.map((b) => (b.id === bucketId ? { ...b, executedAt: undefined } : b)));
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Grid */}
      <div
        data-tour="buckets-summary"
        className="scroll-mt-20 grid grid-cols-1 md:grid-cols-3 gap-4 rounded-2xl"
      >
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
              Colchão disponível
            </p>
            <Droplets className="w-4 h-4 text-sky-500" />
          </div>
          <p className="mt-2 font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white font-mono-tabular">
            {formatBrl(engine.cushionBalanceBrl, 2, hideValues)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            Reserva mensal do plano: {formatBrl(monthlyCushionSlice, 2, hideValues)} (
            {dcaPlan.cushionPercent}%)
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
              Máxima histórica (ATH)
            </p>
            <button
              type="button"
              onClick={() => {
                setAthInput(String(engine.effectiveAthBrl));
                setEditingAth((v) => !v);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#f7931a] hover:underline cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              {customAthBrl ? 'Manual' : 'Automática'}
            </button>
          </div>
          {editingAth ? (
            <form onSubmit={handleSaveAth} className="mt-2 flex items-center gap-2">
              <input
                type="number"
                step="any"
                value={athInput}
                onChange={(e) => setAthInput(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0d0f17] border border-slate-200 dark:border-white/[0.1] text-sm font-mono-tabular"
              />
              <Button type="submit" size="sm">
                OK
              </Button>
              {customAthBrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onUpdateCustomAth(null);
                    setEditingAth(false);
                  }}
                >
                  Auto
                </Button>
              )}
            </form>
          ) : (
            <p className="mt-2 font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white font-mono-tabular">
              {formatBrlCompact(engine.effectiveAthBrl)}
            </p>
          )}
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            BTC hoje: {formatBrlCompact(quote.btcBrl)}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
              Queda desde a máxima
            </p>
            <TrendingDown className="w-4 h-4 text-[#f7931a]" />
          </div>
          <p
            className={`mt-2 font-display font-bold text-2xl sm:text-3xl font-mono-tabular ${
              engine.unlockedBucketsCount > 0 ? 'text-[#f7931a]' : 'text-slate-900 dark:text-white'
            }`}
          >
            -{formatPercent(engine.drawdownFromAthPct)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {engine.unlockedBucketsCount > 0
              ? `${engine.unlockedBucketsCount} balde(s) liberado(s) para compra`
              : 'Nenhum balde atingido neste preço'}
          </p>
        </Card>
      </div>

      {/* Cushion Controls */}
      <Card className="p-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Movimentar colchão de liquidez
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Adicione reais à sua reserva de oportunidades ou aplique a fatia mensal do seu plano.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="number"
              min="1"
              step="any"
              value={moveAmount}
              onChange={(e) => setMoveAmount(e.target.value)}
              aria-label="Valor em reais"
              placeholder="Valor R$"
              className="w-32 h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0d0f17] border border-slate-200 dark:border-white/[0.1] text-xs font-mono-tabular text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={moveNotes}
              onChange={(e) => setMoveNotes(e.target.value)}
              aria-label="Observação"
              placeholder="Observação (opcional)"
              className="w-44 h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0d0f17] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-white"
            />
            <Button
              size="sm"
              onClick={() => {
                const amt = Number(moveAmount.replace(',', '.'));
                if (amt > 0) {
                  onAddCushionMovement('deposito', amt, moveNotes || 'Aporte no colchão');
                  setMoveNotes('');
                }
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Depositar
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={engine.cushionBalanceBrl <= 0}
              onClick={() => {
                const amt = Number(moveAmount.replace(',', '.'));
                if (amt > 0) {
                  onAddCushionMovement('retirada', amt, moveNotes || 'Retirada do colchão');
                  setMoveNotes('');
                }
              }}
            >
              <Minus className="w-3.5 h-3.5" />
              Retirar
            </Button>
            {monthlyCushionSlice > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  onAddCushionMovement(
                    'deposito',
                    monthlyCushionSlice,
                    'Reserva mensal do plano DCA'
                  )
                }
              >
                + Fatia do plano ({formatBrlCompact(monthlyCushionSlice)})
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Buckets Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Estratégia dos baldes (editável)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cada faixa libera uma fração do colchão quando o Bitcoin recua desde a máxima histórica.
            {totalAllocationPct !== 100 && (
              <span className="ml-2 text-amber-500 font-medium">
                (Soma atual das alocações: {totalAllocationPct}%)
              </span>
            )}
          </p>
        </div>

        <Button size="sm" variant="ghost" onClick={() => onUpdateBuckets(DEFAULT_BUCKETS)}>
          <RotateCcw className="w-3.5 h-3.5" />
          Restaurar faixas padrão
        </Button>
      </div>

      {/* Buckets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {buckets.map((bucket) => {
          const triggerPriceBrl = engine.effectiveAthBrl * (1 - bucket.drawdownPercent / 100);
          const allocatedBrl =
            totalAllocationPct > 0
              ? (engine.cushionBalanceBrl * bucket.allocationPercent) / totalAllocationPct
              : 0;
          const isUnlocked = engine.drawdownFromAthPct >= bucket.drawdownPercent;
          const isExecuted = Boolean(bucket.executedAt);
          const isEditing = editingBucketId === bucket.id;
          const progressToTrigger = Math.min(
            100,
            Math.round((engine.drawdownFromAthPct / bucket.drawdownPercent) * 100)
          );

          return (
            <Card
              key={bucket.id}
              className={`p-5 space-y-4 transition-colors ${
                isUnlocked && !isExecuted ? 'border-[#f7931a]/50 dark:border-[#f7931a]/45' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold font-mono-tabular bg-[#f7931a]/15 text-[#f7931a]">
                      -{bucket.drawdownPercent}%
                    </span>
                    <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {bucket.label}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                    Gatilho em {formatBrlCompact(triggerPriceBrl)} · {bucket.allocationPercent}% do
                    colchão
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditBucket(bucket)}
                    aria-label="Editar balde"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  {isExecuted ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" />
                      Executado
                    </span>
                  ) : isUnlocked ? (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#f7931a]/15 text-[#f7931a]">
                      Liberado
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                      Aguardando
                    </span>
                  )}
                </div>
              </div>

              {isEditing ? (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0d0f17] border border-slate-200 dark:border-white/[0.08] space-y-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Nome do balde</label>
                    <input
                      type="text"
                      value={bucketDraft.label}
                      onChange={(e) => setBucketDraft((d) => ({ ...d, label: e.target.value }))}
                      className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#121520] border border-slate-200 dark:border-white/[0.1] text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Queda (%)</label>
                      <input
                        type="number"
                        min="1"
                        max="95"
                        value={bucketDraft.drawdownPercent}
                        onChange={(e) =>
                          setBucketDraft((d) => ({ ...d, drawdownPercent: e.target.value }))
                        }
                        className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#121520] border border-slate-200 dark:border-white/[0.1] text-xs font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Alocação (%)</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={bucketDraft.allocationPercent}
                        onChange={(e) =>
                          setBucketDraft((d) => ({ ...d, allocationPercent: e.target.value }))
                        }
                        className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#121520] border border-slate-200 dark:border-white/[0.1] text-xs font-mono-tabular"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setEditingBucketId(null)}>
                      Cancelar
                    </Button>
                    <Button size="sm" onClick={() => saveEditBucket(bucket.id)}>
                      Salvar faixa
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Progress bar toward drawdown trigger */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        Disponível neste balde
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white font-mono-tabular">
                        {formatBrl(allocatedBrl, 2, hideValues)} (
                        {formatBtc(quote.btcBrl > 0 ? allocatedBrl / quote.btcBrl : 0, hideValues)}{' '}
                        BTC)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progressToTrigger}%`,
                          background: isUnlocked
                            ? 'linear-gradient(90deg, #f7931a 0%, #10b981 100%)'
                            : 'linear-gradient(90deg, #818cf8 0%, #f7931a 100%)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <Bell className="w-3.5 h-3.5 text-slate-400" />
                      <span>Alerta</span>
                      <Switch.Root
                        checked={bucket.alertEnabled}
                        onCheckedChange={(checked) => toggleBucketAlert(bucket.id, checked)}
                        className="w-8 h-4.5 rounded-full relative transition-colors bg-slate-300 dark:bg-white/[0.14] data-[state=checked]:bg-[#f7931a] cursor-pointer"
                      >
                        <Switch.Thumb className="block w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform duration-150 translate-x-0.5 data-[state=checked]:translate-x-[16px]" />
                      </Switch.Root>
                    </label>

                    {isExecuted ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => resetBucketExecuted(bucket.id)}
                      >
                        Reativar balde
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant={isUnlocked ? 'primary' : 'secondary'}
                        disabled={allocatedBrl <= 0}
                        onClick={() => onExecuteBucketBuy(bucket, allocatedBrl)}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        Comprar balde agora
                      </Button>
                    )}
                  </div>
                </>
              )}
            </Card>
          );
        })}
      </div>

      {/* Recent Cushion History */}
      {cushionMovements.length > 0 && (
        <Card className="p-5 space-y-3">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
            Histórico recente do colchão
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {cushionMovements
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 10)
              .map((mov) => {
                const isDeposit = mov.kind === 'deposito';
                return (
                  <div key={mov.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {mov.notes ||
                          (isDeposit
                            ? 'Depósito no colchão'
                            : mov.kind === 'uso_balde'
                              ? 'Compra executada via balde'
                              : 'Retirada do colchão')}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">{formatDateBr(mov.date)}</p>
                    </div>
                    <span
                      className={`font-semibold font-mono-tabular ${
                        isDeposit
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isDeposit ? '+' : '-'}
                      {formatBrl(mov.amountBrl, 2, hideValues)}
                    </span>
                  </div>
                );
              })}
          </div>
        </Card>
      )}
    </div>
  );
}
