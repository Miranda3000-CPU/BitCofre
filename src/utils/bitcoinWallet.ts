import { sha256 } from '@noble/hashes/sha2.js';
import { createBase58check } from '@scure/base';
import { HDKey } from '@scure/bip32';
import * as btc from '@scure/btc-signer';
import { BitcoinWallet, OnChainTxRecord, WalletKind } from '../types/bitcoin';

const b58check = createBase58check(sha256);

const EXPLORER_APIS = ['https://mempool.space/api', 'https://blockstream.info/api'];

export interface ParsedDescriptor {
  clean: string;
  kind: WalletKind;
  scriptLabel: string;
}

export function classifyBitcoinDescriptor(raw: string): ParsedDescriptor {
  const clean = raw.trim();
  if (!clean) {
    throw new Error('Informe um endereço Bitcoin ou chave pública estendida (xpub, ypub, zpub).');
  }

  const lower = clean.toLowerCase();
  if (lower.startsWith('zpub')) {
    validateExtendedPubKey(clean);
    return { clean, kind: 'zpub', scriptLabel: 'SegWit nativo (bc1q...)' };
  }
  if (lower.startsWith('ypub')) {
    validateExtendedPubKey(clean);
    return { clean, kind: 'ypub', scriptLabel: 'SegWit compatível (3...)' };
  }
  if (lower.startsWith('xpub')) {
    validateExtendedPubKey(clean);
    return { clean, kind: 'xpub', scriptLabel: 'Legado / Padrão (xpub)' };
  }

  // Single Bitcoin address validation
  try {
    btc.Address().decode(clean);
  } catch {
    throw new Error(
      'Endereço ou chave pública inválida. Use um endereço Bitcoin (bc1q..., bc1p..., 1..., 3...) ou xpub/ypub/zpub.'
    );
  }

  const scriptLabel = lower.startsWith('bc1p')
    ? 'Taproot (bc1p...)'
    : lower.startsWith('bc1q')
      ? 'SegWit nativo (bc1q...)'
      : clean.startsWith('3')
        ? 'SegWit compatível (3...)'
        : 'Legado (1...)';

  return { clean, kind: 'address', scriptLabel };
}

function normalizeToXpub(extKey: string): string {
  const bytes = new Uint8Array(b58check.decode(extKey));
  if (bytes.length !== 78) {
    throw new Error('Chave estendida com tamanho inválido.');
  }
  // Standard mainnet xpub version bytes: 0x0488b21e
  bytes[0] = 0x04;
  bytes[1] = 0x88;
  bytes[2] = 0xb2;
  bytes[3] = 0x1e;
  return b58check.encode(bytes);
}

function validateExtendedPubKey(extKey: string): HDKey {
  try {
    const normalized = normalizeToXpub(extKey);
    return HDKey.fromExtendedKey(normalized);
  } catch {
    throw new Error('Chave pública estendida (xpub/ypub/zpub) inválida ou corrompida.');
  }
}

function deriveAddressForIndex(root: HDKey, kind: WalletKind, chain: 0 | 1, index: number): string {
  const child = root.deriveChild(chain).deriveChild(index);
  if (!child.publicKey) {
    throw new Error('Falha ao derivar chave pública.');
  }
  if (kind === 'zpub') {
    const addr = btc.p2wpkh(child.publicKey).address;
    if (!addr) throw new Error('Falha ao gerar endereço bc1q.');
    return addr;
  }
  if (kind === 'ypub') {
    const addr = btc.p2sh(btc.p2wpkh(child.publicKey)).address;
    if (!addr) throw new Error('Falha ao gerar endereço P2SH.');
    return addr;
  }
  const addr = btc.p2pkh(child.publicKey).address;
  if (!addr) throw new Error('Falha ao gerar endereço P2PKH.');
  return addr;
}

interface EsploraAddressStats {
  chain_stats?: {
    funded_txo_sum?: number;
    spent_txo_sum?: number;
    tx_count?: number;
  };
  mempool_stats?: {
    funded_txo_sum?: number;
    spent_txo_sum?: number;
    tx_count?: number;
  };
}

interface EsploraTx {
  txid: string;
  status?: {
    confirmed?: boolean;
    block_time?: number;
  };
  vin?: Array<{
    prevout?: {
      scriptpubkey_address?: string;
      value?: number;
    };
  }>;
  vout?: Array<{
    scriptpubkey_address?: string;
    value?: number;
  }>;
}

