import React, { useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { BitcoinEntry, MarketQuote } from '../types/bitcoin';
import { formatBrl, formatBtc, formatDateBr } from '../utils/bitcoinFormatters';
import { parseAportesCsv } from '../utils/stackrStorage';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  quote: MarketQuote;
  onConfirmImport: (entries: Omit<BitcoinEntry, 'id'>[]) => void;
}

export function CsvImportModal({ open, onClose, quote, onConfirmImport }: CsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Omit<BitcoinEntry, 'id'>[]>([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setFileName(file.name);
    try {
      const text = await file.text();
      const parsed = parseAportesCsv(text, quote);
      setPreview(parsed);
    } catch (err) {
      setPreview([]);
      setError(err instanceof Error ? err.message : 'Falha ao ler arquivo CSV.');
    }
  };

  const handleClose = () => {
    setPreview([]);
    setFileName('');
    setError('');
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Importar histórico em CSV"
      description="Traga de uma vez sua planilha antiga ou extrato de corretora. Aceita separador vírgula ou ponto-e-vírgula."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div
          onClick={() => fileInputRef.current?.click()}
          className="rounded-xl border-2 border-dashed border-slate-300 dark:border-white/[0.12] hover:border-[#f7931a] bg-slate-50 dark:bg-[#0d0f17] p-6 text-center cursor-pointer transition-colors"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <Upload className="w-7 h-7 mx-auto text-[#f7931a] mb-2" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            {fileName ? `Arquivo selecionado: ${fileName}` : 'Clique para escolher um arquivo .csv'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Colunas esperadas: Data, Tipo (Compra/Venda), Valor (BRL) e/ou Quantidade (BTC ou sats).
          </p>
        </div>

        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        {preview.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                {preview.length} lançamento(s) pronto(s) para importar
              </span>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/[0.08]">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 dark:bg-[#0d0f17] text-slate-500 dark:text-slate-400 sticky top-0">
                  <tr>
                    <th className="px-3 py-2">Data</th>
                    <th className="px-3 py-2">Tipo</th>
                    <th className="px-3 py-2 text-right">Valor</th>
                    <th className="px-3 py-2 text-right">BTC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                  {preview.slice(0, 50).map((item, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-mono-tabular">{formatDateBr(item.date)}</td>
                      <td className="px-3 py-2 capitalize">{item.type}</td>
                      <td className="px-3 py-2 text-right font-mono-tabular">
                        {formatBrl(item.brlTotal)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-tabular">
                        {formatBtc(item.btcQty)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="outline" onClick={handleClose}>
            Cancelar
          </Button>
          <Button
            disabled={preview.length === 0}
            onClick={() => {
              onConfirmImport(preview);
              handleClose();
            }}
          >
            Importar {preview.length > 0 ? `(${preview.length})` : ''}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
