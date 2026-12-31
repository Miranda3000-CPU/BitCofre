import {
  BitcoinGoal,
  BucketTier,
  DcaPlan,
  MarketQuote,
  SellTranche,
  StackrSettings,
  StackrWorkspaceState,
} from '../types/bitcoin';

export const SATS_PER_BTC = 100_000_000;

export const BRAZIL_FISCAL_LIMITS = {
  DECRIPTO_IN1888_BRL: 30_000,
  DECRIPTO_2291_AND_CAPITAL_GAIN_EXEMPT_BRL: 35_000,
  IRPF_BENS_DIREITOS_MIN_COST_BRL: 5_000,
  FOREIGN_FIXED_RATE: 0.15,
};

export const DEFAULT_DCA_PLAN: DcaPlan = {
  monthlyBrl: 1000,
  dayOfMonth: 7,
  btcPercent: 80,
  cushionPercent: 20,
};

export const DEFAULT_BUCKETS: BucketTier[] = [
  {
    id: 'bucket-15',
    label: 'Balde 1 · Recuo inicial',
    drawdownPercent: 15,
    allocationPercent: 15,
    alertEnabled: true,
  },
  {
    id: 'bucket-25',
    label: 'Balde 2 · Correção moderada',
    drawdownPercent: 25,
    allocationPercent: 25,
    alertEnabled: true,
  },
  {
    id: 'bucket-35',
    label: 'Balde 3 · Desconto forte',
    drawdownPercent: 35,
    allocationPercent: 30,
    alertEnabled: true,
  },
  {
    id: 'bucket-50',
    label: 'Balde 4 · Oportunidade máxima',
    drawdownPercent: 50,
    allocationPercent: 30,
    alertEnabled: true,
  },
];

export const DEFAULT_SELL_TRANCHES: SellTranche[] = [
  {
    id: 'tranche-50',
    label: 'Tranche 1 · +50% sobre o médio',
    kind: 'avg_multiple',
    gainPercent: 50,
    sellPercent: 25,
    alertEnabled: true,
  },
  {
    id: 'tranche-100',
    label: 'Tranche 2 · +100% sobre o médio',
    kind: 'avg_multiple',
    gainPercent: 100,
    sellPercent: 25,
    alertEnabled: true,
  },
  {
    id: 'tranche-ath',
    label: 'Tranche 3 · Novo recorde (ATH)',
    kind: 'ath',
    gainPercent: 0,
    sellPercent: 25,
    alertEnabled: true,
  },
];

export const DEFAULT_GOALS: BitcoinGoal[] = [
  {
    id: 'goal-01',
    title: 'Primeiro 0,1 BTC',
    targetBtc: 0.1,
    isPrimary: true,
  },
  {
    id: 'goal-1',
    title: 'Um bitcoin inteiro',
    targetBtc: 1,
    isPrimary: false,
  },
];

export const DEFAULT_SETTINGS: StackrSettings = {
  annualCdiPercent: 13.65,
  autoSyncCdi: true,
  cdiSourceLabel: 'BCB / BrasilAPI',
  customAthBrl: null,
  alertsEnabled: true,
  dismissedAlertIds: [],
};

export const DEFAULT_MARKET_QUOTE: MarketQuote = {
  btcBrl: 270000,
  btcUsd: 46713,
  usdBrl: 5.78,
  usdBrlSource: 'PTAX BCB',
  athUsd: 126080,
  athBrl: 728742,
  cdiAnnualPercent: 13.65,
  cdiSource: 'BCB SGS 4389',
  source: 'Referência',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_WORKSPACE_STATE: StackrWorkspaceState = {
  version: 1,
  entries: [],
  dcaPlan: DEFAULT_DCA_PLAN,
  wallets: [],
  cushionMovements: [],
  buckets: DEFAULT_BUCKETS,
  sellTranches: DEFAULT_SELL_TRANCHES,
  goals: DEFAULT_GOALS,
  settings: DEFAULT_SETTINGS,
};
