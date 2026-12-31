import { DEFAULT_WORKSPACE_STATE } from '../constants/bitcofreDefaults';
import { StackrAlert } from '../types/bitcoin';
import { countUnreadAlertsByKind, dismissAlertIds, getUnreadAlerts } from '../utils/alerts';
import {
  loadWorkspaceState,
  normalizeWorkspaceState,
  saveWorkspaceState,
} from '../utils/stackrStorage';

const SAMPLE_ALERTS: StackrAlert[] = [
  {
    id: 'alert-bucket-15',
    kind: 'bucket',
    title: 'Balde 1 liberado',
    description: 'BTC caiu 18% abaixo da máxima.',
    actionTab: 'buckets',
  },
  {
    id: 'alert-bucket-25',
    kind: 'bucket',
    title: 'Balde 2 liberado',
    description: 'BTC caiu 26% abaixo da máxima.',
    actionTab: 'buckets',
  },
  {
    id: 'alert-darf-2026-03',
    kind: 'fiscal',
    title: 'DARF 4600 apurado',
    description: 'Vendas acima de R$ 35 mil.',
    actionTab: 'fiscal',
  },
];

describe('alerts dismissal', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('filtra alertas já lidos e atualiza contadores por categoria', () => {
    const dismissed = dismissAlertIds([], ['alert-bucket-15']);
    const unread = getUnreadAlerts(SAMPLE_ALERTS, dismissed);

    expect(unread).toHaveLength(2);
    expect(countUnreadAlertsByKind(unread, 'bucket')).toBe(1);
    expect(countUnreadAlertsByKind(unread, 'fiscal')).toBe(1);
  });

  it('remove todos os IDs sem duplicar entradas ao marcar todas como lidas', () => {
    const dismissed = dismissAlertIds(
      ['alert-bucket-15'],
      SAMPLE_ALERTS.map((a) => a.id)
    );
    expect(dismissed).toHaveLength(3);
    expect(getUnreadAlerts(SAMPLE_ALERTS, dismissed)).toHaveLength(0);
  });

  it('persiste e normaliza dismissedAlertIds no workspace local', () => {
    const state = {
      ...DEFAULT_WORKSPACE_STATE,
      settings: {
        ...DEFAULT_WORKSPACE_STATE.settings,
        dismissedAlertIds: ['alert-bucket-15', 'alert-bucket-15'],
      },
    };
    saveWorkspaceState(state);
    const loaded = loadWorkspaceState();
    expect(loaded.settings.dismissedAlertIds).toEqual(['alert-bucket-15']);

    const legacy = normalizeWorkspaceState({ entries: [] });
    expect(legacy.settings.dismissedAlertIds).toEqual([]);
  });
});
