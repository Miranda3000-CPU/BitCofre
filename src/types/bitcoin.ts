export type BitcoinEntryType = 'compra' | 'venda';

export type BitcoinEntrySource = 'manual' | 'importado' | 'carteira';

export type TaxVenue = 'br_exchange' | 'br_self_p2p' | 'foreign_exchange';

export interface BitcoinEntry {
  id: string;
  date: string; // YYYY-MM-DD
  type: BitcoinEntryType;
  brlTotal: number;
  btcQty: number;
  unitPriceBrl: number;
  unitPriceUsd: number;
  usdBrlAtDate: number;
  feeBrl?: number;
  source: BitcoinEntrySource;
  venue?: TaxVenue;
  platform?: string;
  notes?: string;
  txid?: string;
  walletId?: string;
}

export interface DcaPlan {
  monthlyBrl: number;
  dayOfMonth: number;
  btcPercent: number;
  cushionPercent: number;
}

export type WalletKind = 'address' | 'xpub' | 'ypub' | 'zpub';

export interface OnChainTxRecord {
  txid: string;
  date: string; // YYYY-MM-DD
  timestamp: number;
  satsReceived: number;
  satsSent: number;
  netSats: number;
  confirmed: boolean;
  address?: string;
}

export interface BitcoinWallet {
  id: string;
  label: string;
  descriptor: string;
  kind: WalletKind;
  walletModel: string;
  scriptLabel: string;
  balanceSats: number;
  usedAddressesCount: number;
  lastSyncedAt?: string;
  txs: OnChainTxRecord[];
  syncError?: string;
}

export interface LiquidityMovement {
  id: string;
  date: string; // YYYY-MM-DD
  kind: 'deposito' | 'uso_balde' | 'retirada';
  amountBrl: number;
  bucketId?: string;
  notes?: string;
}

export interface BucketTier {
  id: string;
  label: string;
  drawdownPercent: number;
  allocationPercent: number;
  alertEnabled: boolean;
  executedAt?: string;
}

export type SellTrancheKind = 'avg_multiple' | 'ath';

export interface SellTranche {
  id: string;
  label: string;
  kind: SellTrancheKind;
  /** Ganho sobre o preço médio que dispara a tranche (kind = 'avg_multiple'). */
  gainPercent: number;
  /** Percentual da posição atual a vender nesta tranche. */
  sellPercent: number;
  alertEnabled: boolean;
  executedAt?: string;
}

export type CycleZone = 'acumulacao_forte' | 'dca_normal' | 'reduzir_aportes' | 'euforia';

export interface RealizationTrancheResult {
  tranche: SellTranche;
  triggerPriceBrl: number;
  triggered: boolean;
  /** Percentual efetivo após limitar a soma das tranches a 100% da posição. */
  effectiveSellPercent: number;
  btcToSell: number;
  satsToSell: number;
  estimatedBrl: number;
  cumulativeRecoveredBrl: number;
  cumulativeRecoveredPctOfPrincipal: number;
}

export interface ScenarioRow {
  annualRatePct: number;
  years: number;
  investedBrl: number;
  btcFinalBrl: number;
  btcProfitBrl: number;
  cdiFinalBrl: number;
  cdiProfitBrl: number;
  diffBrl: number;
}

export interface BitcoinGoal {
  id: string;
  title: string;
  targetBtc: number;
  isPrimary?: boolean;
}

export interface MarketQuote {
  btcBrl: number;
  btcUsd: number;
  usdBrl: number;
  usdBrlSource?: string;
  athUsd: number;
  athBrl: number;
  cdiAnnualPercent?: number;
  selicAnnualPercent?: number;
  ipcaAnnualPercent?: number;
  cdiSource?: string;
  source: string;
  updatedAt: string;
}

export interface HistoricalPricePoint {
  date: string; // YYYY-MM-DD
  btcBrl: number;
  btcUsd: number;
}

export interface HistoricalCdiPoint {
  date: string; // YYYY-MM-DD
  dailyRatePct: number; // % a.d. (BCB SGS Série 12)
}

