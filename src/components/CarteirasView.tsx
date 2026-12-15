import React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
} from 'lucide-react';
import { BitcoinEntry, BitcoinWallet, OnChainTxRecord } from '../types/bitcoin';
import { formatBtc, formatDateLongPt, formatSats, satsToBtc } from '../utils/bitcoinFormatters';
import { maskDescriptor } from '../utils/bitcoinWallet';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

interface CarteirasViewProps {
  wallets: BitcoinWallet[];
  entries: BitcoinEntry[];
  hideValues: boolean;
  syncingWalletIds: Record<string, boolean>;
  isImportingPending: boolean;
  onOpenConnectModal: () => void;
  onEditWallet: (wallet: BitcoinWallet) => void;
  onDeleteWallet: (walletId: string) => void;
  onSyncWallet: (walletId: string) => void;
  onSyncAllWallets: () => void;
  onBringMissingReceives: (walletId: string, missingTxs: OnChainTxRecord[]) => void;
}

export function CarteirasView({
  wallets,
  entries,
  hideValues,
  syncingWalletIds,
  isImportingPending,
  onOpenConnectModal,
  onEditWallet,
  onDeleteWallet,
  onSyncWallet,
  onSyncAllWallets,
  onBringMissingReceives,
}: CarteirasViewProps) {
  const totalOnChainSats = wallets.reduce((acc, w) => acc + (w.balanceSats || 0), 0);
  const totalOnChainBtc = satsToBtc(totalOnChainSats);

  const existingTxids = new Set(
    entries.map((e) => (e.txid || '').trim().toLowerCase()).filter(Boolean)
  );

  const anySyncing = Object.values(syncingWalletIds).some(Boolean);

  return (
    <div className="space-y-5">
      <div
        data-tour="wallets-header"
        className="scroll-mt-20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl"
      >
        <div>
          <p className="text-sm sm:text-base font-medium text-slate-600 dark:text-slate-300 font-mono-tabular">
            Saldo total on-chain:{' '}
            <strong className="text-slate-900 dark:text-white font-semibold">
              {formatBtc(totalOnChainBtc, hideValues)} BTC
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {wallets.length > 0 && (
            <Button size="sm" variant="secondary" onClick={onSyncAllWallets} disabled={anySyncing}>
              <RefreshCw className={`w-3.5 h-3.5 ${anySyncing ? 'animate-spin' : ''}`} />
              Atualizar todas
            </Button>
          )}
          <Button size="sm" onClick={onOpenConnectModal}>
            <Plus className="w-4 h-4" />
            Conectar carteira
          </Button>
        </div>
      </div>

      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-3xl">
        O Painel soma os seus lançamentos. Aqui você confere cada carteira conectada pela chave
        pública ou endereço (somente leitura) e importa para Aportes os recebimentos que ainda não
        foram lançados.
      </p>

      {wallets.length === 0 ? (
        <Card className="p-8 sm:p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#f59e0b]/12 border border-[#f59e0b]/25 flex items-center justify-center mx-auto mb-4">
            <Wallet className="w-6 h-6 text-[#f59e0b]" />
          </div>
          <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-white">
            Nenhuma carteira conectada ainda
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-lg mx-auto">
            Adicione seu próprio endereço Bitcoin ou chave pública estendida (xpub, ypub ou zpub)
            para conferir saldo e histórico diretamente na blockchain em modo somente leitura.
          </p>

          <div className="mt-6 flex justify-center">
            <Button onClick={onOpenConnectModal}>
              <Plus className="w-4 h-4" />
              Conectar minha carteira
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {wallets.map((wallet) => {
            const isSyncing = Boolean(syncingWalletIds[wallet.id]);
            const walletBtc = satsToBtc(wallet.balanceSats);
            const missingReceives = wallet.txs.filter(
              (tx) => tx.netSats > 0 && !existingTxids.has(tx.txid.toLowerCase())
            );
            const initials =
              wallet.label
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() || '')
                .join('') || 'BT';

            const syncedDateLabel = wallet.lastSyncedAt
              ? new Date(wallet.lastSyncedAt).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Nunca sincronizada';

            return (
              <Card key={wallet.id} className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white truncate">
                        {wallet.label}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono-tabular">
                        {wallet.walletModel} · {wallet.scriptLabel} ·{' '}
                        {maskDescriptor(wallet.descriptor)} · {wallet.usedAddressesCount}{' '}
                        {wallet.usedAddressesCount === 1 ? 'endereço usado' : 'endereços usados'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSyncWallet(wallet.id)}
                      disabled={isSyncing}
                      aria-label="Atualizar carteira"
                      title="Atualizar saldo na blockchain"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#162033] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${isSyncing ? 'animate-spin text-[#f59e0b]' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditWallet(wallet)}
                      aria-label="Editar carteira"
                      title="Editar carteira"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#162033] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteWallet(wallet.id)}
                      aria-label="Remover carteira"
                      title="Remover carteira"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#162033] text-slate-600 dark:text-slate-300 hover:text-rose-500 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white font-mono-tabular">
                        {formatBtc(walletBtc, hideValues)}
                      </span>
                      <span className="font-display font-bold text-base text-[#f59e0b]">BTC</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                      Atualizada em {syncedDateLabel}
                    </p>
                  </div>

                  {missingReceives.length === 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 self-start sm:self-auto">
                      <Check className="w-3.5 h-3.5" />
                      recebimentos lançados
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 self-start sm:self-auto">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {missingReceives.length} recebimento(s) fora de Aportes
                    </span>
                  )}
                </div>

                {wallet.syncError && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-600 dark:text-rose-400">
                    {wallet.syncError}
                  </div>
                )}

                {missingReceives.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#0b101b] px-4 py-3 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    Tudo desta carteira está nos lançamentos.
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-xs text-amber-800 dark:text-amber-200">
                      Encontramos <strong>{missingReceives.length}</strong> recebimento(s) on-chain
                      que ainda não constam na aba <strong>Aportes</strong>.
                    </p>
                    <Button
                      size="sm"
                      disabled={isImportingPending}
                      onClick={() => onBringMissingReceives(wallet.id, missingReceives)}
                    >
                      {isImportingPending
                        ? 'Buscando cotações...'
                        : 'Trazer recebimentos para Aportes'}
                    </Button>
                  </div>
                )}

                {wallet.txs.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-white/[0.06] pt-1">
                    {wallet.txs.slice(0, 20).map((tx) => {
                      const isIncoming = tx.netSats >= 0;
                      return (
                        <div
                          key={tx.txid}
                          className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                isIncoming
                                  ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isIncoming ? (
                                <ArrowDown className="w-4 h-4" />
                              ) : (
                                <ArrowUp className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 dark:text-white">
                                {isIncoming ? 'Recebido' : 'Enviado'}
                                {!tx.confirmed && (
                                  <span className="ml-2 text-[11px] text-amber-500">
                                    (na mempool)
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {formatDateLongPt(tx.date)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-sm font-semibold font-mono-tabular ${
                                isIncoming
                                  ? 'text-slate-900 dark:text-white'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isIncoming ? '+' : '-'}
                              {formatSats(Math.abs(tx.netSats), hideValues)}
                            </span>
                            <a
                              href={`https://mempool.space/tx/${tx.txid}`}
                              target="_blank"
                              rel="noreferrer"
                              title="Ver transação no Mempool.space"
                              aria-label="Ver transação no Mempool.space"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#f59e0b] transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
