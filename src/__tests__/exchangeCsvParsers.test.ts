import { jest } from '@jest/globals';
import { DEFAULT_MARKET_QUOTE } from '../constants/bitcofreDefaults';
import { BitcoinEntry } from '../types/bitcoin';
import {
  clearFxRateCache,
  markDuplicateEntries,
  parseGlobalExchangeCsv,
  resolveForeignCsvFxRates,
} from '../utils/exchangeCsvParsers';

describe('exchangeCsvParsers', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearFxRateCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('importa Binance Spot Trade History com USDT e taxa', () => {
    const csv = [
      'Date(UTC),Pair,Side,Price,Executed,Amount,Fee',
      '2026-05-10 14:22:00,BTCUSDT,BUY,60000.00,0.00500000BTC,300.00USDT,0.00000500BTC',
      '2026-05-11 10:00:00,ETHUSDT,BUY,3000.00,1.00ETH,3000.00USDT,0.001ETH',
    ].join('\n');

    const res = parseGlobalExchangeCsv(csv, DEFAULT_MARKET_QUOTE);
    expect(res.format).toBe('binance_spot_trade');
    expect(res.isForeignExchange).toBe(true);
    expect(res.entries).toHaveLength(1);
    expect(res.skippedRows).toBe(1);
    expect(res.entries[0].type).toBe('compra');
    expect(res.entries[0].btcQty).toBe(0.005);
    expect(res.entries[0].quoteCurrency).toBe('USDT');
    expect(res.entries[0].venue).toBe('foreign_exchange');
    expect(res.entries[0].platform).toBe('Binance');
  });

  it('importa Binance Order History ignorando ordens canceladas', () => {
    const csv = [
      'Date(UTC),OrderNo,Pair,Type,Side,Order Price,Order Amount,Time,Executed,Average Price,Trading Total,Status',
      '2026-05-01 12:00:00,111,BTCUSDT,LIMIT,BUY,58000,0.01,12:00,0.01BTC,58000,580USDT,FILLED',
      '2026-05-02 12:00:00,222,BTCUSDT,LIMIT,BUY,50000,0.02,12:00,0BTC,0,0USDT,CANCELED',
    ].join('\n');

    const res = parseGlobalExchangeCsv(csv, DEFAULT_MARKET_QUOTE);
    expect(res.format).toBe('binance_order_history');
    expect(res.entries).toHaveLength(1);
    expect(res.skippedRows).toBe(1);
    expect(res.entries[0].txid).toBe('111');
  });

  it('importa Binance Transaction Statement pareando USDT e BTC no mesmo instante', () => {
    const csv = [
      'User_ID,UTC_Time,Account,Operation,Coin,Change,Remark',
      '12345,2026-04-10 15:30:00,Spot,Transaction Spend,USDT,-300.00,',
      '12345,2026-04-10 15:30:00,Spot,Transaction Buy,BTC,0.00500000,',
      '12345,2026-04-10 15:30:00,Spot,Transaction Fee,BTC,-0.00000500,',
      '12345,2026-04-12 09:00:00,Spot,Deposit,ETH,1.5,',
    ].join('\n');

    const res = parseGlobalExchangeCsv(csv, DEFAULT_MARKET_QUOTE);
    expect(res.format).toBe('binance_statement');
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].quoteCurrency).toBe('USDT');
    expect(res.entries[0].quoteTotal).toBe(300);
    expect(res.entries[0].btcQty).toBe(0.005);
  });

  it('importa Coinbase filtrando apenas operações de BTC', () => {
    const csv = [
      'ID,Timestamp,Transaction Type,Asset,Quantity Transacted,Spot Price Currency,Spot Price at Transaction,Subtotal,Total (inclusive of fees),Fees,Notes',
      'cb-1,2026-03-01T10:00:00Z,Buy,BTC,0.01,USD,50000,500,507.50,7.50,Recurring',
      'cb-2,2026-03-02T10:00:00Z,Send,BTC,-0.005,USD,50000,250,250,0,To cold',
    ].join('\n');

    const res = parseGlobalExchangeCsv(csv, DEFAULT_MARKET_QUOTE);
    expect(res.format).toBe('coinbase');
    expect(res.entries).toHaveLength(1);
    expect(res.skippedRows).toBe(1);
    expect(res.entries[0].platform).toBe('Coinbase');
    expect(res.entries[0].quoteTotal).toBe(507.5);
  });

  it('importa Kraken normalizando XXBTZUSD e XXBTZEUR', () => {
    const csv = [
      'txid,ordertxid,pair,time,type,ordertype,price,cost,fee,vol,margin,misc',
      'K1,O1,XXBTZUSD,2026-02-10 11:00:00,buy,market,48000,480,1.20,0.01,0,',
      'K2,O2,XXBTZEUR,2026-02-12 11:00:00,sell,limit,45000,225,0.50,0.005,0,',
    ].join('\n');

    const res = parseGlobalExchangeCsv(csv, DEFAULT_MARKET_QUOTE);
    expect(res.format).toBe('kraken');
    expect(res.entries).toHaveLength(2);
    expect(res.entries[0].quoteCurrency).toBe('USD');
    expect(res.entries[1].quoteCurrency).toBe('EUR');
    expect(res.entries[1].type).toBe('venda');
  });

  it('importa Bybit, OKX e KuCoin', () => {
    const bybitCsv = [
      'Order ID,UID,Symbol,Side,Order Type,Order Price,Filled Quantity,Average Filled Price,Order Status,Fee,Fee Currency,Trade Time',
      'BY1,99,BTCUSDT,Buy,Market,0,0.004,62000,Filled,0.25,USDT,2026-04-01 10:00:00',
      'BY2,99,BTCUSDT,Buy,Limit,50000,0,0,Cancelled,0,USDT,2026-04-02 10:00:00',
    ].join('\n');
    const bybitRes = parseGlobalExchangeCsv(bybitCsv, DEFAULT_MARKET_QUOTE);
    expect(bybitRes.format).toBe('bybit');
    expect(bybitRes.entries).toHaveLength(1);

    const okxCsv = [
      'Trade ID,Order ID,Instrument,Type,Order Type,Price,Filled Amount,Fee,Fee Currency,Time',
      'OX1,OO1,BTC-USDT,Sell,Limit,64000,0.002,0.12,USDT,2026-04-03 12:00:00',
    ].join('\n');
    const okxRes = parseGlobalExchangeCsv(okxCsv, DEFAULT_MARKET_QUOTE);
    expect(okxRes.format).toBe('okx');
    expect(okxRes.entries[0].type).toBe('venda');

    const kucoinCsv = [
      'Trade ID,Symbol,Side,Price,Size,Funds,Fee,Fee Currency,Liquidity Type,Time',
      'KC1,BTC-USDC,buy,60000,0.005,300,0.3,USDC,taker,1712059200000',
    ].join('\n');
    const kucoinRes = parseGlobalExchangeCsv(kucoinCsv, DEFAULT_MARKET_QUOTE);
    expect(kucoinRes.format).toBe('kucoin');
    expect(kucoinRes.entries[0].quoteCurrency).toBe('USDC');
  });

  it('converte USDT -> BRL via PTAX BCB deduplicando datas', async () => {
    const mockFetch = jest.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      json: async () => [{ data: '10/05/2026', valor: '5,5000' }],
    } as Response);
    globalThis.fetch = mockFetch;

    const csv = [
      'Date(UTC),Pair,Side,Price,Executed,Amount,Fee',
      '2026-05-10 10:00:00,BTCUSDT,BUY,60000,0.005BTC,300USDT,0USDT',
      '2026-05-10 18:00:00,BTCUSDT,BUY,61000,0.005BTC,305USDT,0USDT',
    ].join('\n');

    const parsed = parseGlobalExchangeCsv(csv, DEFAULT_MARKET_QUOTE);
    const converted = await resolveForeignCsvFxRates(parsed, DEFAULT_MARKET_QUOTE);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(converted.entries[0].brlTotal).toBeCloseTo(1650, 2);
    expect(converted.entries[1].brlTotal).toBeCloseTo(1677.5, 2);
    expect(converted.entries[0].fxSource).toBe('PTAX BCB');
  });

  it('detecta duplicatas por txid e por assinatura data+tipo+btc+plataforma', () => {
    const csv = [
      'Date(UTC),OrderNo,Pair,Type,Side,Order Price,Order Amount,Time,Executed,Average Price,Trading Total,Status',
      '2026-05-01 12:00:00,ORD-1,BTCUSDT,LIMIT,BUY,58000,0.01,12:00,0.01BTC,58000,580USDT,FILLED',
      '2026-05-05 12:00:00,ORD-2,BTCUSDT,LIMIT,BUY,60000,0.02,12:00,0.02BTC,60000,1200USDT,FILLED',
    ].join('\n');
    const parsed = parseGlobalExchangeCsv(csv, DEFAULT_MARKET_QUOTE);

    const existing: BitcoinEntry[] = [
      {
        id: 'e1',
        date: '2026-05-01',
        type: 'compra',
        brlTotal: 3200,
        btcQty: 0.01,
        unitPriceBrl: 320000,
        unitPriceUsd: 58000,
        usdBrlAtDate: 5.5,
        source: 'importado',
        venue: 'foreign_exchange',
        platform: 'Binance',
        txid: 'ORD-1',
      },
    ];

    const marked = markDuplicateEntries(parsed.entries, existing);
    expect(marked[0].isDuplicate).toBe(true);
    expect(marked[1].isDuplicate).toBe(false);
  });
});
