import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { BitcoinWallet } from '../types/bitcoin';
import { classifyBitcoinDescriptor } from '../utils/bitcoinWallet';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

interface ConnectWalletModalProps {
  open: boolean;
  onClose: () => void;
  editingWallet: BitcoinWallet | null;
  onSave: (payload: {
    id?: string;
    label: string;
    walletModel: string;
    descriptor: string;
  }) => Promise<void> | void;
}

function ConnectWalletForm({
  onClose,
  editingWallet,
  onSave,
}: Omit<ConnectWalletModalProps, 'open'>) {
  const [label, setLabel] = useState(editingWallet?.label || '');
  const [walletModel, setWalletModel] = useState(editingWallet?.walletModel || 'Autocustódia');
  const [descriptor, setDescriptor] = useState(editingWallet?.descriptor || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanLabel = label.trim() || 'Minha carteira Bitcoin';
    const cleanModel = walletModel.trim() || 'Autocustódia';
    const cleanDescriptor = descriptor.trim();

    try {
      classifyBitcoinDescriptor(cleanDescriptor);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chave pública ou endereço inválido.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        id: editingWallet?.id,
        label: cleanLabel,
        walletModel: cleanModel,
        descriptor: cleanDescriptor,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao conectar carteira.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          Informe seu próprio endereço público (<strong>bc1q...</strong>, <strong>bc1p...</strong>,{' '}
          <strong>3...</strong>, <strong>1...</strong>) ou chave pública estendida (
          <strong>xpub</strong>, <strong>ypub</strong>, <strong>zpub</strong>). Tudo é processado
          localmente no navegador.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Nome da carteira
          </label>
          <input
            type="text"
            placeholder="Ex.: Cold wallet principal"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Modelo / Aplicativo
          </label>
          <input
            type="text"
            placeholder="Ex.: Jade, Sparrow, BlueWallet"
            value={walletModel}
            onChange={(e) => setWalletModel(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
          Endereço Bitcoin ou xpub / ypub / zpub
        </label>
        <textarea
          rows={3}
          placeholder="Cole aqui o seu endereço (bc1q..., bc1p..., 3..., 1...) ou chave pública estendida (xpub, ypub, zpub)"
          value={descriptor}
          onChange={(e) => setDescriptor(e.target.value)}
          className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-xs font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
          required
        />
      </div>

      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2.5 pt-2">
        <Button variant="outline" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting
            ? 'Consultando blockchain...'
            : editingWallet
              ? 'Salvar e atualizar'
              : 'Conectar e conferir saldo'}
        </Button>
      </div>
    </form>
  );
}

export function ConnectWalletModal({
  open,
  onClose,
  editingWallet,
  onSave,
}: ConnectWalletModalProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingWallet ? 'Editar carteira conectada' : 'Conectar carteira Bitcoin'}
      description="Consulta somente leitura via Mempool.space e Blockstream. Sua seed phrase nunca entra no aplicativo."
      maxWidthClass="max-w-lg"
    >
      {open && (
        <ConnectWalletForm
          key={editingWallet?.id || 'new-wallet'}
          onClose={onClose}
          editingWallet={editingWallet}
          onSave={onSave}
        />
      )}
    </Dialog>
  );
}
