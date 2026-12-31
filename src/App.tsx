import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Calculator,
  Check,
  CheckCheck,
  CircleDollarSign,
  Compass,
  Droplets,
  Eye,
  EyeOff,
  Home,
  Landmark,
  ListChecks,
  Menu,
  Settings,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { DEFAULT_WORKSPACE_STATE, SATS_PER_BTC } from './constants/bitcofreDefaults';
import {
  BitcoinEntry,
  BitcoinGoal,
  BitcoinWallet,
  BucketTier,
  DcaPlan,
  HistoricalCdiPoint,
  HistoricalPricePoint,
  MarketQuote,
  OnChainTxRecord,
  SellTranche,
  StackrSettings,
  StackrWorkspaceState,
} from './types/bitcoin';
import { countUnreadAlertsByKind, dismissAlertIds, getUnreadAlerts } from './utils/alerts';
import { EngineBackend, initGoWasmEngine, runBitcoinEngineWithBridge } from './utils/goWasmBridge';
import { formatBrlCompact } from './utils/bitcoinFormatters';
import {
  fetchBitcoinHistoricalChart,
  fetchBitcoinIntradayChart,
  fetchBtcPriceForDate,
  fetchHistoricalCdiSeries,
  fetchLiveBitcoinQuote,
} from './utils/bitcoinPriceService';
import { classifyBitcoinDescriptor, syncBitcoinWalletOnChain } from './utils/bitcoinWallet';
import {
  loadPrivacyMode,
  loadPrivacyModeAsync,
  loadStoredQuote,
  loadStoredQuoteAsync,
  loadWorkspaceState,
  loadWorkspaceStateAsync,
  savePrivacyMode,
  saveStoredQuote,
  saveWorkspaceState,
} from './utils/stackrStorage';
import { STORAGE_TOUR_SEEN_KEY, TAB_FIRST_STEP_INDEX, TourTab } from './constants/tourSteps';
import { BitCofreTour } from './components/BitCofreTour';
import { AjustesView } from './components/AjustesView';
import { AportesView } from './components/AportesView';
import { CarteirasView } from './components/CarteirasView';
import { ColchaoBaldesView } from './components/ColchaoBaldesView';
import { ConnectWalletModal } from './components/ConnectWalletModal';
import { CsvImportModal } from './components/CsvImportModal';
import { EntryModal } from './components/EntryModal';
import { FiscalBrazilView } from './components/FiscalBrazilView';
import { MetasView } from './components/MetasView';
import { NumerosView } from './components/NumerosView';
import { PainelView } from './components/PainelView';
import { PlanoRealizacaoView } from './components/PlanoRealizacaoView';
import { SimuladorDcaView } from './components/SimuladorDcaView';
import { PlanModal } from './components/PlanModal';
import { ThemeSwitch } from './components/ThemeSwitch';

export type BitCofreTab =
  | 'painel'
  | 'entries'
  | 'wallets'
  | 'buckets'
  | 'realization'
  | 'simulator'
  | 'numbers'
  | 'goals'
  | 'fiscal'
  | 'settings';

interface ToastItem {
  id: string;
  title: string;
  tone: 'success' | 'error' | 'info';
}

const NAV_ITEMS: Array<{
  id: BitCofreTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'painel', label: 'Painel', icon: Home },
  { id: 'entries', label: 'Aportes', icon: ListChecks },
  { id: 'wallets', label: 'Carteiras', icon: Wallet },
  { id: 'buckets', label: 'Colchão e baldes', icon: Droplets },
  { id: 'realization', label: 'Plano de realização', icon: CircleDollarSign },
  { id: 'simulator', label: 'Simulador DCA', icon: Calculator },
  { id: 'numbers', label: 'Números', icon: BarChart3 },
  { id: 'goals', label: 'Metas', icon: Target },
  { id: 'fiscal', label: 'IR & DARF / DeCripto', icon: Landmark },
  { id: 'settings', label: 'Ajustes', icon: Settings },
];

