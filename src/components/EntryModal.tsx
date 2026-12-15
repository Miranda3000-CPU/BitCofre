import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { SATS_PER_BTC } from '../constants/bitcofreDefaults';
import { BitcoinEntry, BitcoinEntryType, MarketQuote, TaxVenue } from '../types/bitcoin';
import { fetchBtcPriceForDate } from '../utils/bitcoinPriceService';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

interface EntryModalProps {
  open: boolean;
  onClose: () => void;
  editingEntry: BitcoinEntry | null;
  quote: MarketQuote;
  onSave: (entry: Omit<BitcoinEntry, 'id'>, existingId?: string) => void;
}

function EntryModalForm({ onClose, editingEntry, quote, onSave }: Omit<EntryModalProps, 'open'>) {
  const today = new Date().toISOString().slice(0, 10);
  const initialBtc =
    editingEntry?.btcQty.toFixed(8) ||
    (quote.btcBrl > 0 ? (1000 / quote.btcBrl).toFixed(8) : '0.00000000');

  const [type, setType] = useState<BitcoinEntryType>(editingEntry?.type || 'compra');
  const [date, setDate] = useState(editingEntry?.date || today);
  const [brlTotal, setBrlTotal] = useState(editingEntry ? String(editingEntry.brlTotal) : '1000');
  const [unitPriceBrl, setUnitPriceBrl] = useState(
    String(editingEntry?.unitPriceBrl || quote.btcBrl)
  );
  const [btcQty, setBtcQty] = useState(initialBtc);
  const [unitMode, setUnitMode] = useState<'btc' | 'sats'>('btc');
  const [usdBrlAtDate, setUsdBrlAtDate] = useState(
    String(editingEntry?.usdBrlAtDate || quote.usdBrl)
  );
  const [venue, setVenue] = useState<TaxVenue>(
    editingEntry?.venue || (editingEntry?.source === 'carteira' ? 'br_self_p2p' : 'br_exchange')
  );
  const [platform, setPlatform] = useState(editingEntry?.platform || '');
  const [notes, setNotes] = useState(editingEntry?.notes || '');
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [histSourceNote, setHistSourceNote] = useState('');
  const [error, setError] = useState('');

  const recalcFromBrlAndPrice = (nextBrl: string, nextPrice: string) => {
    const brl = Number(nextBrl.replace(',', '.'));
    const price = Number(nextPrice.replace(',', '.'));
    if (Number.isFinite(brl) && brl > 0 && Number.isFinite(price) && price > 0) {
      setBtcQty((brl / price).toFixed(8));
    }
  };

  const recalcFromQty = (nextQtyStr: string, mode: 'btc' | 'sats') => {
    const raw = Number(nextQtyStr.replace(',', '.'));
    const price = Number(unitPriceBrl.replace(',', '.'));
    if (Number.isFinite(raw) && raw >= 0 && Number.isFinite(price) && price > 0) {
      const btc = mode === 'sats' ? raw / SATS_PER_BTC : raw;
      setBrlTotal((btc * price).toFixed(2));
    }
  };

  const handleFetchHistoricalQuote = async () => {
    setFetchingPrice(true);
    setError('');
    setHistSourceNote('');
    try {
      const res = await fetchBtcPriceForDate(date, quote);
      setUnitPriceBrl(String(res.btcBrl));
      setUsdBrlAtDate(String(res.usdBrl));
      setHistSourceNote(
        `USD/BRL na data: R$ ${res.usdBrl.toFixed(4).replace('.', ',')} (${res.usdBrlSource || 'PTAX BCB'})`
      );
      recalcFromBrlAndPrice(brlTotal, String(res.btcBrl));
    } catch {
      setError('Não foi possível consultar a cotação dessa data. Informe o preço manualmente.');
    } finally {
      setFetchingPrice(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const brl = Number(brlTotal.replace(',', '.'));
    const price = Number(unitPriceBrl.replace(',', '.'));
    const rawQty = Number(btcQty.replace(',', '.'));
    const btc = unitMode === 'sats' ? rawQty / SATS_PER_BTC : rawQty;
    const fx = Number(usdBrlAtDate.replace(',', '.')) || quote.usdBrl || 5.75;

    if (!date) {
      setError('Informe a data do lançamento.');
      return;
    }
    if (!Number.isFinite(brl) || brl <= 0) {
      setError('Informe um valor em reais maior que zero.');
      return;
    }
    if (!Number.isFinite(btc) || btc <= 0) {
      setError('Informe uma quantidade em Bitcoin ou sats maior que zero.');
      return;
    }

    const effectivePriceBrl = Number.isFinite(price) && price > 0 ? price : brl / btc;
    const effectivePriceUsd = fx > 0 ? effectivePriceBrl / fx : 0;

    onSave(
      {
        date,
        type,
        brlTotal: Number(brl.toFixed(2)),
        btcQty: Number(btc.toFixed(8)),
        unitPriceBrl: Math.round(effectivePriceBrl),
        unitPriceUsd: Math.round(effectivePriceUsd),
        usdBrlAtDate: fx,
        source: editingEntry?.source || 'manual',
        venue,
        platform: platform.trim() || undefined,
        notes: notes.trim() || undefined,
        txid: editingEntry?.txid,
        walletId: editingEntry?.walletId,
      },
      editingEntry?.id
    );
    onClose();
  };

  const displayQty =
    unitMode === 'sats'
      ? String(Math.round((Number(btcQty.replace(',', '.')) || 0) * SATS_PER_BTC))
      : btcQty;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.06]">
        <button
          type="button"
          onClick={() => setType('compra')}
          className={`py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            type === 'compra'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Compra (Aporte)
        </button>
        <button
          type="button"
          onClick={() => setType('venda')}
          className={`py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            type === 'venda'
              ? 'bg-rose-500 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Venda (Alienação)
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Data da operação
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
            required
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Preço do BTC na data (R$)
            </label>
            <button
              type="button"
              onClick={handleFetchHistoricalQuote}
              disabled={fetchingPrice}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#f59e0b] hover:underline cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${fetchingPrice ? 'animate-spin' : ''}`} />
              Buscar do dia
            </button>
          </div>
          <input
            type="number"
            step="any"
            min="1"
            value={unitPriceBrl}
            onChange={(e) => {
              setUnitPriceBrl(e.target.value);
              recalcFromBrlAndPrice(brlTotal, e.target.value);
            }}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
            required
          />
          {histSourceNote && (
            <p className="mt-1 text-[11px] font-mono-tabular text-emerald-600 dark:text-emerald-400">
              {histSourceNote}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Valor total (R$)
          </label>
          <input
            type="number"
            step="any"
            min="0.01"
            value={brlTotal}
            onChange={(e) => {
              setBrlTotal(e.target.value);
              recalcFromBrlAndPrice(e.target.value, unitPriceBrl);
            }}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
            required
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Quantidade ({unitMode === 'btc' ? 'BTC' : 'sats'})
            </label>
            <button
              type="button"
              onClick={() => setUnitMode(unitMode === 'btc' ? 'sats' : 'btc')}
              className="text-[11px] font-medium text-[#f59e0b] hover:underline cursor-pointer"
            >
              Alternar para {unitMode === 'btc' ? 'sats' : 'BTC'}
            </button>
          </div>
          <input
            type="number"
            step={unitMode === 'btc' ? '0.00000001' : '1'}
            min="0"
            value={displayQty}
            onChange={(e) => {
              const v = e.target.value;
              if (unitMode === 'sats') {
                const btcVal = (Number(v.replace(',', '.')) || 0) / SATS_PER_BTC;
                setBtcQty(btcVal.toFixed(8));
                recalcFromQty(v, 'sats');
              } else {
                setBtcQty(v);
                recalcFromQty(v, 'btc');
              }
            }}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
            required
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
          Ambiente fiscal da operação (Brasil / DeCripto)
        </label>
        <select
          value={venue}
          onChange={(e) => setVenue(e.target.value as TaxVenue)}
          className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
        >
          <option value="br_exchange">
            Corretora Nacional (BR) — isenção R$ 35 mil/mês, corretora envia DeCripto
          </option>
          <option value="br_self_p2p">
            Autocustódia / P2P (BR) — soma na DeCripto mensal, isenção R$ 35 mil na venda
          </option>
          <option value="foreign_exchange">
            Corretora no Exterior — soma na DeCripto mensal, 15% anual (Lei 14.754)
          </option>
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Corretora / Origem (opcional)
          </label>
          <input
            type="text"
            placeholder="Ex.: Mercado Bitcoin, Bipa, P2P"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
            Observações (opcional)
          </label>
          <input
            type="text"
            placeholder="Ex.: Aporte mensal ou compra na queda"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#f59e0b]"
          />
        </div>
      </div>

      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-2">
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit">{editingEntry ? 'Salvar alterações' : 'Salvar lançamento'}</Button>
      </div>
    </form>
  );
}

export function EntryModal({ open, onClose, editingEntry, quote, onSave }: EntryModalProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingEntry ? 'Editar lançamento' : 'Novo lançamento em Bitcoin'}
      description="Registre uma compra ou venda com enquadramento fiscal brasileiro (DeCripto / DARF 4600)."
      maxWidthClass="max-w-lg"
    >
      {open && (
        <EntryModalForm
          key={editingEntry?.id || 'new-entry'}
          onClose={onClose}
          editingEntry={editingEntry}
          quote={quote}
          onSave={onSave}
        />
      )}
    </Dialog>
  );
}
