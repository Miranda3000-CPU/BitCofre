import {
  BRAZIL_FISCAL_LIMITS,
  DEFAULT_DCA_PLAN,
  DEFAULT_SELL_TRANCHES,
  SATS_PER_BTC,
} from '../constants/bitcofreDefaults';
import { computeCycleZone, computeRealizationTranches, simulateScenarios } from './realizationPlan';
import {
  AnnualIrpfSummary,
  BitcoinEngineResult,
  BitcoinEntry,
  BitcoinWallet,
  BucketTier,
  DcaPlan,
  DcaConsistencyYear,
  EvolutionPoint,
  HistoricalCdiPoint,
  HistoricalPricePoint,
  LiquidityMovement,
  MarketQuote,
  MonthlyFiscalRecord,
  SellTranche,
  StackrAlert,
  StackrSettings,
  TaxVenue,
  YearlyMetric,
} from '../types/bitcoin';

function daysBetween(startIso: string, endIso: string): number {
  const s = Date.parse(`${startIso.slice(0, 10)}T00:00:00Z`);
  const e = Date.parse(`${endIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return (e - s) / 86_400_000;
}

interface CdiCumulativeTable {
  dates: string[];
  cumFactors: number[];
  firstDate: string;
  lastDate: string;
}

function buildCdiCumulativeTable(cdiHistory?: HistoricalCdiPoint[]): CdiCumulativeTable | null {
  if (!cdiHistory || cdiHistory.length === 0) return null;
  const sortedCdi = [...cdiHistory]
    .filter((pt) => pt.date && Number.isFinite(pt.dailyRatePct) && pt.dailyRatePct >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (sortedCdi.length === 0) return null;

  const dates: string[] = [];
  const cumFactors: number[] = [];
  let running = 1;
  for (const pt of sortedCdi) {
    running *= 1 + pt.dailyRatePct / 100;
    dates.push(pt.date.slice(0, 10));
    cumFactors.push(running);
  }
  return {
    dates,
    cumFactors,
    firstDate: dates[0],
    lastDate: dates[dates.length - 1],
  };
}

function findCumFactorAtOrBefore(table: CdiCumulativeTable, isoDate: string): number {
  const target = isoDate.slice(0, 10);
  if (target < table.firstDate) return 1;
  if (target >= table.lastDate) return table.cumFactors[table.cumFactors.length - 1];
  let lo = 0;
  let hi = table.dates.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (table.dates[mid] <= target) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans >= 0 ? table.cumFactors[ans] : 1;
}

function calcCdiCompoundingFactor(
  startIso: string,
  endIso: string,
  annualRate: number,
  cdiTable: CdiCumulativeTable | null
): number {
  const s = startIso.slice(0, 10);
  const e = endIso.slice(0, 10);
  if (e <= s) return 1;

  if (!cdiTable) {
    return Math.pow(1 + annualRate, daysBetween(s, e) / 365);
  }

  let factor = 1;
  // Uncovered span before BCB daily series starts
  if (s < cdiTable.firstDate) {
    const preEnd = e < cdiTable.firstDate ? e : cdiTable.firstDate;
    factor *= Math.pow(1 + annualRate, daysBetween(s, preEnd) / 365);
  }

  // Exact daily BCB CDI span
  const overlapStart = s > cdiTable.firstDate ? s : cdiTable.firstDate;
  const overlapEnd = e < cdiTable.lastDate ? e : cdiTable.lastDate;
  if (overlapEnd > overlapStart) {
    const startCum = findCumFactorAtOrBefore(cdiTable, overlapStart);
    const endCum = findCumFactorAtOrBefore(cdiTable, overlapEnd);
    if (startCum > 0 && endCum >= startCum) {
      factor *= endCum / startCum;
    }
  }

  // Uncovered tail after last published BCB day (e.g. weekend / today)
  if (e > cdiTable.lastDate) {
    const postStart = s > cdiTable.lastDate ? s : cdiTable.lastDate;
    factor *= Math.pow(1 + annualRate, daysBetween(postStart, e) / 365);
  }

  return factor;
}

function getLastDayOfNextMonthIso(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr); // 1..12
  if (!y || !m) return `${monthKey}-28`;
  // Day 0 of month + 2 in JS Date(year, monthIndex + 2, 0) = last day of next month
  const dt = new Date(Date.UTC(y, m + 1, 0));
  // Roll back to Friday if Saturday (6) or Sunday (0)
  const dow = dt.getUTCDay();
  if (dow === 6) dt.setUTCDate(dt.getUTCDate() - 1);
  if (dow === 0) dt.setUTCDate(dt.getUTCDate() - 2);
  return dt.toISOString().slice(0, 10);
}

function calcProgressiveCapitalGainTaxBrl(profitBrl: number): number {
  if (profitBrl <= 0) return 0;
  const tiers = [
    { limit: 5_000_000, rate: 0.15 },
    { limit: 10_000_000, rate: 0.175 },
    { limit: 30_000_000, rate: 0.2 },
    { limit: Infinity, rate: 0.225 },
  ];
  let remaining = profitBrl;
  let prevLimit = 0;
  let tax = 0;
  for (const tier of tiers) {
    const slice = Math.min(remaining, tier.limit - prevLimit);
    if (slice > 0) {
      tax += slice * tier.rate;
      remaining -= slice;
    }
    prevLimit = tier.limit;
    if (remaining <= 0) break;
  }
  return Number(tax.toFixed(2));
}

function resolveVenue(entry: BitcoinEntry): TaxVenue {
  if (entry.venue) return entry.venue;
  return entry.source === 'carteira' ? 'br_self_p2p' : 'br_exchange';
}

function getHistoricalPriceNearDate(
  dateIso: string,
  history: HistoricalPricePoint[],
  fallbackBrl: number
): number {
  if (history.length === 0) return fallbackBrl;
  const target = dateIso.slice(0, 10);
  let best = history[0];
  let bestDiff = Math.abs(Date.parse(target) - Date.parse(best.date));
  for (let i = 1; i < history.length; i++) {
    const pt = history[i];
    if (pt.date === target) return pt.btcBrl;
    const diff = Math.abs(Date.parse(target) - Date.parse(pt.date));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = pt;
    } else if (pt.date > target) {
      break;
    }
  }
  return best.btcBrl || fallbackBrl;
}

export function runBitcoinEngine(params: {
  entries: BitcoinEntry[];
  quote: MarketQuote;
  history: HistoricalPricePoint[];
  cdiHistory?: HistoricalCdiPoint[];
  wallets: BitcoinWallet[];
  cushionMovements: LiquidityMovement[];
  buckets: BucketTier[];
  settings: StackrSettings;
  sellTranches?: SellTranche[];
  dcaPlan?: DcaPlan;
}): BitcoinEngineResult {
  const { entries, quote, history, cdiHistory, wallets, cushionMovements, buckets, settings } =
    params;
  const sellTranches = params.sellTranches ?? DEFAULT_SELL_TRANCHES;
  const dcaPlan = params.dcaPlan ?? DEFAULT_DCA_PLAN;
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentYearStr = todayIso.slice(0, 4);
  const annualRate = Math.max(0, settings.annualCdiPercent) / 100;
  const cdiTable = buildCdiCumulativeTable(cdiHistory);

  let currentBtc = 0;
  let remainingCostBrl = 0;
  let remainingCostUsd = 0;
  let grossInvestedBrl = 0;
  let grossSoldBrl = 0;
  let buysCount = 0;
  let sellsCount = 0;

  const yearlyAcc: Record<
    string,
    {
      aportadoBrl: number;
      vendidoBrl: number;
      btcComprado: number;
      btcVendido: number;
      usdComprado: number;
      aportesCount: number;
      btcSaldoFimAno: number;
      costSaldoFimAnoBrl: number;
    }
  > = {};

  const monthlyFiscalMap: Record<
    string,
    {
      offExchangeVolumeBrl: number;
      brSalesTotalBrl: number;
      brRealizedProfitBrl: number;
      foreignSalesTotalBrl: number;
      foreignRealizedProfitBrl: number;
    }
  > = {};

  const consistencyMap: Record<string, boolean[]> = {};

  for (const e of sorted) {
    const yr = e.date.slice(0, 4);
    const mKey = e.date.slice(0, 7);
    const monthIdx = Number(e.date.slice(5, 7)) - 1;
    const venue = resolveVenue(e);

    if (!yearlyAcc[yr]) {
      yearlyAcc[yr] = {
        aportadoBrl: 0,
        vendidoBrl: 0,
        btcComprado: 0,
        btcVendido: 0,
        usdComprado: 0,
        aportesCount: 0,
        btcSaldoFimAno: 0,
        costSaldoFimAnoBrl: 0,
      };
    }
    if (!monthlyFiscalMap[mKey]) {
      monthlyFiscalMap[mKey] = {
        offExchangeVolumeBrl: 0,
        brSalesTotalBrl: 0,
        brRealizedProfitBrl: 0,
        foreignSalesTotalBrl: 0,
        foreignRealizedProfitBrl: 0,
      };
    }
    if (!consistencyMap[yr]) {
      consistencyMap[yr] = Array(12).fill(false);
    }

    // Operations outside Brazilian licensed exchanges count toward DeCripto / IN 1888
    if (venue === 'br_self_p2p' || venue === 'foreign_exchange') {
      monthlyFiscalMap[mKey].offExchangeVolumeBrl += e.brlTotal;
    }

    const totalUsd =
      e.unitPriceUsd > 0 && e.btcQty > 0
        ? e.unitPriceUsd * e.btcQty
        : e.usdBrlAtDate > 0
          ? e.brlTotal / e.usdBrlAtDate
          : quote.usdBrl > 0
            ? e.brlTotal / quote.usdBrl
            : 0;

    if (e.type === 'compra') {
      buysCount++;
      currentBtc += e.btcQty;
      remainingCostBrl += e.brlTotal;
      remainingCostUsd += totalUsd;
      grossInvestedBrl += e.brlTotal;

      yearlyAcc[yr].aportadoBrl += e.brlTotal;
      yearlyAcc[yr].btcComprado += e.btcQty;
      yearlyAcc[yr].usdComprado += totalUsd;
      yearlyAcc[yr].aportesCount += 1;

      if (monthIdx >= 0 && monthIdx < 12) {
        consistencyMap[yr][monthIdx] = true;
      }
    } else {
      sellsCount++;
      const avgUnitBrl = currentBtc > 0 ? remainingCostBrl / currentBtc : 0;
      const avgUnitUsd = currentBtc > 0 ? remainingCostUsd / currentBtc : 0;
      const soldQty = Math.min(currentBtc, e.btcQty);
      const costBasisSoldBrl = soldQty * avgUnitBrl;
      const realizedProfitBrl = e.brlTotal - costBasisSoldBrl;

      currentBtc = Math.max(0, currentBtc - e.btcQty);
      remainingCostBrl = Math.max(0, remainingCostBrl - costBasisSoldBrl);
      remainingCostUsd = Math.max(0, remainingCostUsd - soldQty * avgUnitUsd);
      grossSoldBrl += e.brlTotal;

      yearlyAcc[yr].vendidoBrl += e.brlTotal;
      yearlyAcc[yr].btcVendido += e.btcQty;

      if (venue === 'foreign_exchange') {
        monthlyFiscalMap[mKey].foreignSalesTotalBrl += e.brlTotal;
        monthlyFiscalMap[mKey].foreignRealizedProfitBrl += realizedProfitBrl;
      } else {
        monthlyFiscalMap[mKey].brSalesTotalBrl += e.brlTotal;
        monthlyFiscalMap[mKey].brRealizedProfitBrl += realizedProfitBrl;
      }
    }

    yearlyAcc[yr].btcSaldoFimAno = currentBtc;
    yearlyAcc[yr].costSaldoFimAnoBrl = remainingCostBrl;
  }

  const currentSats = Math.round(currentBtc * SATS_PER_BTC);
  const currentValueBrl = currentBtc * quote.btcBrl;
  const currentValueUsd = currentBtc * quote.btcUsd;
  const avgPriceBrl = currentBtc > 1e-8 ? remainingCostBrl / currentBtc : 0;
  const avgPriceUsd = currentBtc > 1e-8 ? remainingCostUsd / currentBtc : 0;
  const avgPriceVsTodayPct =
    avgPriceBrl > 0 ? ((quote.btcBrl - avgPriceBrl) / avgPriceBrl) * 100 : 0;

  const appreciationBrl = currentValueBrl - remainingCostBrl;
  const appreciationPct = remainingCostBrl > 0 ? (appreciationBrl / remainingCostBrl) * 100 : 0;

  // Exact CDI compounding (daily BCB SGS Série 12 + annualized fallback) for each cashflow up to today
  let cdiEquivalentBrl = 0;
  for (const e of sorted) {
    const factor = calcCdiCompoundingFactor(e.date, todayIso, annualRate, cdiTable);
    if (e.type === 'compra') {
      cdiEquivalentBrl += e.brlTotal * factor;
    } else {
      cdiEquivalentBrl = Math.max(0, cdiEquivalentBrl - e.brlTotal * factor);
    }
  }

  const vsCdiDiffBrl = currentValueBrl - cdiEquivalentBrl;

  // Approximate annualized return
  let annualizedReturnPct = 0;
  if (sorted.length > 0 && remainingCostBrl > 0 && currentValueBrl > 0) {
    let weightedDaysSum = 0;
    let totalBuyWeight = 0;
    for (const e of sorted) {
      if (e.type === 'compra') {
        const d = Math.max(1, daysBetween(e.date, todayIso));
        weightedDaysSum += d * e.brlTotal;
        totalBuyWeight += e.brlTotal;
      }
    }
    const avgYears = totalBuyWeight > 0 ? weightedDaysSum / totalBuyWeight / 365 : 1;
    const totalMultiple = (currentValueBrl + grossSoldBrl) / Math.max(1, grossInvestedBrl);
    if (avgYears >= 0.1 && totalMultiple > 0) {
      annualizedReturnPct = (Math.pow(totalMultiple, 1 / Math.max(0.25, avgYears)) - 1) * 100;
    }
  }

  // Monthly Fiscal Records (DeCripto + DARF 4600 + Lei 14.754)
  const monthlyFiscal: MonthlyFiscalRecord[] = Object.keys(monthlyFiscalMap)
    .sort((a, b) => b.localeCompare(a))
    .map((monthKey) => {
      const m = monthlyFiscalMap[monthKey];
      const decriptoStatus: MonthlyFiscalRecord['decriptoStatus'] =
        m.offExchangeVolumeBrl > BRAZIL_FISCAL_LIMITS.DECRIPTO_2291_AND_CAPITAL_GAIN_EXEMPT_BRL
          ? 'obrigatorio_35k'
          : m.offExchangeVolumeBrl > BRAZIL_FISCAL_LIMITS.DECRIPTO_IN1888_BRL
            ? 'atencao_30k'
            : 'dispensado';

      const brTaxExempt =
        m.brSalesTotalBrl <= BRAZIL_FISCAL_LIMITS.DECRIPTO_2291_AND_CAPITAL_GAIN_EXEMPT_BRL;
      const darf4600DueBrl =
        !brTaxExempt && m.brRealizedProfitBrl > 0
          ? calcProgressiveCapitalGainTaxBrl(m.brRealizedProfitBrl)
          : 0;
      const foreignTaxEstimatedBrl =
        m.foreignRealizedProfitBrl > 0
          ? Number(
              (m.foreignRealizedProfitBrl * BRAZIL_FISCAL_LIMITS.FOREIGN_FIXED_RATE).toFixed(2)
            )
          : 0;

      return {
        monthKey,
        year: monthKey.slice(0, 4),
        dueDateIso: getLastDayOfNextMonthIso(monthKey),
        offExchangeVolumeBrl: Number(m.offExchangeVolumeBrl.toFixed(2)),
        decriptoStatus,
        brSalesTotalBrl: Number(m.brSalesTotalBrl.toFixed(2)),
        brRealizedProfitBrl: Number(m.brRealizedProfitBrl.toFixed(2)),
        brTaxExempt,
        darf4600DueBrl,
        foreignSalesTotalBrl: Number(m.foreignSalesTotalBrl.toFixed(2)),
        foreignRealizedProfitBrl: Number(m.foreignRealizedProfitBrl.toFixed(2)),
        foreignTaxEstimatedBrl,
      };
    });

  // Annual IRPF Summaries (ensure current year + all years with entries are represented)
  const allYearsSet = new Set<string>([currentYearStr, ...Object.keys(yearlyAcc)]);
  const yearsAsc = Array.from(allYearsSet).sort((a, b) => a.localeCompare(b));
  const annualIrpfByYearAsc: AnnualIrpfSummary[] = [];

  let rollingBtc = 0;
  let rollingCostBrl = 0;

  for (const yr of yearsAsc) {
    const prevYr = String(Number(yr) - 1);
    const btcStartOfYear = rollingBtc;
    const costStartOfYearBrl = rollingCostBrl;

    if (yearlyAcc[yr]) {
      rollingBtc = yearlyAcc[yr].btcSaldoFimAno;
      rollingCostBrl = yearlyAcc[yr].costSaldoFimAnoBrl;
    }

    const btcEndOfYear = rollingBtc;
    const costEndOfYearBrl = rollingCostBrl;
    const avgCostEndOfYearBrl = btcEndOfYear > 1e-8 ? costEndOfYearBrl / btcEndOfYear : 0;

    const yearMonths = monthlyFiscal.filter((m) => m.year === yr);
    const exemptProfitTotalBrl = yearMonths
      .filter((m) => m.brTaxExempt && m.brRealizedProfitBrl > 0)
      .reduce((acc, m) => acc + m.brRealizedProfitBrl, 0);
    const darf4600TotalBrl = yearMonths.reduce((acc, m) => acc + m.darf4600DueBrl, 0);
    const foreignProfitTotalBrl = yearMonths.reduce(
      (acc, m) => acc + Math.max(0, m.foreignRealizedProfitBrl),
      0
    );
    const foreignTaxTotalBrl = yearMonths.reduce((acc, m) => acc + m.foreignTaxEstimatedBrl, 0);
    const decriptoMonthsCount = yearMonths.filter((m) => m.decriptoStatus !== 'dispensado').length;

    const mandatoryBensDireitos =
      costEndOfYearBrl >= BRAZIL_FISCAL_LIMITS.IRPF_BENS_DIREITOS_MIN_COST_BRL ||
      costStartOfYearBrl >= BRAZIL_FISCAL_LIMITS.IRPF_BENS_DIREITOS_MIN_COST_BRL;

    const btcFmt = btcEndOfYear.toFixed(8).replace('.', ',');
    const avgFmt = new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(avgCostEndOfYearBrl);
    const costFmt = new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(costEndOfYearBrl);

    const discriminacaoText =
      btcEndOfYear > 0
        ? `Saldo de ${btcFmt} BTC (Bitcoin), mantido em custódia própria e/ou corretoras conforme histórico de aquisições. Custo total de aquisição em 31/12/${yr}: ${costFmt} (preço médio ponderado de ${avgFmt}/BTC).`
        : `Saldo zerado (0,00000000 BTC) em 31/12/${yr}.`;

    annualIrpfByYearAsc.push({
      year: yr,
      prevYear: prevYr,
      btcStartOfYear,
      costStartOfYearBrl: Number(costStartOfYearBrl.toFixed(2)),
      btcEndOfYear,
      costEndOfYearBrl: Number(costEndOfYearBrl.toFixed(2)),
      avgCostEndOfYearBrl: Number(avgCostEndOfYearBrl.toFixed(2)),
      mandatoryBensDireitos,
      exemptProfitTotalBrl: Number(exemptProfitTotalBrl.toFixed(2)),
      darf4600TotalBrl: Number(darf4600TotalBrl.toFixed(2)),
      foreignProfitTotalBrl: Number(foreignProfitTotalBrl.toFixed(2)),
      foreignTaxTotalBrl: Number(foreignTaxTotalBrl.toFixed(2)),
      decriptoMonthsCount,
      discriminacaoText,
    });
  }

  const annualIrpfByYear = [...annualIrpfByYearAsc].reverse();

  // Build Evolution chart series
  const evolutionSeries: EvolutionPoint[] = [];
  if (sorted.length > 0) {
    const startDate = sorted[0].date.slice(0, 7);
    const endDate = todayIso.slice(0, 7);

    const monthKeys: string[] = [];
    let [curY, curM] = startDate.split('-').map(Number);
    const [endY, endM] = endDate.split('-').map(Number);

    while (curY < endY || (curY === endY && curM <= endM)) {
      monthKeys.push(`${curY}-${String(curM).padStart(2, '0')}`);
      curM++;
      if (curM > 12) {
        curM = 1;
        curY++;
      }
      if (monthKeys.length > 180) break;
    }

    for (let idx = 0; idx < monthKeys.length; idx++) {
      const mKey = monthKeys[idx];
      const isLast = idx === monthKeys.length - 1;
      const checkpointDate = isLast ? todayIso : `${mKey}-28`;

      let btcAcc = 0;
      let netInvestedAcc = 0;
      let cdiAcc = 0;

      for (const e of sorted) {
        if (e.date.slice(0, 10) > checkpointDate) break;
        const factor = calcCdiCompoundingFactor(e.date, checkpointDate, annualRate, cdiTable);

        if (e.type === 'compra') {
          btcAcc += e.btcQty;
          netInvestedAcc += e.brlTotal;
          cdiAcc += e.brlTotal * factor;
        } else {
          const avgCost = btcAcc > 0 ? netInvestedAcc / btcAcc : 0;
          const sold = Math.min(btcAcc, e.btcQty);
          btcAcc = Math.max(0, btcAcc - e.btcQty);
          netInvestedAcc = Math.max(0, netInvestedAcc - sold * avgCost);
          cdiAcc = Math.max(0, cdiAcc - e.brlTotal * factor);
        }
      }

      const fallbackEntry = [...sorted].reverse().find((x) => x.date.slice(0, 7) <= mKey);
      const dayBtcPriceBrl = isLast
        ? quote.btcBrl
        : getHistoricalPriceNearDate(
            checkpointDate,
            history,
            fallbackEntry?.unitPriceBrl || quote.btcBrl
          );

      const [yy, mm] = mKey.split('-');
      evolutionSeries.push({
        date: checkpointDate,
        label: `${mm}/${yy}`,
        btcValueBrl: Number((btcAcc * dayBtcPriceBrl).toFixed(2)),
        investedBrl: Number(netInvestedAcc.toFixed(2)),
        cdiBrl: Number(cdiAcc.toFixed(2)),
      });
    }
  }

  // Yearly metrics sorted newest first
  const yearlyMetrics: YearlyMetric[] = Object.keys(yearlyAcc)
    .sort((a, b) => b.localeCompare(a))
    .map((yr) => {
      const acc = yearlyAcc[yr];
      return {
        year: yr,
        aportadoBrl: acc.aportadoBrl,
        vendidoBrl: acc.vendidoBrl,
        btcComprado: acc.btcComprado,
        btcVendido: acc.btcVendido,
        btcSaldoFimAno: acc.btcSaldoFimAno,
        avgPriceBrl: acc.btcComprado > 0 ? acc.aportadoBrl / acc.btcComprado : 0,
        avgPriceUsd: acc.btcComprado > 0 ? acc.usdComprado / acc.btcComprado : 0,
        aportesCount: acc.aportesCount,
        valorFimAnoBrl: acc.btcSaldoFimAno * quote.btcBrl,
      };
    });

  // DCA consistency + streak
  const dcaConsistency: DcaConsistencyYear[] = Object.keys(consistencyMap)
    .sort((a, b) => b.localeCompare(a))
    .map((yr) => ({
      year: yr,
      months: consistencyMap[yr],
      activeCount: consistencyMap[yr].filter(Boolean).length,
    }));

  let dcaStreakMonths = 0;
  if (sorted.length > 0) {
    const curMonthIdx = Number(todayIso.slice(5, 7)) - 1;
    let checkY = Number(todayIso.slice(0, 4));
    let checkM = curMonthIdx;
    const hasCurrent = consistencyMap[String(checkY)]?.[checkM];
    if (!hasCurrent) {
      checkM--;
      if (checkM < 0) {
        checkM = 11;
        checkY--;
      }
    }
    for (let guard = 0; guard < 120; guard++) {
      const hit = consistencyMap[String(checkY)]?.[checkM];
      if (!hit) break;
      dcaStreakMonths++;
      checkM--;
      if (checkM < 0) {
        checkM = 11;
        checkY--;
      }
    }
  }

  // Cushion balance & drawdown
  let cushionBalanceBrl = 0;
  for (const mov of cushionMovements) {
    if (mov.kind === 'deposito') cushionBalanceBrl += mov.amountBrl;
    else cushionBalanceBrl -= mov.amountBrl;
  }
  cushionBalanceBrl = Math.max(0, cushionBalanceBrl);

  const effectiveAthBrl =
    settings.customAthBrl && settings.customAthBrl > 0
      ? settings.customAthBrl
      : Math.max(quote.athBrl, quote.btcBrl);

  const drawdownFromAthPct =
    effectiveAthBrl > 0
      ? Math.max(0, ((effectiveAthBrl - quote.btcBrl) / effectiveAthBrl) * 100)
      : 0;

  const unlockedBuckets = buckets.filter(
    (b) => drawdownFromAthPct >= b.drawdownPercent && !b.executedAt
  );

  // Plano de Realização: zona do ciclo, tranches de venda e cenários
  const cycleZone = computeCycleZone(drawdownFromAthPct);
  const realizationTranches = computeRealizationTranches({
    tranches: sellTranches,
    currentBtc,
    avgPriceBrl,
    principalBrl: remainingCostBrl,
    currentPriceBrl: quote.btcBrl,
    athBrl: effectiveAthBrl,
  });
  const triggeredTranches = realizationTranches.filter((r) => r.triggered);
  const monthlyBtcBrl = Math.max(0, dcaPlan.monthlyBrl) * (Math.max(0, dcaPlan.btcPercent) / 100);
  const scenarioRows = simulateScenarios({
    monthlyBrl: monthlyBtcBrl,
    cdiAnnualPercent: settings.annualCdiPercent,
  });

  // Active alerts (unlocked buckets + unsynced wallet receives + DARF/DeCripto alerts)
  const activeAlerts: StackrAlert[] = [];
  if (settings.alertsEnabled) {
    for (const bucket of unlockedBuckets) {
      if (bucket.alertEnabled) {
        activeAlerts.push({
          id: `alert-${bucket.id}`,
          kind: 'bucket',
          title: `${bucket.label} liberado`,
          description: `BTC está ${drawdownFromAthPct.toFixed(1)}% abaixo da máxima (gatilho -${bucket.drawdownPercent}%).`,
          actionTab: 'buckets',
        });
      }
    }
    for (const result of triggeredTranches) {
      if (result.tranche.alertEnabled) {
        activeAlerts.push({
          id: `alert-${result.tranche.id}`,
          kind: 'realization',
          title: `${result.tranche.label} atingida`,
          description: `BTC alcançou o preço-gatilho de R$ ${result.triggerPriceBrl.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}. Venda planejada: ${result.effectiveSellPercent}% da posição.`,
          actionTab: 'realization',
        });
      }
    }
  }

  const existingTxids = new Set(
    entries.map((e) => (e.txid || '').trim().toLowerCase()).filter(Boolean)
  );
  for (const wallet of wallets) {
    const missingCount = wallet.txs.filter(
      (tx) => tx.netSats > 0 && !existingTxids.has(tx.txid.toLowerCase())
    ).length;
    if (missingCount > 0) {
      activeAlerts.push({
        id: `alert-wallet-${wallet.id}`,
        kind: 'wallet',
        title: `${wallet.label}: ${missingCount} recebimento(s) pendente(s)`,
        description: 'Existem transações recebidas on-chain ainda não incorporadas em Aportes.',
        actionTab: 'wallets',
      });
    }
  }

  for (const fm of monthlyFiscal) {
    if (fm.darf4600DueBrl > 0) {
      activeAlerts.push({
        id: `alert-darf-${fm.monthKey}`,
        kind: 'fiscal',
        title: `DARF 4600 apurado em ${fm.monthKey}`,
        description: `Vendas acima de R$ 35 mil no mês com imposto estimado de R$ ${fm.darf4600DueBrl.toFixed(2).replace('.', ',')}.`,
        actionTab: 'fiscal',
      });
    } else if (fm.decriptoStatus === 'obrigatorio_35k') {
      activeAlerts.push({
        id: `alert-decripto-${fm.monthKey}`,
        kind: 'fiscal',
        title: `Obrigação DeCripto em ${fm.monthKey}`,
        description: `Movimentação fora de corretora nacional superou R$ 35 mil no mês.`,
        actionTab: 'fiscal',
      });
    }
  }

  return {
    currentBtc,
    currentSats,
    currentValueBrl,
    currentValueUsd,
    grossInvestedBrl,
    remainingCostBrl,
    remainingCostUsd,
    avgPriceBrl,
    avgPriceUsd,
    avgPriceVsTodayPct,
    appreciationBrl,
    appreciationPct,
    cdiEquivalentBrl,
    vsCdiDiffBrl,
    annualizedReturnPct,
    buysCount,
    sellsCount,
    firstEntryYear: sorted.length > 0 ? sorted[0].date.slice(0, 4) : null,
    cushionBalanceBrl,
    effectiveAthBrl,
    drawdownFromAthPct,
    unlockedBucketsCount: unlockedBuckets.length,
    cycleZone,
    realizationTranches,
    triggeredTranchesCount: triggeredTranches.length,
    scenarioRows,
    evolutionSeries,
    yearlyMetrics,
    dcaConsistency,
    dcaStreakMonths,
    monthlyFiscal,
    annualIrpfByYear,
    activeAlerts,
  };
}