const TAB_TITLES: Record<BitCofreTab, string> = {
  painel: 'Painel',
  entries: 'Aportes',
  wallets: 'Carteiras',
  buckets: 'Colchão e baldes',
  realization: 'Plano de realização',
  simulator: 'Simulador DCA',
  numbers: 'Números',
  goals: 'Metas',
  fiscal: 'IR Anual, DARF 4600 & DeCripto',
  settings: 'Ajustes',
};

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function App() {
  const [workspace, setWorkspace] = useState<StackrWorkspaceState>(() => loadWorkspaceState());
  const [quote, setQuote] = useState<MarketQuote>(() => loadStoredQuote());
  const [history, setHistory] = useState<HistoricalPricePoint[]>([]);
  const [intradayHistory, setIntradayHistory] = useState<HistoricalPricePoint[]>([]);
  const [cdiHistory, setCdiHistory] = useState<HistoricalCdiPoint[]>([]);
  const [activeTab, setActiveTab] = useState<BitCofreTab>('painel');
  const [hideValues, setHideValues] = useState<boolean>(() => loadPrivacyMode());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [isRefreshingQuote, setIsRefreshingQuote] = useState(false);
  const [syncingWalletIds, setSyncingWalletIds] = useState<Record<string, boolean>>({});
  const [isImportingPending, setIsImportingPending] = useState(false);
  const [storageHydrated, setStorageHydrated] = useState(false);
  const [engineBackend, setEngineBackend] = useState<EngineBackend>('ts-fallback');
  const [tourRun, setTourRun] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);

  // Modals
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<BitcoinEntry | null>(null);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<BitcoinWallet | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const alertsRef = useRef<HTMLDivElement>(null);

  const stopTour = useCallback(() => {
    setTourRun(false);
  }, []);

  const startTour = useCallback(() => {
    setAlertsOpen(false);
    setActiveTab('painel');
    const desktop = window.matchMedia('(min-width: 1024px)').matches;
    setMobileMenuOpen(!desktop);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setTourStepIndex(0);
        setTourRun(true);
      });
    });
  }, []);

  const jumpToTourTab = useCallback((tab: TourTab) => {
    const nextIdx = TAB_FIRST_STEP_INDEX[tab];
    if (typeof nextIdx !== 'number' || nextIdx < 0) return;
    setMobileMenuOpen(false);
    setActiveTab(tab);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setTourStepIndex(nextIdx);
      });
    });
  }, []);

  const pushToast = useCallback((title: string, tone: ToastItem['tone'] = 'info') => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-2), { id, title, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Hidratação do IndexedDB (com migração do localStorage): até concluir,
  // nada é gravado, para o estado inicial não sobrescrever o banco.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [storedWorkspace, storedPrivacy, storedQuote] = await Promise.all([
        loadWorkspaceStateAsync(),
        loadPrivacyModeAsync(),
        loadStoredQuoteAsync(),
      ]);
      if (cancelled) return;
      setWorkspace(storedWorkspace);
      setHideValues(storedPrivacy);
      setQuote((prev) => (storedQuote.updatedAt >= prev.updatedAt ? storedQuote : prev));
      setStorageHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!storageHydrated) return;
    saveWorkspaceState(workspace);
  }, [workspace, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    savePrivacyMode(hideValues);
  }, [hideValues, storageHydrated]);

  useEffect(() => {
    if (!alertsOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [alertsOpen]);

  const applySyncedRatesToSettings = useCallback((nextQuote: MarketQuote) => {
    if (typeof nextQuote.cdiAnnualPercent !== 'number' || nextQuote.cdiAnnualPercent <= 0) {
      return;
    }
    setWorkspace((prev) => {
      if (prev.settings.autoSyncCdi === false) return prev;
      const nextSource = nextQuote.cdiSource || prev.settings.cdiSourceLabel || 'BCB / BrasilAPI';
      if (
        prev.settings.annualCdiPercent === nextQuote.cdiAnnualPercent &&
        prev.settings.cdiSourceLabel === nextSource
      ) {
        return prev;
      }
      return {
        ...prev,
        settings: {
          ...prev.settings,
          annualCdiPercent: nextQuote.cdiAnnualPercent!,
          cdiSourceLabel: nextSource,
        },
      };
    });
  }, []);

  const refreshQuote = useCallback(
    async (silent = false) => {
      setIsRefreshingQuote(true);
      try {
        const nextQuote = await fetchLiveBitcoinQuote(quote);
        setQuote(nextQuote);
        saveStoredQuote(nextQuote);
        applySyncedRatesToSettings(nextQuote);
        if (!silent) {
          pushToast(
            `Cotações sincronizadas: BTC ${formatBrlCompact(nextQuote.btcBrl)} · USD ${nextQuote.usdBrl.toFixed(2).replace('.', ',')}`,
            'success'
          );
        }
      } catch (err) {
        if (!silent) {
          pushToast(
            err instanceof Error ? err.message : 'Erro ao atualizar cotação do Bitcoin.',
            'error'
          );
        }
      } finally {
        setIsRefreshingQuote(false);
      }
    },
    [quote, pushToast, applySyncedRatesToSettings]
  );

  useEffect(() => {
    let active = true;
    fetchLiveBitcoinQuote(quote)
      .then((nextQuote) => {
        if (!active) return;
        setQuote(nextQuote);
        saveStoredQuote(nextQuote);
        applySyncedRatesToSettings(nextQuote);
      })
      .catch(() => {
        // fallback quote already loaded
      });
    fetchBitcoinHistoricalChart(quote).then((pts) => {
      if (active && pts.length > 0) setHistory(pts);
    });
    fetchBitcoinIntradayChart(quote).then((pts) => {
      if (active && pts.length > 0) setIntradayHistory(pts);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Carregamento assíncrono não bloqueante do motor Go WebAssembly (fallback transparente em TS)
  useEffect(() => {
    let active = true;
    void initGoWasmEngine().then((backend) => {
      if (active && backend === 'go-wasm') {
        setEngineBackend('go-wasm');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const earliestEntryDate = useMemo(() => {
    if (workspace.entries.length === 0) return null;
    let earliest = workspace.entries[0].date.slice(0, 10);
    for (const entry of workspace.entries) {
      const d = entry.date.slice(0, 10);
      if (d && d < earliest) earliest = d;
    }
    return earliest;
  }, [workspace.entries]);

  useEffect(() => {
    if (!earliestEntryDate) {
      return;
    }
    let active = true;
    fetchHistoricalCdiSeries(earliestEntryDate)
      .then((pts) => {
        if (active && pts.length > 0) {
          setCdiHistory(pts);
        }
      })
      .catch(() => {
        // fallback to annualCdiPercent when offline
      });
    return () => {
      active = false;
    };
  }, [earliestEntryDate]);

  useEffect(() => {
    let timerId: number | undefined;
    try {
      const seen = localStorage.getItem(STORAGE_TOUR_SEEN_KEY);
      if (!seen) {
        timerId = window.setTimeout(() => {
          startTour();
        }, 120);
      }
    } catch {
      // ignore
    }
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [startTour]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const handleResize = () => {
      if (media.matches) setMobileMenuOpen(false);
    };
    media.addEventListener('change', handleResize);
    return () => media.removeEventListener('change', handleResize);
  }, []);

  const hasAnyModalOpen = entryModalOpen || planModalOpen || csvModalOpen || walletModalOpen;
  const effectiveTourRun = tourRun && !hasAnyModalOpen;

  const enginePayload = useMemo(() => {
    const baseParams = {
      entries: workspace.entries,
      quote,
      history,
      cdiHistory: earliestEntryDate ? cdiHistory : [],
      wallets: workspace.wallets,
      cushionMovements: workspace.cushionMovements,
      buckets: workspace.buckets,
      settings: workspace.settings,
      sellTranches: workspace.sellTranches,
      dcaPlan: workspace.dcaPlan,
    };
    return runBitcoinEngineWithBridge(baseParams, engineBackend);
  }, [workspace, quote, history, earliestEntryDate, cdiHistory, engineBackend]);

  const engine = enginePayload.result;

  const unreadAlerts = useMemo(
    () => getUnreadAlerts(engine.activeAlerts, workspace.settings.dismissedAlertIds),
    [engine.activeAlerts, workspace.settings.dismissedAlertIds]
  );

  const primaryGoal = useMemo(
    () => workspace.goals.find((g) => g.isPrimary) || workspace.goals[0],
    [workspace.goals]
  );

  const handleSaveEntry = (payload: Omit<BitcoinEntry, 'id'>, existingId?: string) => {
    setWorkspace((prev) => {
      if (existingId) {
        return {
          ...prev,
          entries: prev.entries.map((item) =>
            item.id === existingId ? { ...payload, id: existingId } : item
          ),
        };
      }
      return {
        ...prev,
        entries: [{ ...payload, id: makeId('entry') }, ...prev.entries],
      };
    });
    pushToast(existingId ? 'Lançamento atualizado.' : 'Lançamento registrado!', 'success');
  };

  const handleDeleteEntry = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.id !== id),
    }));
    pushToast('Lançamento removido.', 'info');
  };

  const handleConfirmCsvImport = (imported: Omit<BitcoinEntry, 'id'>[]) => {
    setWorkspace((prev) => ({
      ...prev,
      entries: [...imported.map((item) => ({ ...item, id: makeId('csv') })), ...prev.entries],
    }));
    pushToast(`${imported.length} aporte(s) importado(s) do CSV.`, 'success');
  };

  const handleSavePlan = (nextPlan: DcaPlan) => {
    setWorkspace((prev) => ({ ...prev, dcaPlan: nextPlan }));
    pushToast('Plano mensal atualizado.', 'success');
  };

  const handleExecuteMonthlyPlanNow = () => {
    const today = new Date().toISOString().slice(0, 10);
    const btcBrl = (workspace.dcaPlan.monthlyBrl * workspace.dcaPlan.btcPercent) / 100;
    const cushionBrl = (workspace.dcaPlan.monthlyBrl * workspace.dcaPlan.cushionPercent) / 100;
    const btcQty = quote.btcBrl > 0 ? Number((btcBrl / quote.btcBrl).toFixed(8)) : 0;

    setWorkspace((prev) => {
      const nextEntries =
        btcBrl > 0 && btcQty > 0
          ? [
              {
                id: makeId('dca'),
                date: today,
                type: 'compra' as const,
                brlTotal: Number(btcBrl.toFixed(2)),
                btcQty,
                unitPriceBrl: quote.btcBrl,
                unitPriceUsd: quote.btcUsd,
                usdBrlAtDate: quote.usdBrl,
                source: 'manual' as const,
                venue: 'br_exchange' as const,
                notes: 'Aporte mensal do plano DCA',
              },
              ...prev.entries,
            ]
          : prev.entries;

      const nextCushion =
        cushionBrl > 0
          ? [
              {
                id: makeId('cush'),
                date: today,
                kind: 'deposito' as const,
                amountBrl: Number(cushionBrl.toFixed(2)),
                notes: 'Fatia mensal do plano DCA',
              },
              ...prev.cushionMovements,
            ]
          : prev.cushionMovements;

      return {
        ...prev,
        entries: nextEntries,
        cushionMovements: nextCushion,
      };
    });
    pushToast('Plano mensal registrado em Aportes e Colchão!', 'success');
  };

  const runSyncForWallet = useCallback(
    async (wallet: BitcoinWallet) => {
      setSyncingWalletIds((prev) => ({ ...prev, [wallet.id]: true }));
      try {
        const result = await syncBitcoinWalletOnChain(wallet);
        setWorkspace((prev) => ({
          ...prev,
          wallets: prev.wallets.map((w) =>
            w.id === wallet.id
              ? {
                  ...w,
                  balanceSats: result.balanceSats,
                  usedAddressesCount: result.usedAddressesCount,
                  txs: result.txs,
                  lastSyncedAt: new Date().toISOString(),
                  syncError: undefined,
                }
              : w
          ),
        }));
        pushToast(`Carteira "${wallet.label}" sincronizada.`, 'success');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Não foi possível consultar a carteira no Mempool/Blockstream.';
        setWorkspace((prev) => ({
          ...prev,
          wallets: prev.wallets.map((w) => (w.id === wallet.id ? { ...w, syncError: msg } : w)),
        }));
        pushToast(msg, 'error');
      } finally {
        setSyncingWalletIds((prev) => ({ ...prev, [wallet.id]: false }));
      }
    },
    [pushToast]
  );

  const handleSaveWallet = async (payload: {
    id?: string;
    label: string;
    walletModel: string;
    descriptor: string;
  }) => {
    const parsed = classifyBitcoinDescriptor(payload.descriptor);
    if (payload.id) {
      const updatedWallet: BitcoinWallet = {
        ...(workspace.wallets.find((w) => w.id === payload.id) || {
          id: payload.id,
          balanceSats: 0,
          usedAddressesCount: 0,
          txs: [],
        }),
        label: payload.label,
        walletModel: payload.walletModel,
        descriptor: parsed.clean,
        kind: parsed.kind,
        scriptLabel: parsed.scriptLabel,
      };
      setWorkspace((prev) => ({
        ...prev,
        wallets: prev.wallets.map((w) => (w.id === payload.id ? updatedWallet : w)),
      }));
      await runSyncForWallet(updatedWallet);
      return;
    }

    const newWallet: BitcoinWallet = {
      id: makeId('wallet'),
      label: payload.label,
      walletModel: payload.walletModel,
      descriptor: parsed.clean,
      kind: parsed.kind,
      scriptLabel: parsed.scriptLabel,
      balanceSats: 0,
      usedAddressesCount: 0,
      txs: [],
    };
    setWorkspace((prev) => ({
      ...prev,
      wallets: [newWallet, ...prev.wallets],
    }));
    await runSyncForWallet(newWallet);
  };

  const handleDeleteWallet = (walletId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      wallets: prev.wallets.filter((w) => w.id !== walletId),
    }));
    pushToast('Carteira desconectada.', 'info');
  };

  const handleSyncAllWallets = async () => {
    for (const w of workspace.wallets) {
      await runSyncForWallet(w);
    }
  };

  const handleBringMissingReceives = async (walletId: string, missingTxs: OnChainTxRecord[]) => {
    if (missingTxs.length === 0) return;
    setIsImportingPending(true);
    try {
      const existingIds = new Set(
        workspace.entries.map((e) => (e.txid || '').trim().toLowerCase()).filter(Boolean)
      );
      const walletObj = workspace.wallets.find((w) => w.id === walletId);
      const created: BitcoinEntry[] = [];

      for (const tx of missingTxs) {
        if (existingIds.has(tx.txid.toLowerCase())) continue;
        const histQuote = await fetchBtcPriceForDate(tx.date, quote);
        const btcQty = Number((tx.netSats / SATS_PER_BTC).toFixed(8));
        const brlTotal = Number((btcQty * histQuote.btcBrl).toFixed(2));
        created.push({
          id: makeId('chain'),
          date: tx.date,
          type: 'compra',
          brlTotal,
          btcQty,
          unitPriceBrl: histQuote.btcBrl,
          unitPriceUsd: histQuote.btcUsd,
          usdBrlAtDate: histQuote.usdBrl,
          source: 'carteira',
          venue: 'br_self_p2p',
          platform: walletObj?.label || 'Carteira Bitcoin',
          notes: `Recebimento on-chain (${tx.txid.slice(0, 8)}...)`,
          txid: tx.txid,
          walletId,
        });
      }

      if (created.length > 0) {
        setWorkspace((prev) => ({
          ...prev,
          entries: [...created, ...prev.entries],
        }));
        pushToast(
          `${created.length} recebimento(s) incorporado(s) em Aportes com cotação do dia!`,
          'success'
        );
      }
    } finally {
      setIsImportingPending(false);
    }
  };

  const handleAddCushionMovement = (
    kind: 'deposito' | 'retirada',
    amountBrl: number,
    notes?: string
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      cushionMovements: [
        {
          id: makeId('cush'),
          date: new Date().toISOString().slice(0, 10),
          kind,
          amountBrl: Number(amountBrl.toFixed(2)),
          notes,
        },
        ...prev.cushionMovements,
      ],
    }));
    pushToast(
      kind === 'deposito' ? 'Depósito adicionado ao colchão.' : 'Retirada registrada no colchão.',
      'success'
    );
  };

  const handleUpdateBuckets = (nextBuckets: BucketTier[]) => {
    setWorkspace((prev) => ({ ...prev, buckets: nextBuckets }));
    pushToast('Faixas dos baldes atualizadas.', 'success');
  };

  const handleUpdateTranches = (nextTranches: SellTranche[]) => {
    setWorkspace((prev) => ({ ...prev, sellTranches: nextTranches }));
  };

  const handleExecuteBucketBuy = (bucket: BucketTier, amountBrl: number) => {
    if (amountBrl <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const btcQty = quote.btcBrl > 0 ? Number((amountBrl / quote.btcBrl).toFixed(8)) : 0;
    if (btcQty <= 0) return;

    setWorkspace((prev) => ({
      ...prev,
      entries: [
        {
          id: makeId('bucket'),
          date: today,
          type: 'compra',
          brlTotal: Number(amountBrl.toFixed(2)),
          btcQty,
          unitPriceBrl: quote.btcBrl,
          unitPriceUsd: quote.btcUsd,
          usdBrlAtDate: quote.usdBrl,
          source: 'manual',
          venue: 'br_exchange',
          notes: `Execução ${bucket.label} (-${bucket.drawdownPercent}%)`,
        },
        ...prev.entries,
      ],
      cushionMovements: [
        {
          id: makeId('cush'),
          date: today,
          kind: 'uso_balde',
          amountBrl: Number(amountBrl.toFixed(2)),
          bucketId: bucket.id,
          notes: `Compra ${bucket.label}`,
        },
        ...prev.cushionMovements,
      ],
      buckets: prev.buckets.map((b) => (b.id === bucket.id ? { ...b, executedAt: today } : b)),
    }));
    pushToast(`${bucket.label} executado e lançado em Aportes!`, 'success');
  };

  const handleSaveGoal = (goal: Omit<BitcoinGoal, 'id'>, existingId?: string) => {
    setWorkspace((prev) => {
      if (existingId) {
        return {
          ...prev,
          goals: prev.goals.map((g) => (g.id === existingId ? { ...goal, id: existingId } : g)),
        };
      }
      return {
        ...prev,
        goals: [...prev.goals, { ...goal, id: makeId('goal') }],
      };
    });
    pushToast(existingId ? 'Meta atualizada.' : 'Nova meta criada!', 'success');
  };

  const handleSetPrimaryGoal = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => ({ ...g, isPrimary: g.id === id })),
    }));
    pushToast('Meta principal alterada.', 'success');
  };

  const handleDeleteGoal = (id: string) => {
    setWorkspace((prev) => {
      const remaining = prev.goals.filter((g) => g.id !== id);
      if (remaining.length > 0 && !remaining.some((g) => g.isPrimary)) {
        remaining[0] = { ...remaining[0], isPrimary: true };
      }
      return { ...prev, goals: remaining };
    });
  };

  const handleUpdateSettings = (nextSettings: StackrSettings) => {
    setWorkspace((prev) => ({ ...prev, settings: nextSettings }));
    pushToast('Parâmetros salvos.', 'success');
  };

  const handleRestoreWorkspace = (restored: StackrWorkspaceState) => {
    setWorkspace(restored);
    pushToast('Backup restaurado com sucesso!', 'success');
  };

  const handleClearAllData = () => {
    setWorkspace(DEFAULT_WORKSPACE_STATE);
    pushToast('Todos os dados locais foram limpos.', 'info');
  };

  const handleDismissAlert = useCallback(
    (alertId: string) => {
      setWorkspace((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          dismissedAlertIds: dismissAlertIds(prev.settings.dismissedAlertIds, [alertId]),
        },
      }));
      pushToast('Notificação marcada como lida.', 'info');
    },
    [pushToast]
  );

  const handleDismissAllAlerts = useCallback(() => {
    const ids = unreadAlerts.map((a) => a.id);
    if (ids.length === 0) return;
    setWorkspace((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        dismissedAlertIds: dismissAlertIds(prev.settings.dismissedAlertIds, ids),
      },
    }));
    setAlertsOpen(false);
    pushToast('Notificações marcadas como lidas.', 'info');
  }, [unreadAlerts, pushToast]);

  const unreadBucketAlertsCount = countUnreadAlertsByKind(unreadAlerts, 'bucket');
  const unreadRealizationAlertsCount = countUnreadAlertsByKind(unreadAlerts, 'realization');
  const fiscalAlertsCount = countUnreadAlertsByKind(unreadAlerts, 'fiscal');

  const renderNavContent = (variant: 'desktop' | 'mobile') => (
    <div className="flex flex-col h-full justify-between px-3 py-5">
      <div className="space-y-6">
        {/* Brand Logo */}
        <div className="flex items-center gap-3 px-2">
          <img
            src="/assets/bitcofre-logo.svg"
            alt="BitCofre Logo"
            className="w-10 h-10 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-white/15 shrink-0"
          />
          <div>
            <p className="font-display font-bold text-base leading-tight text-slate-900 dark:text-white">
              BitCofre
            </p>
            <p className="text-[10px] font-semibold tracking-[0.14em] uppercase text-emerald-600 dark:text-emerald-400">
              Bitcoin &amp; Fisco BR
            </p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav
          data-tour={variant === 'desktop' ? 'desktop-sidebar-nav' : 'mobile-drawer-nav'}
          className="space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const badgeCount =
              item.id === 'buckets'
                ? unreadBucketAlertsCount
                : item.id === 'realization'
                  ? unreadRealizationAlertsCount
                  : item.id === 'fiscal'
                    ? fiscalAlertsCount
                    : 0;
            return (
              <button
                key={item.id}
                type="button"
                data-tour-tab={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                  if (tourRun && item.id !== 'realization' && item.id !== 'simulator') {
                    jumpToTourTab(item.id);
                  }
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-slate-100 dark:bg-[#162033] text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 ${
                      isActive ? 'text-[#f59e0b]' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  {item.label}
                </span>

                {badgeCount > 0 && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#f59e0b] text-slate-950 text-[11px] font-bold flex items-center justify-center font-mono-tabular">
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Privacy Box */}
      <button
        type="button"
        onClick={() => {
          setActiveTab('settings');
          setMobileMenuOpen(false);
          if (tourRun) {
            jumpToTourTab('settings');
          }
        }}
        className="text-left rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#101726] p-3.5 hover:border-[#f59e0b]/40 transition-colors cursor-pointer"
      >
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          Privado por padrão.
        </p>
        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 mt-1">
          Seus dados ficam salvos localmente no seu dispositivo. Exporte em Ajustes.
        </p>
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f6f8fb] dark:bg-[#080c14] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 border-r border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0b101b] sticky top-0 h-screen no-print">
        {renderNavContent('desktop')}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="bitcofre-mobile-drawer fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] h-full bg-white dark:bg-[#0b101b] border-r border-slate-200 dark:border-white/[0.08] z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Fechar menu"
              className="absolute top-4 right-3 p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
            {renderNavContent('mobile')}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header Bar */}
        <header className="h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-white/[0.06] bg-[#f6f8fb]/90 dark:bg-[#080c14]/90 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-tour="mobile-nav-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegação"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display font-bold text-base sm:text-xl text-slate-900 dark:text-white truncate">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div data-tour="header-tools" className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => void refreshQuote(false)}
              title="Atualizar cotação ao vivo"
              className="hidden sm:inline-flex items-center gap-2 h-9 px-3 rounded-lg bg-white dark:bg-[#111928] border border-slate-200 dark:border-white/[0.08] text-xs font-mono-tabular text-slate-700 dark:text-slate-200 hover:border-[#f59e0b]/50 transition-colors cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-slate-500 dark:text-slate-400">BTC</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatBrlCompact(quote.btcBrl)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setHideValues((v) => !v)}
              title={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white dark:bg-[#111928] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {hideValues ? (
                <EyeOff className="w-4 h-4 text-[#f59e0b]" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>

            <ThemeSwitch />

            <div ref={alertsRef} className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((o) => !o)}
                title="Alertas e notificações"
                aria-label="Alertas e notificações"
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white dark:bg-[#111928] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadAlerts.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-4.5 h-4.5 px-1 rounded-full bg-[#f59e0b] text-slate-950 text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                    {unreadAlerts.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-white/[0.1] shadow-2xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                        Alertas do BitCofre
                      </p>
                      <span className="text-[11px] font-mono-tabular text-slate-500">
                        · {unreadAlerts.length}
                      </span>
                    </div>
                    {unreadAlerts.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDismissAllAlerts}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#f59e0b] hover:underline shrink-0 cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Marcar todas como lidas
                      </button>
                    )}
                  </div>

                  {unreadAlerts.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                      Nenhum balde liberado, recebimento pendente ou obrigação fiscal não lida no
                      momento.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {unreadAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#0b101b] hover:bg-slate-100 dark:hover:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.06] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              handleDismissAlert(alert.id);
                              setActiveTab(alert.actionTab);
                              setAlertsOpen(false);
                            }}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {alert.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                              {alert.description}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDismissAlert(alert.id)}
                            title="Marcar como lida"
                            aria-label={`Marcar "${alert.title}" como lida`}
                            className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={startTour}
              title="Iniciar tour guiado"
              aria-label="Iniciar tour guiado"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white dark:bg-[#111928] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-[#f59e0b] transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Active View Body */}
        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1320px] w-full mx-auto">
          {activeTab === 'painel' && (
            <PainelView
              engine={engine}
              quote={quote}
              history={history}
              intradayHistory={intradayHistory}
              entries={workspace.entries}
              settings={workspace.settings}
              primaryGoal={primaryGoal}
              hideValues={hideValues}
              isRefreshingQuote={isRefreshingQuote}
              onRefreshQuote={() => void refreshQuote(false)}
              onOpenNewEntry={() => {
                setEditingEntry(null);
                setEntryModalOpen(true);
              }}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'entries' && (
            <section data-tour="view-entries">
              <AportesView
                entries={workspace.entries}
                dcaPlan={workspace.dcaPlan}
                quote={quote}
                hideValues={hideValues}
                onOpenNewEntry={() => {
                  setEditingEntry(null);
                  setEntryModalOpen(true);
                }}
                onEditEntry={(entry) => {
                  setEditingEntry(entry);
                  setEntryModalOpen(true);
                }}
                onDeleteEntry={handleDeleteEntry}
                onOpenEditPlan={() => setPlanModalOpen(true)}
                onOpenImportCsv={() => setCsvModalOpen(true)}
                onExecuteMonthlyPlanNow={handleExecuteMonthlyPlanNow}
              />
            </section>
          )}

          {activeTab === 'wallets' && (
            <section data-tour="view-wallets">
              <CarteirasView
                wallets={workspace.wallets}
                entries={workspace.entries}
                hideValues={hideValues}
                syncingWalletIds={syncingWalletIds}
                isImportingPending={isImportingPending}
                onOpenConnectModal={() => {
                  setEditingWallet(null);
                  setWalletModalOpen(true);
                }}
                onEditWallet={(w) => {
                  setEditingWallet(w);
                  setWalletModalOpen(true);
                }}
                onDeleteWallet={handleDeleteWallet}
                onSyncWallet={(id) => {
                  const target = workspace.wallets.find((w) => w.id === id);
                  if (target) void runSyncForWallet(target);
                }}
                onSyncAllWallets={() => void handleSyncAllWallets()}
                onBringMissingReceives={(wId, txs) => void handleBringMissingReceives(wId, txs)}
              />
            </section>
          )}

          {activeTab === 'buckets' && (
            <section data-tour="view-buckets">
              <ColchaoBaldesView
                engine={engine}
                quote={quote}
                dcaPlan={workspace.dcaPlan}
                buckets={workspace.buckets}
                cushionMovements={workspace.cushionMovements}
                customAthBrl={workspace.settings.customAthBrl}
                hideValues={hideValues}
                onAddCushionMovement={handleAddCushionMovement}
                onUpdateBuckets={handleUpdateBuckets}
                onExecuteBucketBuy={handleExecuteBucketBuy}
                onUpdateCustomAth={(ath) =>
                  handleUpdateSettings({ ...workspace.settings, customAthBrl: ath })
                }
              />
            </section>
          )}

          {activeTab === 'realization' && (
            <section data-tour="view-realization">
              <PlanoRealizacaoView
                engine={engine}
                quote={quote}
                history={history}
                dcaPlan={workspace.dcaPlan}
                settings={workspace.settings}
                tranches={workspace.sellTranches}
                hideValues={hideValues}
                onUpdateTranches={handleUpdateTranches}
              />
            </section>
          )}

          {activeTab === 'simulator' && (
            <section data-tour="view-simulator">
              <SimuladorDcaView quote={quote} hideValues={hideValues} />
            </section>
          )}

          {activeTab === 'numbers' && (
            <section data-tour="view-numbers">
              <NumerosView engine={engine} settings={workspace.settings} hideValues={hideValues} />
            </section>
          )}

          {activeTab === 'goals' && (
            <section data-tour="view-goals">
              <MetasView
                goals={workspace.goals}
                engine={engine}
                dcaPlan={workspace.dcaPlan}
                quote={quote}
                hideValues={hideValues}
                onSaveGoal={handleSaveGoal}
                onSetPrimaryGoal={handleSetPrimaryGoal}
                onDeleteGoal={handleDeleteGoal}
              />
            </section>
          )}

          {activeTab === 'fiscal' && (
            <section data-tour="view-fiscal">
              <FiscalBrazilView
                engine={engine}
                hideValues={hideValues}
                onOpenNewEntry={() => {
                  setEditingEntry(null);
                  setEntryModalOpen(true);
                }}
              />
            </section>
          )}

          {activeTab === 'settings' && (
            <section data-tour="view-settings">
              <AjustesView
                workspace={workspace}
                quote={quote}
                engineBackend={engineBackend}
                isRefreshingQuote={isRefreshingQuote}
                onRefreshRates={() => void refreshQuote(false)}
                onUpdateSettings={handleUpdateSettings}
                onRestoreWorkspace={handleRestoreWorkspace}
                onClearAllData={handleClearAllData}
                onRestartTour={() => startTour()}
              />
            </section>
          )}
        </main>

        {/* Footer Credits */}
        <footer className="px-4 sm:px-8 py-4 border-t border-slate-200 dark:border-white/[0.06] text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2 max-w-[1320px] w-full mx-auto no-print">
          <span>BitCofre · Controle local em Bitcoin, IRPF, DARF 4600 e DeCripto</span>
          <span>
            Feito por um entusiasta ·{' '}
            <a
              href="https://jeielmiranda.com.br"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#f59e0b] hover:underline"
            >
              jeielmiranda.com.br
            </a>
          </span>
        </footer>
      </div>

      {/* Modals */}
      <EntryModal
        open={entryModalOpen}
        onClose={() => {
          setEntryModalOpen(false);
          setEditingEntry(null);
        }}
        editingEntry={editingEntry}
        quote={quote}
        onSave={handleSaveEntry}
      />

      <PlanModal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        plan={workspace.dcaPlan}
        onSave={handleSavePlan}
      />

      <CsvImportModal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        quote={quote}
        existingEntries={workspace.entries}
        onConfirmImport={handleConfirmCsvImport}
      />

      <ConnectWalletModal
        open={walletModalOpen}
        onClose={() => {
          setWalletModalOpen(false);
          setEditingWallet(null);
        }}
        editingWallet={editingWallet}
        onSave={handleSaveWallet}
      />

      {/* Interactive Guided Tour (Mobile & Desktop Synchronized) */}
      <BitCofreTour
        run={effectiveTourRun}
        stepIndex={tourStepIndex}
        onStepIndexChange={setTourStepIndex}
        onStopTour={stopTour}
        onSelectTab={setActiveTab}
        onOpenMobileMenu={setMobileMenuOpen}
      />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm no-print">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg border backdrop-blur-md ${
                t.tone === 'error'
                  ? 'bg-rose-950/90 text-rose-100 border-rose-500/40'
                  : t.tone === 'success'
                    ? 'bg-emerald-950/90 text-emerald-100 border-emerald-500/40'
                    : 'bg-slate-900/95 text-slate-100 border-white/10'
              }`}
            >
              {t.title}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
