import { SATS_PER_BTC } from '../constants/bitcofreDefaults';
import { CycleZone, RealizationTrancheResult, ScenarioRow, SellTranche } from '../types/bitcoin';

/**
 * Plano de Realização: regras puras de zona de ciclo, tranches de venda
 * e simulador de cenários. Sem efeitos colaterais; o engine consome daqui.
 */

export const CYCLE_ZONE_LABELS: Record<CycleZone, string> = {
  acumulacao_forte: 'Acumulação forte',
  dca_normal: 'DCA normal',
  reduzir_aportes: 'Reduzir aportes',
  euforia: 'Euforia / novo recorde',
};

export const CYCLE_ZONE_DESCRIPTIONS: Record<CycleZone, string> = {
  acumulacao_forte:
    'BTC 50% ou mais abaixo do topo histórico. Zona historicamente de acumulação: DCA normal ou reforçado.',
  dca_normal:
    'BTC entre 30% e 50% abaixo do topo histórico. Mantenha o DCA programado, sem reforço.',
  reduzir_aportes:
    'BTC a menos de 30% do topo histórico. Reduza ou pause aportes novos para não elevar o preço médio perto do topo.',
  euforia:
    'BTC no topo histórico ou acima dele. Não compre na euforia: é zona de realizar tranches do plano.',
};

/** Zona do ciclo a partir do drawdown (%) em relação ao ATH. */
export function computeCycleZone(drawdownFromAthPct: number): CycleZone {
  const dd = Number.isFinite(drawdownFromAthPct) ? Math.max(0, drawdownFromAthPct) : 0;
  if (dd >= 50) return 'acumulacao_forte';
  if (dd >= 30) return 'dca_normal';
  if (dd > 0) return 'reduzir_aportes';
  return 'euforia';
}

export interface RealizationInput {
  tranches: SellTranche[];
  currentBtc: number;
  avgPriceBrl: number;
  /** Principal ainda investido na posição (custo restante). */
  principalBrl: number;
  currentPriceBrl: number;
  athBrl: number;
}

/**
 * Avalia cada tranche: preço-gatilho, se já foi atingido, quanto vender
 * (BTC/sats/R$) e quanto do principal seria recuperado acumulado.
 * O percentual de venda é sobre a posição atual; a soma das tranches é
 * limitada a 100% da posição, na ordem configurada.
 */
export function computeRealizationTranches(input: RealizationInput): RealizationTrancheResult[] {
  const { tranches, currentBtc, avgPriceBrl, principalBrl, currentPriceBrl, athBrl } = input;
  let cumulativeSoldPct = 0;
  let cumulativeRecoveredBrl = 0;

  return tranches.map((tranche) => {
    const triggerPriceBrl =
      tranche.kind === 'ath'
        ? Math.max(0, athBrl)
        : avgPriceBrl > 0
          ? avgPriceBrl * (1 + Math.max(0, tranche.gainPercent) / 100)
          : 0;

    const effectiveSellPercent = Math.min(
      Math.max(0, tranche.sellPercent),
      Math.max(0, 100 - cumulativeSoldPct)
    );
    cumulativeSoldPct += effectiveSellPercent;

    const btcToSell = currentBtc > 0 ? (currentBtc * effectiveSellPercent) / 100 : 0;
    const estimatedBrl = btcToSell * triggerPriceBrl;
    cumulativeRecoveredBrl += estimatedBrl;

    const triggered =
      !tranche.executedAt &&
      currentBtc > 0 &&
      triggerPriceBrl > 0 &&
      currentPriceBrl >= triggerPriceBrl;

    return {
      tranche,
      triggerPriceBrl,
      triggered,
      effectiveSellPercent,
      btcToSell,
      satsToSell: Math.round(btcToSell * SATS_PER_BTC),
      estimatedBrl,
      cumulativeRecoveredBrl,
      cumulativeRecoveredPctOfPrincipal:
        principalBrl > 0 ? (cumulativeRecoveredBrl / principalBrl) * 100 : 0,
    };
  });
}

/** Valor futuro de aportes mensais (início do mês) a uma taxa anual constante. */
export function futureValueMonthly(
  monthlyBrl: number,
  annualRatePct: number,
  years: number
): number {
  const months = Math.max(0, Math.round(years * 12));
  if (monthlyBrl <= 0 || months === 0) return 0;
  const annualRate = annualRatePct / 100;
  if (annualRate === 0) return monthlyBrl * months;
  const monthlyRate = Math.pow(1 + annualRate, 1 / 12) - 1;
  return monthlyBrl * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
}

export const SCENARIO_BTC_RATES_PCT = [0, 10, 20, 35];
export const SCENARIO_YEARS = [5, 10];

/**
 * Simulação (não previsão): mesmo aporte mensal em BTC valorizando a taxas
 * anuais constantes vs CDI configurado. Valores brutos, sem IR nem taxas.
 */
export function simulateScenarios(params: {
  monthlyBrl: number;
  cdiAnnualPercent: number;
  btcRatesPct?: number[];
  yearsList?: number[];
}): ScenarioRow[] {
  const { monthlyBrl, cdiAnnualPercent } = params;
  const rates = params.btcRatesPct ?? SCENARIO_BTC_RATES_PCT;
  const yearsList = params.yearsList ?? SCENARIO_YEARS;
  const rows: ScenarioRow[] = [];

  for (const years of yearsList) {
    const investedBrl = Math.max(0, monthlyBrl) * 12 * years;
    const cdiFinalBrl = futureValueMonthly(monthlyBrl, cdiAnnualPercent, years);
    for (const annualRatePct of rates) {
      const btcFinalBrl = futureValueMonthly(monthlyBrl, annualRatePct, years);
      rows.push({
        annualRatePct,
        years,
        investedBrl,
        btcFinalBrl,
        btcProfitBrl: btcFinalBrl - investedBrl,
        cdiFinalBrl,
        cdiProfitBrl: cdiFinalBrl - investedBrl,
        diffBrl: btcFinalBrl - cdiFinalBrl,
      });
    }
  }
  return rows;
}
