import React, { useState } from 'react';
import { Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { BitcoinEngineResult, BitcoinGoal, DcaPlan, MarketQuote } from '../types/bitcoin';
import { formatBtc, formatDurationFromMonths } from '../utils/bitcoinFormatters';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Dialog } from './ui/Dialog';

interface MetasViewProps {
  goals: BitcoinGoal[];
  engine: BitcoinEngineResult;
  dcaPlan: DcaPlan;
  quote: MarketQuote;
  hideValues: boolean;
  onSaveGoal: (goal: Omit<BitcoinGoal, 'id'>, existingId?: string) => void;
  onSetPrimaryGoal: (id: string) => void;
  onDeleteGoal: (id: string) => void;
}

export function MetasView({
  goals,
  engine,
  dcaPlan,
  quote,
  hideValues,
  onSaveGoal,
  onSetPrimaryGoal,
  onDeleteGoal,
}: MetasViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<BitcoinGoal | null>(null);
  const [title, setTitle] = useState('');
  const [targetBtc, setTargetBtc] = useState('1');

  const primaryGoal = goals.find((g) => g.isPrimary) || goals[0];
  const primaryIndex = primaryGoal ? goals.findIndex((g) => g.id === primaryGoal.id) + 1 : 1;

  const openNew = () => {
    setEditingGoal(null);
    setTitle('');
    setTargetBtc('0.5');
    setModalOpen(true);
  };

  const openEdit = (goal: BitcoinGoal) => {
    setEditingGoal(goal);
    setTitle(goal.title);
    setTargetBtc(String(goal.targetBtc));
    setModalOpen(true);
  };

  const handleSubmitGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBtc = Math.max(0.0001, Number(targetBtc.replace(',', '.')) || 0.1);
    onSaveGoal(
      {
        title: title.trim() || `${parsedBtc} BTC`,
        targetBtc: parsedBtc,
        isPrimary: editingGoal ? editingGoal.isPrimary : goals.length === 0,
      },
      editingGoal?.id
    );
    setModalOpen(false);
  };

  const calcGoalProjection = (target: number) => {
    const pct = target > 0 ? Math.min(100, Math.round((engine.currentBtc / target) * 100)) : 0;
    const missing = Math.max(0, target - engine.currentBtc);
    const monthlyBtcBrl = (dcaPlan.monthlyBrl * dcaPlan.btcPercent) / 100;
    const monthlyBtc = quote.btcBrl > 0 ? monthlyBtcBrl / quote.btcBrl : 0;
    const monthsLeft = monthlyBtc > 0 && missing > 0 ? missing / monthlyBtc : 0;
    return { pct, missing, monthsLeft };
  };

  const primaryStats = primaryGoal ? calcGoalProjection(primaryGoal.targetBtc) : null;
  const ringRadius = 64;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    primaryStats !== null
      ? ringCircumference * (1 - Math.min(100, primaryStats.pct) / 100)
      : ringCircumference;

  return (
    <div className="space-y-5">
      {/* Primary Goal Hero Card */}
      {primaryGoal && primaryStats && (
        <div
          data-tour="goals-summary"
          className="scroll-mt-20 relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#101726] p-6 sm:p-8"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden dark:block"
            style={{
              background:
                'radial-gradient(50% 90% at 88% 12%, rgba(245, 158, 11, 0.14), transparent 65%), radial-gradient(45% 80% at 10% 85%, rgba(16, 185, 129, 0.10), transparent 65%)',
            }}
          />

          <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="space-y-4 flex-1 max-w-xl">
              <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-slate-500 dark:text-slate-400">
                Meta atual · {primaryIndex}ª de {goals.length}
              </p>

              <div>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
                  {primaryGoal.title}
                </h2>
                <p className="mt-2 text-base sm:text-lg font-mono-tabular">
                  <strong className="font-bold text-slate-900 dark:text-white">
                    {formatBtc(engine.currentBtc, hideValues)} BTC
                  </strong>{' '}
                  <span className="text-slate-500 dark:text-slate-400">
                    de {primaryGoal.targetBtc.toString().replace('.', ',')} BTC
                  </span>
                </p>
              </div>

              {/* Gradient Linear Bar */}
              <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${primaryStats.pct}%`,
                    background: 'linear-gradient(90deg, #10b981 0%, #06b6d4 45%, #f59e0b 100%)',
                  }}
                />
              </div>

              {primaryStats.missing <= 0 ? (
                <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
                  Meta atingida! Você já superou{' '}
                  {primaryGoal.targetBtc.toString().replace('.', ',')} BTC empilhados.
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Faltam{' '}
                  <strong className="text-slate-900 dark:text-white font-mono-tabular">
                    {formatBtc(primaryStats.missing, hideValues)} BTC
                  </strong>
                  . No ritmo do seu plano, você chega lá{' '}
                  <strong className="text-slate-900 dark:text-white">
                    em cerca de {formatDurationFromMonths(primaryStats.monthsLeft)}
                  </strong>{' '}
                  (no preço de hoje).
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button size="sm" variant="secondary" onClick={() => openEdit(primaryGoal)}>
                  <Pencil className="w-3.5 h-3.5" />
                  Editar
                </Button>
                <Button size="sm" variant="ghost" onClick={openNew}>
                  <Plus className="w-4 h-4" />
                  Nova meta
                </Button>
              </div>
            </div>

            {/* Right: Circular Progress Ring */}
            <div className="flex items-center justify-center shrink-0">
              <div className="relative w-40 h-40 flex items-center justify-center">
                <svg className="w-40 h-40 -rotate-90" viewBox="0 0 156 156">
                  <defs>
                    <linearGradient id="bitcofreGoalRing" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f59e0b" />
                      <stop offset="55%" stopColor="#06b6d4" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="78"
                    cy="78"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="12"
                    className="text-slate-200 dark:text-white/[0.08]"
                  />
                  <circle
                    cx="78"
                    cy="78"
                    r={ringRadius}
                    fill="none"
                    stroke="url(#bitcofreGoalRing)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display font-bold text-3xl text-slate-900 dark:text-white font-mono-tabular">
                    {primaryStats.pct}%
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">da meta</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* All Goals List */}
      <div className="flex items-center justify-between">
        <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
          Todas as metas em Bitcoin
        </h3>
        <Button size="sm" onClick={openNew}>
          <Plus className="w-4 h-4" />
          Nova meta
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {goals.map((goal) => {
          const stats = calcGoalProjection(goal.targetBtc);
          return (
            <Card key={goal.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                      {goal.title}
                    </h4>
                    {goal.isPrimary && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#f7931a]/15 text-[#f7931a]">
                        Principal
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                    Alvo: {goal.targetBtc.toString().replace('.', ',')} BTC · {stats.pct}%
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  {!goal.isPrimary && (
                    <button
                      type="button"
                      onClick={() => onSetPrimaryGoal(goal.id)}
                      title="Definir como meta principal"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#f7931a] cursor-pointer"
                    >
                      <Star className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(goal)}
                    title="Editar meta"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {goals.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal.id)}
                      title="Excluir meta"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${stats.pct}%`,
                    background: 'linear-gradient(90deg, #818cf8 0%, #f7931a 100%)',
                  }}
                />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Add/Edit Goal Dialog */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? 'Editar meta em Bitcoin' : 'Nova meta em Bitcoin'}
        description="Defina quantos bitcoins deseja empilhar."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmitGoal} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Título da meta
            </label>
            <input
              type="text"
              placeholder="Ex.: Meio bitcoin, Dois bitcoins"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0d0f17] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Quantidade alvo (BTC)
            </label>
            <input
              type="number"
              step="0.0001"
              min="0.0001"
              value={targetBtc}
              onChange={(e) => setTargetBtc(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0d0f17] border border-slate-200 dark:border-white/[0.1] text-sm font-mono-tabular text-slate-900 dark:text-white"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Salvar meta</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