async function fetchExplorerJson<T>(path: string): Promise<T> {
  let lastErr: Error | null = null;
  for (const baseUrl of EXPLORER_APIS) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(`${baseUrl}${path}`, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Erro de rede');
    } finally {
      window.clearTimeout(timer);
    }
  }
  throw lastErr || new Error('Não foi possível conectar ao Mempool.space ou Blockstream.');
}

async function fetchAddressSummaryAndTxs(addr: string): Promise<{
  balanceSats: number;
  txCount: number;
  rawTxs: EsploraTx[];
}> {
  const info = await fetchExplorerJson<EsploraAddressStats>(`/address/${encodeURIComponent(addr)}`);
  const confirmedBal =
    (info.chain_stats?.funded_txo_sum || 0) - (info.chain_stats?.spent_txo_sum || 0);
  const mempoolBal =
    (info.mempool_stats?.funded_txo_sum || 0) - (info.mempool_stats?.spent_txo_sum || 0);
  const txCount = (info.chain_stats?.tx_count || 0) + (info.mempool_stats?.tx_count || 0);

  let rawTxs: EsploraTx[] = [];
  if (txCount > 0) {
    rawTxs = await fetchExplorerJson<EsploraTx[]>(`/address/${encodeURIComponent(addr)}/txs`);
  }

  return {
    balanceSats: Math.max(0, confirmedBal + mempoolBal),
    txCount,
    rawTxs: Array.isArray(rawTxs) ? rawTxs : [],
  };
}

export async function syncBitcoinWalletOnChain(
  wallet: Pick<BitcoinWallet, 'descriptor' | 'kind'>
): Promise<{
  balanceSats: number;
  usedAddressesCount: number;
  txs: OnChainTxRecord[];
}> {
  const ownedAddresses = new Set<string>();
  const rawTxMap = new Map<string, EsploraTx>();
  let totalBalanceSats = 0;
  let usedAddressesCount = 0;

  if (wallet.kind === 'address') {
    const addr = wallet.descriptor.trim();
    ownedAddresses.add(addr);
    const { balanceSats, txCount, rawTxs } = await fetchAddressSummaryAndTxs(addr);
    totalBalanceSats = balanceSats;
    usedAddressesCount = txCount > 0 ? 1 : 0;
    for (const tx of rawTxs) {
      if (tx.txid) rawTxMap.set(tx.txid, tx);
    }
  } else {
    const root = validateExtendedPubKey(wallet.descriptor.trim());
    const gapLimit = 6;
    const maxPerChain = 24;

    for (const chain of [0, 1] as const) {
      let consecutiveUnused = 0;
      for (let idx = 0; idx < maxPerChain; idx++) {
        const addr = deriveAddressForIndex(root, wallet.kind, chain, idx);
        ownedAddresses.add(addr);
        const { balanceSats, txCount, rawTxs } = await fetchAddressSummaryAndTxs(addr);
        totalBalanceSats += balanceSats;
        if (txCount > 0) {
          usedAddressesCount++;
          consecutiveUnused = 0;
          for (const tx of rawTxs) {
            if (tx.txid) rawTxMap.set(tx.txid, tx);
          }
        } else {
          consecutiveUnused++;
          if (consecutiveUnused >= gapLimit) break;
        }
      }
    }
  }

  // Consolidate net sats per unique txid across all owned addresses
  const txs: OnChainTxRecord[] = [];
  for (const tx of rawTxMap.values()) {
    let satsReceived = 0;
    let satsSent = 0;
    let matchedAddr: string | undefined;

    for (const vout of tx.vout || []) {
      const a = vout.scriptpubkey_address;
      if (a && ownedAddresses.has(a)) {
        satsReceived += Number(vout.value || 0);
        if (!matchedAddr) matchedAddr = a;
      }
    }

    for (const vin of tx.vin || []) {
      const a = vin.prevout?.scriptpubkey_address;
      if (a && ownedAddresses.has(a)) {
        satsSent += Number(vin.prevout?.value || 0);
      }
    }

    const netSats = satsReceived - satsSent;
    const ts = tx.status?.block_time || Math.floor(Date.now() / 1000);
    const isoDate = new Date(ts * 1000).toISOString().slice(0, 10);

    txs.push({
      txid: tx.txid,
      date: isoDate,
      timestamp: ts,
      satsReceived,
      satsSent,
      netSats,
      confirmed: Boolean(tx.status?.confirmed),
      address: matchedAddr,
    });
  }

  txs.sort((a, b) => b.timestamp - a.timestamp);

  return {
    balanceSats: totalBalanceSats,
    usedAddressesCount,
    txs,
  };
}

export function maskDescriptor(descriptor: string): string {
  const clean = descriptor.trim();
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 8)}...${clean.slice(-6)}`;
}