export interface StackrSettings {
  annualCdiPercent: number;
  autoSyncCdi?: boolean;
  cdiSourceLabel?: string;
  customAthBrl: number | null;
  alertsEnabled: boolean;
  dismissedAlertIds?: string[];
}

export interface StackrWorkspaceState {
  version: 1;
  entries: BitcoinEntry[];
  dcaPlan: DcaPlan;
  wallets: BitcoinWallet[];
  cushionMovements: LiquidityMovement[];
  buckets: BucketTier[];
  sellTranches: SellTranche[];
  goals: BitcoinGoal[];
  settings: StackrSettings;
}

export interface EvolutionPoint {
  date: string;
  label: string;
  btcValueBrl: number;
  investedBrl: number;
  cdiBrl: number;
}

export interface YearlyMetric {
  year: string;
  aportadoBrl: number;
  vendidoBrl: number;
  btcComprado: number;
  btcVendido: number;
  btcSaldoFimAno: number;
  avgPriceBrl: number;
  avgPriceUsd: number;
  aportesCount: number;
  valorFimAnoBrl: number;
}

export interface DcaConsistencyYear {
  year: string;
  months: boolean[]; // 12 entries: Jan..Dec
  activeCount: number;
}

export interface StackrAlert {
  id: string;
  kind: 'bucket' | 'wallet' | 'fiscal' | 'realization';
  title: string;
  description: string;
  actionTab: 'buckets' | 'wallets' | 'fiscal' | 'realization';
}

export interface MonthlyFiscalRecord {
  monthKey: string; // YYYY-MM
  year: string;
  dueDateIso: string; // Last business day approximation of next month
  // DeCripto / IN 1.888 (movimentação fora de exchange nacional)
  offExchangeVolumeBrl: number;
  decriptoStatus: 'dispensado' | 'atencao_30k' | 'obrigatorio_35k';
  // Ganho de Capital Brasil (DARF 4600 - isenção vendas <= 35k)
  brSalesTotalBrl: number;
  brRealizedProfitBrl: number;
  brTaxExempt: boolean;
  darf4600DueBrl: number;
  // Exterior Lei 14.754/2023 (15% na Declaração Anual)
  foreignSalesTotalBrl: number;
  foreignRealizedProfitBrl: number;
  foreignTaxEstimatedBrl: number;
}

export interface AnnualIrpfSummary {
  year: string;
  prevYear: string;
  btcStartOfYear: number;
  costStartOfYearBrl: number;
  btcEndOfYear: number;
  costEndOfYearBrl: number;
  avgCostEndOfYearBrl: number;
  mandatoryBensDireitos: boolean;
  exemptProfitTotalBrl: number;
  darf4600TotalBrl: number;
  foreignProfitTotalBrl: number;
  foreignTaxTotalBrl: number;
  decriptoMonthsCount: number;
  discriminacaoText: string;
}

export interface BitcoinEngineResult {
  currentBtc: number;
  currentSats: number;
  currentValueBrl: number;
  currentValueUsd: number;
  grossInvestedBrl: number;
  remainingCostBrl: number;
  remainingCostUsd: number;
  avgPriceBrl: number;
  avgPriceUsd: number;
  avgPriceVsTodayPct: number;
  appreciationBrl: number;
  appreciationPct: number;
  cdiEquivalentBrl: number;
  vsCdiDiffBrl: number;
  annualizedReturnPct: number;
  buysCount: number;
  sellsCount: number;
  firstEntryYear: string | null;
  cushionBalanceBrl: number;
  effectiveAthBrl: number;
  drawdownFromAthPct: number;
  unlockedBucketsCount: number;
  cycleZone: CycleZone;
  realizationTranches: RealizationTrancheResult[];
  triggeredTranchesCount: number;
  scenarioRows: ScenarioRow[];
  evolutionSeries: EvolutionPoint[];
  yearlyMetrics: YearlyMetric[];
  dcaConsistency: DcaConsistencyYear[];
  dcaStreakMonths: number;
  monthlyFiscal: MonthlyFiscalRecord[];
  annualIrpfByYear: AnnualIrpfSummary[];
  activeAlerts: StackrAlert[];
}
