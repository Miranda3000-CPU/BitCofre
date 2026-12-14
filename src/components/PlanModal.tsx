import React, { useState } from 'react';
import { DcaPlan } from '../types/bitcoin';
import { formatBrl } from '../utils/bitcoinFormatters';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

interface PlanModalProps {
  open: boolean;
  onClose: () => void;
  plan: DcaPlan;
  onSave: (plan: DcaPlan) => void;
}

function PlanModalForm({ onClose, plan, onSave }: Omit<PlanModalProps, 'open'>) {
  const [monthlyBrl, setMonthlyBrl] = useState(String(plan.monthlyBrl));
  const [dayOfMonth, setDayOfMonth] = useState(String(plan.dayOfMonth));
  const [btcPercent, setBtcPercent] = useState(String(plan.btcPercent));
  const [error, setError] = useState('');

  const parsedMonthly = Math.max(0, Number(monthlyBrl.replace(',', '.')) || 0);
  const parsedBtcPct = Math.min(100, Math.max(0, Number(btcPercent) || 0));
  const cushionPct = 100 - parsedBtcPct;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const day = Math.min(28, Math.max(1, Math.round(Number(dayOfMonth) || 7)));
    if (parsedMonthly <= 0) {
      setError('Defina um valor mensal maior que zero.');
      return;
    }
    onSave({
      monthlyBrl: Number(parsedMonthly.toFixed(2)),
      dayOfMonth: day,
      btcPercent: parsedBtcPct,
      cushionPercent: cushionPct,
    });
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Aporte mensal (R$)
          </label>
          <input
            type="number"
            step="any"
            min="1"
            value={monthlyBrl}
            onChange={(e) => setMonthlyBrl(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Dia do mês (1 a 28)
          </label>
          <input
            type="number"
            min="1"
            max="28"
            value={dayOfMonth}
            onChange={(e) => setDayOfMonth(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
            required
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Divisão do aporte
          </label>
          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            {parsedBtcPct}% BTC · {cushionPct}% Colchão
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          value={parsedBtcPct}
          onChange={(e) => setBtcPercent(e.target.value)}
          className="w-full accent-[#f59e0b] cursor-pointer"
        />
        <div className="mt-2 grid grid-cols-2 gap-3 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.06]">
            <span className="text-slate-500 dark:text-slate-400 block">Bitcoin direto</span>
            <span className="font-semibold text-slate-900 dark:text-white font-mono-tabular">
              {formatBrl((parsedMonthly * parsedBtcPct) / 100)}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.06]">
            <span className="text-slate-500 dark:text-slate-400 block">Colchão de liquidez</span>
            <span className="font-semibold text-slate-900 dark:text-white font-mono-tabular">
              {formatBrl((parsedMonthly * cushionPct) / 100)}
            </span>
          </div>
        </div>
      </div>

      {error && <p className="text-xs text-rose-500">{error}</p>}

      <div className="flex justify-end gap-2.5 pt-2">
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit">Salvar plano</Button>
      </div>
    </form>
  );
}

export function PlanModal({ open, onClose, plan, onSave }: PlanModalProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Editar plano mensal de DCA"
      description="Defina quanto separa por mês e a divisão automática entre compra direta de Bitcoin e colchão de liquidez."
      maxWidthClass="max-w-md"
    >
      {open && (
        <PlanModalForm
          key={`${plan.monthlyBrl}-${plan.dayOfMonth}-${plan.btcPercent}`}
          onClose={onClose}
          plan={plan}
          onSave={onSave}
        />
      )}
    </Dialog>
  );
}
