import { DEFAULT_MARKET_QUOTE, DEFAULT_WORKSPACE_STATE } from '../constants/bitcofreDefaults';
import {
  loadWorkspaceState,
  parseAportesCsv,
  parseWorkspaceJsonFile,
  saveWorkspaceState,
} from '../utils/stackrStorage';

describe('stackrStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('salva e carrega o estado local do BitCofre', () => {
    const customState = {
      ...DEFAULT_WORKSPACE_STATE,
      entries: [
        {
          id: 'e1',
          date: '2026-05-10',
          type: 'compra' as const,
          brlTotal: 1500,
          btcQty: 0.005,
          unitPriceBrl: 300000,
          unitPriceUsd: 55000,
          usdBrlAtDate: 5.45,
          source: 'manual' as const,
          venue: 'br_exchange' as const,
        },
      ],
    };

    saveWorkspaceState(customState);
    const loaded = loadWorkspaceState();
    expect(loaded.entries).toHaveLength(1);
    expect(loaded.entries[0].brlTotal).toBe(1500);
  });

  it('interpreta CSV brasileiro com ponto-e-vírgula e ambiente fiscal', () => {
    const csv = [
      'Data;Tipo;Valor_BRL;Quantidade_BTC;Ambiente_Fiscal;Plataforma',
      '10/05/2026;Compra;2.000,00;0,00500000;br_self_p2p;P2P',
    ].join('\n');

    const rows = parseAportesCsv(csv, DEFAULT_MARKET_QUOTE);
    expect(rows).toHaveLength(1);
    expect(rows[0].date).toBe('2026-05-10');
    expect(rows[0].brlTotal).toBe(2000);
    expect(rows[0].btcQty).toBe(0.005);
    expect(rows[0].venue).toBe('br_self_p2p');
  });

  it('valida estrutura de backup JSON na importação', () => {
    expect(() => parseWorkspaceJsonFile('{"invalido": true}')).toThrow();
    const valid = parseWorkspaceJsonFile(JSON.stringify(DEFAULT_WORKSPACE_STATE));
    expect(valid.version).toBe(1);
  });
});
