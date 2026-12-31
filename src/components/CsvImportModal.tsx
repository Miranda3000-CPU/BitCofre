import React, { useMemo, useRef, useState } from 'react';
import { Check, FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { BitcoinEntry, MarketQuote, TaxVenue } from '../types/bitcoin';
import { formatBrl, formatBtc, formatDateBr } from '../utils/bitcoinFormatters';
import {
  FxProgress,
  GlobalCsvParseResult,
  markDuplicateEntries,
  parseGlobalExchangeCsv,
  resolveForeignCsvFxRates,
  stripImportMetadata,
} from '../utils/exchangeCsvParsers';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  quote: MarketQuote;
  existingEntries?: BitcoinEntry[];
  onConfirmImport: (entries: Omit<BitcoinEntry, 'id'>[]) => void;
}

const VENUE_LABELS: Record<TaxVenue, string> = {
  br_exchange: 'Corretora no Brasil',
  br_self_p2p: 'Autocustódia / P2P',
  foreign_exchange: 'Exterior · Lei 14.754',
};

function formatOriginalQuote(value: number, currency: string): string {
  if (currency === 'BRL') return '';
  const num = value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${num}`;
}

export function CsvImportModal({
  open,
  onClose,
  quote,
  existingEntries = [],
  onConfirmImport,
}: CsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [parsedResult, setParsedResult] = useState<GlobalCsvParseResult | null>(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [fxLoading, setFxLoading] = useState(false);
  const [fxProgress, setFxProgress] = useState<FxProgress | null>(null);
  const [venueOverride, setVenueOverride] = useState<TaxVenue | 'auto'>('auto');
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const resetState = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setParsedResult(null);
    setFileName('');
    setError('');
    setFxLoading(false);
    setFxProgress(null);
    setVenueOverride('auto');
    setSkipDuplicates(true);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError('');
    setFileName(file.name);
    setParsedResult(null);
    setVenueOverride('auto');
    setFxProgress(null);

    try {
      const text = await file.text();
      const initial = parseGlobalExchangeCsv(text, quote);
      const markedInitial = {
        ...initial,
        entries: markDuplicateEntries(initial.entries, existingEntries),
      };
      setParsedResult(markedInitial);

      if (initial.currenciesNeedingFx.length > 0) {
        setFxLoading(true);
        const converted = await resolveForeignCsvFxRates(
          initial,
          quote,
          (progress) => {
            if (!controller.signal.aborted) {
              setFxProgress(progress);
            }
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setParsedResult({
            ...converted,
            entries: markDuplicateEntries(converted.entries, existingEntries),
          });
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setParsedResult(null);
        setError(err instanceof Error ? err.message : 'Falha ao ler arquivo CSV.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setFxLoading(false);
      }
    }
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const duplicateCount = useMemo(
    () => parsedResult?.entries.filter((e) => e.isDuplicate).length || 0,
    [parsedResult]
  );

  const effectiveEntries = useMemo(() => {
    if (!parsedResult) return [];
    const base = skipDuplicates
      ? parsedResult.entries.filter((e) => !e.isDuplicate)
      : parsedResult.entries;
    if (venueOverride === 'auto') return base;
    return base.map((e) => ({ ...e, venue: venueOverride }));
  }, [parsedResult, skipDuplicates, venueOverride]);

  const activeVenueValue: TaxVenue =
    venueOverride !== 'auto'
      ? venueOverride
      : parsedResult?.isForeignExchange
        ? 'foreign_exchange'
        : parsedResult?.entries[0]?.venue || 'br_exchange';

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Importar histórico em CSV"
      description="Aceita planilhas do BitCofre e extratos exportados de corretoras globais com conversão histórica pela PTAX do Banco Central."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleFile(e.dataTransfer.files?.[0]);
          }}
          className="rounded-xl border-2 border-dashed border-slate-300 dark:border-white/[0.12] hover:border-[#f59e0b] bg-slate-50 dark:bg-[#0b101b] p-6 text-center cursor-pointer transition-colors"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,text/csv,text/tab-separated-values"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <Upload className="w-6 h-6 mx-auto text-[#f59e0b] mb-2" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            {fileName ? `Arquivo: ${fileName}` : 'Clique ou arraste um arquivo .csv'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            BitCofre · Binance (Trade, Order, Statement) · Coinbase · Kraken · Bybit · OKX · KuCoin
          </p>
        </div>

        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        {parsedResult && (
          <div className="space-y-3">
            {/* Detected metadata strip (unboxed, clean dot-separated typography) */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs border-b border-slate-200 dark:border-white/[0.08] pb-2.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-slate-300">
                <FileSpreadsheet className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="font-semibold text-slate-900 dark:text-white">
                  {parsedResult.exchangeLabel}
                </span>
                <span className="text-slate-400">·</span>
                <span className="font-mono-tabular">
                  {parsedResult.entries.length} operação(ões) de BTC
                </span>
                {parsedResult.skippedRows > 0 && (
                  <>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {parsedResult.skippedRows} linha(s) ignorada(s)
                    </span>
                  </>
                )}
                {parsedResult.currenciesNeedingFx.length > 0 && (
                  <>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Câmbio: {parsedResult.currenciesNeedingFx.join(', ')} → BRL
                    </span>
                  </>
                )}
              </div>

              {fxLoading && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#f59e0b]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {fxProgress
                    ? `Buscando PTAX de ${fxProgress.done}/${fxProgress.total} datas...`
                    : 'Consultando PTAX BCB...'}
                </span>
              )}
            </div>

            {parsedResult.warnings.length > 0 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 leading-relaxed">
                {parsedResult.warnings.join(' ')}
              </p>
            )}

            {/* Batch Tax Venue & Duplicate Filter */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span className="whitespace-nowrap">Ambiente fiscal:</span>
                <select
                  value={activeVenueValue}
                  onChange={(e) => setVenueOverride(e.target.value as TaxVenue)}
                  className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="foreign_exchange">{VENUE_LABELS.foreign_exchange}</option>
                  <option value="br_exchange">{VENUE_LABELS.br_exchange}</option>
                  <option value="br_self_p2p">{VENUE_LABELS.br_self_p2p}</option>
                </select>
              </label>

              {duplicateCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSkipDuplicates((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                      skipDuplicates
                        ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                        : 'border-slate-300 dark:border-white/20'
                    }`}
                  >
                    {skipDuplicates && <Check className="w-3 h-3" />}
                  </span>
                  Ignorar {duplicateCount} duplicata(s) já lançada(s)
                </button>
              )}
            </div>

            {/* Preview Table */}
            <div className="max-h-64 overflow-auto rounded-xl border border-slate-200 dark:border-white/[0.08]">
              <table className="w-full text-xs text-left min-w-[540px]">
                <thead className="bg-slate-100 dark:bg-[#0b101b] text-slate-500 dark:text-slate-400 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-medium">Data</th>
                    <th className="px-3 py-2 font-medium">Origem</th>
                    <th className="px-3 py-2 font-medium">Tipo</th>
                    <th className="px-3 py-2 font-medium text-right">Valor (R$)</th>
                    <th className="px-3 py-2 font-medium text-right">BTC</th>
                    <th className="px-3 py-2 font-medium text-right">Câmbio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                  {parsedResult.entries.slice(0, 80).map((item, idx) => {
                    const excluded = skipDuplicates && item.isDuplicate;
                    const origStr = formatOriginalQuote(item.quoteTotal, item.quoteCurrency);
                    return (
                      <tr
                        key={`${item.date}-${item.txid || idx}`}
                        className={excluded ? 'opacity-45 line-through' : ''}
                      >
                        <td className="px-3 py-2 font-mono-tabular whitespace-nowrap">
                          {formatDateBr(item.date)}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                          {item.platform || parsedResult.exchangeLabel}
                          {item.isDuplicate && (
                            <span className="ml-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                              duplicata
                            </span>
                          )}
                        </td>
                        <td
                          className={`px-3 py-2 capitalize font-medium ${
                            item.type === 'compra'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {item.type}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular whitespace-nowrap">
                          <div className="text-slate-900 dark:text-white">
                            {formatBrl(item.brlTotal)}
                          </div>
                          {origStr && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {origStr}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular whitespace-nowrap">
                          {formatBtc(item.btcQty)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular whitespace-nowrap text-slate-500 dark:text-slate-400">
                          {item.quoteCurrency === 'BRL' ? (
                            '—'
                          ) : (
                            <div>
                              <div>{item.usdBrlAtDate.toFixed(4).replace('.', ',')}</div>
                              <div className="text-[10px]">{item.fxSource || 'PTAX'}</div>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {parsedResult.entries.length > 80 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Exibindo as primeiras 80 de {parsedResult.entries.length} operações. Todas as{' '}
                {effectiveEntries.length} selecionadas serão importadas.
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="outline" onClick={handleClose}>
            Cancelar
          </Button>
          <Button
            disabled={effectiveEntries.length === 0 || fxLoading}
            onClick={() => {
              onConfirmImport(stripImportMetadata(effectiveEntries));
              handleClose();
            }}
          >
            {fxLoading
              ? 'Convertendo câmbio...'
              : `Confirmar importação ${effectiveEntries.length > 0 ? `(${effectiveEntries.length})` : ''}`}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
