import {
  btcToSats,
  formatBrl,
  formatBtc,
  formatDateBr,
  formatDurationFromMonths,
  formatMonthGroupHeader,
  formatSats,
  satsToBtc,
} from '../utils/bitcoinFormatters';

describe('bitcoinFormatters', () => {
  it('converte entre BTC e satoshis com precisão', () => {
    expect(btcToSats(0.01)).toBe(1_000_000);
    expect(satsToBtc(100_000_000)).toBe(1);
    expect(satsToBtc(50_000)).toBe(0.0005);
  });

  it('formata valores e respeita o modo privacidade', () => {
    expect(formatBtc(1.23456789, false)).toBe('1,23456789');
    expect(formatBtc(1.23456789, true)).toBe('•,••••••••');
    expect(formatSats(1500, false)).toBe('1.500 sats');
    expect(formatSats(1500, true)).toBe('•••••• sats');
    expect(formatBrl(1000, 2, true)).toBe('R$ •••••');
  });

  it('formata datas, cabeçalhos mensais e durações em português', () => {
    expect(formatDateBr('2026-11-07')).toBe('07/11/2026');
    expect(formatMonthGroupHeader('2026-11')).toBe('NOVEMBRO DE 2026');
    expect(formatDurationFromMonths(14)).toBe('1 ano e 2 meses');
    expect(formatDurationFromMonths(24)).toBe('2 anos');
  });
});
