import {
  BitcoinEntry,
  BitcoinWallet,
  BucketTier,
  DcaPlan,
  LiquidityMovement,
  SellTranche,
  StackrSettings,
  StackrWorkspaceState,
  BitcoinGoal,
} from '../types/bitcoin';

/**
 * Camada de storage do BitCofre (IndexedDB nativo, sem dependência).
 *
 * Banco `bitcofre-db` v1, object stores:
 * - `transactions` (keyPath `id`; índices `date`, `walletId`) — lançamentos
 * - `wallets` (keyPath `id`) — carteiras watch-only
 * - `settings` (keyPath `key`) — meta do workspace, privacidade
 * - `cache` (keyPath `key`; índice `expiresAt`) — cotação e preços do simulador
 *
 * O restante do workspace (plano DCA, colchão, baldes, tranches, metas e
 * settings) fica como registro único `workspace-meta` em `settings`, para a
 * reconstrução ser exata e a gravação atômica numa só transação.
 */

export interface WorkspaceMeta {
  version: 1;
  dcaPlan: DcaPlan;
  cushionMovements: LiquidityMovement[];
  buckets: BucketTier[];
  sellTranches: SellTranche[];
  goals: BitcoinGoal[];
  settings: StackrSettings;
  savedAt: number;
}

export interface StoredWorkspace {
  state: StackrWorkspaceState;
  savedAt: number;
}

export interface CacheRecord<T> {
  key: string;
  value: T;
  expiresAt: number;
}

export interface BitCofreRepository {
  loadWorkspace(): Promise<StoredWorkspace | null>;
  saveWorkspace(state: StackrWorkspaceState, savedAt: number): Promise<void>;
  loadSetting<T>(key: string): Promise<T | null>;
  saveSetting<T>(key: string, value: T): Promise<void>;
  loadCache<T>(key: string): Promise<T | null>;
  saveCache<T>(key: string, value: T, ttlMs: number): Promise<void>;
}

/** Divide o workspace nas coleções gravadas em cada store (função pura). */
export function splitWorkspace(
  state: StackrWorkspaceState,
  savedAt: number
): { transactions: BitcoinEntry[]; wallets: BitcoinWallet[]; meta: WorkspaceMeta } {
  return {
    transactions: state.entries,
    wallets: state.wallets,
    meta: {
      version: 1,
      dcaPlan: state.dcaPlan,
      cushionMovements: state.cushionMovements,
      buckets: state.buckets,
      sellTranches: state.sellTranches,
      goals: state.goals,
      settings: state.settings,
      savedAt,
    },
  };
}

/** Reconstrói o workspace a partir das coleções lidas (função pura). */
export function assembleWorkspace(
  transactions: BitcoinEntry[],
  wallets: BitcoinWallet[],
  meta: WorkspaceMeta
): StoredWorkspace {
  return {
    savedAt: meta.savedAt,
    state: {
      version: 1,
      entries: transactions,
      dcaPlan: meta.dcaPlan,
      wallets,
      cushionMovements: meta.cushionMovements,
      buckets: meta.buckets,
      sellTranches: meta.sellTranches,
      goals: meta.goals,
      settings: meta.settings,
    },
  };
}

const DB_NAME = 'bitcofre-db';
const DB_VERSION = 1;
const META_KEY = 'workspace-meta';

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB indisponível neste ambiente'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('transactions')) {
          const store = db.createObjectStore('transactions', { keyPath: 'id' });
          store.createIndex('date', 'date', { unique: false });
          store.createIndex('walletId', 'walletId', { unique: false });
        }
        if (!db.objectStoreNames.contains('wallets')) {
          db.createObjectStore('wallets', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('cache')) {
          const store = db.createObjectStore('cache', { keyPath: 'key' });
          store.createIndex('expiresAt', 'expiresAt', { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error('Falha ao abrir IndexedDB'));
      };
      request.onblocked = () => {
        dbPromise = null;
        reject(new Error('IndexedDB bloqueado por outra aba'));
      };
    });
  }
  return dbPromise;
}

export const indexedDbRepository: BitCofreRepository = {
  async loadWorkspace(): Promise<StoredWorkspace | null> {
    const db = await openDb();
    const tx = db.transaction(['transactions', 'wallets', 'settings'], 'readonly');
    const [transactions, wallets, metaRecord] = await Promise.all([
      requestToPromise(tx.objectStore('transactions').getAll() as IDBRequest<BitcoinEntry[]>),
      requestToPromise(tx.objectStore('wallets').getAll() as IDBRequest<BitcoinWallet[]>),
      requestToPromise(
        tx.objectStore('settings').get(META_KEY) as IDBRequest<
          { key: string; value: WorkspaceMeta } | undefined
        >
      ),
    ]);
    if (!metaRecord?.value) return null;
    return assembleWorkspace(transactions, wallets, metaRecord.value);
  },

  async saveWorkspace(state: StackrWorkspaceState, savedAt: number): Promise<void> {
    const db = await openDb();
    const { transactions, wallets, meta } = splitWorkspace(state, savedAt);
    const tx = db.transaction(['transactions', 'wallets', 'settings'], 'readwrite');
    const done = transactionDone(tx);
    const txStore = tx.objectStore('transactions');
    const walletStore = tx.objectStore('wallets');
    txStore.clear();
    walletStore.clear();
    for (const entry of transactions) txStore.put(entry);
    for (const wallet of wallets) walletStore.put(wallet);
    tx.objectStore('settings').put({ key: META_KEY, value: meta });
    await done;
  },

  async loadSetting<T>(key: string): Promise<T | null> {
    const db = await openDb();
    const tx = db.transaction('settings', 'readonly');
    const record = await requestToPromise(
      tx.objectStore('settings').get(key) as IDBRequest<{ key: string; value: T } | undefined>
    );
    return record ? record.value : null;
  },

  async saveSetting<T>(key: string, value: T): Promise<void> {
    const db = await openDb();
    const tx = db.transaction('settings', 'readwrite');
    const done = transactionDone(tx);
    tx.objectStore('settings').put({ key, value });
    await done;
  },

  async loadCache<T>(key: string): Promise<T | null> {
    const db = await openDb();
    const tx = db.transaction('cache', 'readonly');
    const record = await requestToPromise(
      tx.objectStore('cache').get(key) as IDBRequest<CacheRecord<T> | undefined>
    );
    if (!record || record.expiresAt <= Date.now()) return null;
    return record.value;
  },

  async saveCache<T>(key: string, value: T, ttlMs: number): Promise<void> {
    const db = await openDb();
    const tx = db.transaction('cache', 'readwrite');
    const done = transactionDone(tx);
    tx.objectStore('cache').put({ key, value, expiresAt: Date.now() + ttlMs });
    await done;
  },
};
