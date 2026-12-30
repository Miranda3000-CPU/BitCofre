import { DEFAULT_WORKSPACE_STATE } from '../constants/bitcofreDefaults';
import { StackrWorkspaceState } from '../types/bitcoin';
import {
  assembleWorkspace,
  BitCofreRepository,
  splitWorkspace,
  StoredWorkspace,
} from '../utils/indexedDbStorage';
import {
  decideWorkspaceSource,
  loadWorkspaceStateAsync,
  saveWorkspaceState,
  STORAGE_WORKSPACE_BACKUP_KEY,
} from '../utils/stackrStorage';

/**
 * Sem fake-indexeddb no projeto (sem dependência nova de teste), o
 * repositório é testado com uma implementação em memória da mesma interface
 * e a lógica pura (split/assemble/decisão de migração) diretamente. A
 * implementação IndexedDB em si é fina (promissificação da API nativa) e
 * fica coberta por build/tipos; limitação declarada.
 */
function memoryRepository(): BitCofreRepository & { stored: StoredWorkspace | null } {
  const repo: BitCofreRepository & { stored: StoredWorkspace | null } = {
    stored: null,
    async loadWorkspace() {
      return repo.stored;
    },
    async saveWorkspace(state, savedAt) {
      const { transactions, wallets, meta } = splitWorkspace(state, savedAt);
      repo.stored = assembleWorkspace(transactions, wallets, meta);
    },
    async loadSetting() {
      return null;
    },
    async saveSetting() {},
    async loadCache() {
      return null;
    },
    async saveCache() {},
  };
  return repo;
}

const stateWithEntry: StackrWorkspaceState = {
  ...DEFAULT_WORKSPACE_STATE,
  entries: [
    {
      id: 'e1',
      date: '2026-05-10',
      type: 'compra',
      brlTotal: 1500,
      btcQty: 0.005,
      unitPriceBrl: 300000,
      unitPriceUsd: 55000,
      usdBrlAtDate: 5.45,
      source: 'manual',
      venue: 'br_exchange',
      walletId: 'w1',
    },
  ],
  wallets: [
    {
      id: 'w1',
      label: 'Carteira',
      descriptor: 'xpub-exemplo',
      kind: 'xpub',
      walletModel: 'generico',
      scriptLabel: 'P2WPKH',
      balanceSats: 500000,
      usedAddressesCount: 1,
      txs: [],
    },
  ],
};

describe('indexedDbStorage (lógica pura)', () => {
  it('split/assemble reconstrói o workspace exatamente', () => {
    const { transactions, wallets, meta } = splitWorkspace(stateWithEntry, 123);
    const restored = assembleWorkspace(transactions, wallets, meta);
    expect(restored.savedAt).toBe(123);
    expect(restored.state).toEqual(stateWithEntry);
  });

  it('decide a fonte pela comparação de carimbos', () => {
    expect(
      decideWorkspaceSource({ indexedDbSavedAt: null, localSavedAt: 0, hasLocalWorkspace: true })
    ).toBe('migrate-local');
    expect(
      decideWorkspaceSource({ indexedDbSavedAt: 200, localSavedAt: 100, hasLocalWorkspace: true })
    ).toBe('indexeddb');
    expect(
      decideWorkspaceSource({ indexedDbSavedAt: 100, localSavedAt: 200, hasLocalWorkspace: true })
    ).toBe('migrate-local');
    expect(
      decideWorkspaceSource({ indexedDbSavedAt: 100, localSavedAt: 0, hasLocalWorkspace: false })
    ).toBe('indexeddb');
    expect(
      decideWorkspaceSource({ indexedDbSavedAt: null, localSavedAt: 0, hasLocalWorkspace: false })
    ).toBe('empty');
  });
});

describe('migração localStorage -> IndexedDB', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('migra na primeira abertura, grava backup e é idempotente', async () => {
    localStorage.setItem('bitcofre_workspace_v1', JSON.stringify(stateWithEntry));
    const repo = memoryRepository();

    const first = await loadWorkspaceStateAsync(repo);
    expect(first.entries).toHaveLength(1);
    expect(repo.stored?.state.entries).toHaveLength(1);
    expect(repo.stored?.state.wallets).toHaveLength(1);
    // Backup gravado só após confirmação; chave original mantida como espelho.
    expect(localStorage.getItem(STORAGE_WORKSPACE_BACKUP_KEY)).toContain('e1');
    expect(localStorage.getItem('bitcofre_workspace_v1')).toContain('e1');

    const second = await loadWorkspaceStateAsync(repo);
    expect(second.entries).toHaveLength(1);
    expect(repo.stored?.state.entries).toHaveLength(1);
  });

  it('IndexedDB mais novo vence o espelho local', async () => {
    localStorage.setItem('bitcofre_workspace_v1', JSON.stringify(DEFAULT_WORKSPACE_STATE));
    localStorage.setItem('bitcofre_workspace_saved_at_v1', '100');
    const repo = memoryRepository();
    await repo.saveWorkspace(stateWithEntry, 200);

    const loaded = await loadWorkspaceStateAsync(repo);
    expect(loaded.entries).toHaveLength(1);
  });

  it('espelho local mais novo (falha anterior no IndexedDB) é remigrado', async () => {
    const repo = memoryRepository();
    await repo.saveWorkspace(DEFAULT_WORKSPACE_STATE, 100);
    localStorage.setItem('bitcofre_workspace_v1', JSON.stringify(stateWithEntry));
    localStorage.setItem('bitcofre_workspace_saved_at_v1', '200');

    const loaded = await loadWorkspaceStateAsync(repo);
    expect(loaded.entries).toHaveLength(1);
    expect(repo.stored?.state.entries).toHaveLength(1);
  });

  it('falha do IndexedDB cai para o localStorage sem perder dado', async () => {
    localStorage.setItem('bitcofre_workspace_v1', JSON.stringify(stateWithEntry));
    const broken: BitCofreRepository = {
      ...memoryRepository(),
      async loadWorkspace() {
        throw new Error('IndexedDB indisponível');
      },
    };
    const loaded = await loadWorkspaceStateAsync(broken);
    expect(loaded.entries).toHaveLength(1);
    expect(loaded.entries[0].brlTotal).toBe(1500);
  });

  it('saveWorkspaceState grava espelho local e repositório', async () => {
    const repo = memoryRepository();
    saveWorkspaceState(stateWithEntry, repo);
    // A gravação no repositório é assíncrona (fire-and-forget).
    await Promise.resolve();
    expect(localStorage.getItem('bitcofre_workspace_v1')).toContain('e1');
    expect(repo.stored?.state.entries).toHaveLength(1);
  });
});
