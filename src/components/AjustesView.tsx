import React, { useRef, useState } from 'react';
import * as Switch from '@radix-ui/react-switch';
import { Download, HardDrive, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { StackrSettings, StackrWorkspaceState } from '../types/bitcoin';
import { exportWorkspaceJsonFile, parseWorkspaceJsonFile } from '../utils/stackrStorage';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Dialog } from './ui/Dialog';

interface AjustesViewProps {
  workspace: StackrWorkspaceState;
  onUpdateSettings: (next: StackrSettings) => void;
  onRestoreWorkspace: (next: StackrWorkspaceState) => void;
  onClearAllData: () => void;
  onRestartTour: () => void;
}

export function AjustesView({
  workspace,
  onUpdateSettings,
  onRestoreWorkspace,
  onClearAllData,
  onRestartTour,
}: AjustesViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cdiInput, setCdiInput] = useState(String(workspace.settings.annualCdiPercent));
  const [athInput, setAthInput] = useState(
    workspace.settings.customAthBrl ? String(workspace.settings.customAthBrl) : ''
  );
  const [importError, setImportError] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const handleSaveParams = (e: React.FormEvent) => {
    e.preventDefault();
    const cdi = Math.max(0, Number(cdiInput.replace(',', '.')) || 11.25);
    const athVal = Number(athInput.replace(',', '.'));
    onUpdateSettings({
      ...workspace.settings,
      annualCdiPercent: Number(cdi.toFixed(2)),
      customAthBrl: Number.isFinite(athVal) && athVal > 0 ? Math.round(athVal) : null,
    });
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    setImportError('');
    try {
      const text = await file.text();
      const restored = parseWorkspaceJsonFile(text);
      onRestoreWorkspace(restored);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Arquivo JSON inválido.');
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <Card className="p-6 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5 text-emerald-500" />
          </div>
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Seus dados ficam apenas neste computador
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              O BitCofre salva seus lançamentos, carteiras conectadas, metas, baldes e cálculos
              fiscais localmente no navegador (<code className="font-mono">localStorage</code>) —
              nada é enviado para a nuvem. Exporte um backup em JSON sempre que quiser guardar uma
              cópia.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button onClick={() => exportWorkspaceJsonFile(workspace)}>
            <Download className="w-4 h-4" />
            Exportar backup (.json)
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => handleImportJson(e.target.files?.[0])}
          />
          <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload className="w-4 h-4" />
            Restaurar backup (.json)
          </Button>

          <Button variant="outline" onClick={onRestartTour}>
            <RotateCcw className="w-4 h-4" />
            Rever tour guiado
          </Button>
        </div>

        {importError && (
          <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
            {importError}
          </p>
        )}
      </Card>

      <Card className="p-6">
        <form onSubmit={handleSaveParams} className="space-y-4">
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Parâmetros de cálculo e alertas
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Taxa CDI de referência (% ao ano)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={cdiInput}
                onChange={(e) => setCdiInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm font-mono-tabular text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Máxima histórica manual em R$ (vazio = automática)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="Automática via CoinGecko"
                value={athInput}
                onChange={(e) => setAthInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0b101b] border border-slate-200 dark:border-white/[0.1] text-sm font-mono-tabular text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 flex-wrap gap-3">
            <label className="inline-flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <Switch.Root
                checked={workspace.settings.alertsEnabled}
                onCheckedChange={(checked) =>
                  onUpdateSettings({ ...workspace.settings, alertsEnabled: checked })
                }
                className="w-9 h-5 rounded-full relative transition-colors bg-slate-300 dark:bg-white/[0.15] data-[state=checked]:bg-[#f59e0b] cursor-pointer"
              >
                <Switch.Thumb className="block w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-150 translate-x-0.5 data-[state=checked]:translate-x-[18px]" />
              </Switch.Root>
              Ativar alertas de baldes e obrigações fiscais no sino
            </label>

            <Button type="submit" size="sm">
              Salvar parâmetros
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5 space-y-3 border-rose-500/20">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-rose-500" />
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
            Limpar dados locais
          </h3>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Apaga aportes, carteiras e movimentações deste navegador para começar do zero.
        </p>
        <Button size="sm" variant="destructive" onClick={() => setConfirmClearOpen(true)}>
          <Trash2 className="w-3.5 h-3.5" />
          Zerar todos os dados
        </Button>
      </Card>

      <Dialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Confirmar limpeza dos dados?"
        description="Esta ação apaga permanentemente os registros salvos neste navegador. Exporte um backup em JSON antes se quiser guardar o histórico."
        maxWidthClass="max-w-md"
      >
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="outline" onClick={() => setConfirmClearOpen(false)}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onClearAllData();
              setConfirmClearOpen(false);
            }}
          >
            Sim, zerar tudo
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
