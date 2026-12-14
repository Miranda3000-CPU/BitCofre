import { classifyBitcoinDescriptor, maskDescriptor } from '../utils/bitcoinWallet';

describe('bitcoinWallet', () => {
  it('classifica corretamente endereço SegWit nativo bc1q (vetor BIP84)', () => {
    const parsed = classifyBitcoinDescriptor('bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu');
    expect(parsed.kind).toBe('address');
    expect(parsed.scriptLabel).toBe('SegWit nativo (bc1q...)');
  });

  it('valida e classifica chave pública estendida zpub (vetor BIP84)', () => {
    const parsed = classifyBitcoinDescriptor(
      'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs'
    );
    expect(parsed.kind).toBe('zpub');
    expect(parsed.scriptLabel).toBe('SegWit nativo (bc1q...)');
  });

  it('rejeita descritor inválido ou vazio', () => {
    expect(() => classifyBitcoinDescriptor('')).toThrow();
    expect(() => classifyBitcoinDescriptor('endereco-invalido-123')).toThrow();
  });

  it('mascara descritores longos preservando início e fim', () => {
    expect(maskDescriptor('bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu')).toBe('bc1qcr8t...306fyu');
  });
});
