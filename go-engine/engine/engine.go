package engine

import (
	"fmt"
	"math"
	"sort"
	"strconv"
	"strings"
	"time"
)

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func formatBrlPtBR(v float64) string {
	neg := v < 0
	abs := math.Abs(v)
	raw := fmt.Sprintf("%.2f", abs)
	parts := strings.Split(raw, ".")
	intPart := parts[0]
	decPart := "00"
	if len(parts) > 1 {
		decPart = parts[1]
	}

	var b strings.Builder
	n := len(intPart)
	for i := 0; i < n; i++ {
		if i > 0 && (n-i)%3 == 0 {
			b.WriteByte('.')
		}
		b.WriteByte(intPart[i])
	}
	if neg {
		return "-R$ " + b.String() + "," + decPart
	}
	return "R$ " + b.String() + "," + decPart
}

func formatIntPtBR(v float64) string {
	raw := fmt.Sprintf("%.0f", math.Round(v))
	neg := strings.HasPrefix(raw, "-")
	if neg {
		raw = raw[1:]
	}
	var b strings.Builder
	n := len(raw)
	for i := 0; i < n; i++ {
		if i > 0 && (n-i)%3 == 0 {
			b.WriteByte('.')
		}
		b.WriteByte(raw[i])
	}
	if neg {
		return "-" + b.String()
	}
	return b.String()
}

func sliceDate(s string) string {
	if len(s) >= 10 {
		return s[:10]
	}
	return s
}

func daysBetween(startIso, endIso string) float64 {
	s, err1 := time.Parse("2006-01-02", sliceDate(startIso))
	e, err2 := time.Parse("2006-01-02", sliceDate(endIso))
	if err1 != nil || err2 != nil || !e.After(s) {
		return 0
	}
	return e.Sub(s).Hours() / 24.0
}

type cdiCumulativeTable struct {
	dates      []string
	cumFactors []float64
	firstDate  string
	lastDate   string
}

func buildCdiCumulativeTable(cdiHistory []HistoricalCdiPoint) *cdiCumulativeTable {
	if len(cdiHistory) == 0 {
		return nil
	}
	filtered := make([]HistoricalCdiPoint, 0, len(cdiHistory))
	for _, pt := range cdiHistory {
		if pt.Date != "" && !math.IsNaN(pt.DailyRatePct) && !math.IsInf(pt.DailyRatePct, 0) && pt.DailyRatePct >= 0 {
			filtered = append(filtered, pt)
		}
	}
	if len(filtered) == 0 {
		return nil
	}
	sort.Slice(filtered, func(i, j int) bool {
		return filtered[i].Date < filtered[j].Date
	})

	dates := make([]string, len(filtered))
	cum := make([]float64, len(filtered))
	running := 1.0
	for i, pt := range filtered {
		running *= 1.0 + pt.DailyRatePct/100.0
		dates[i] = sliceDate(pt.Date)
		cum[i] = running
	}
	return &cdiCumulativeTable{
		dates:      dates,
		cumFactors: cum,
		firstDate:  dates[0],
		lastDate:   dates[len(dates)-1],
	}
}

func (t *cdiCumulativeTable) findAtOrBefore(isoDate string) float64 {
	target := sliceDate(isoDate)
	if target < t.firstDate {
		return 1.0
	}
	if target >= t.lastDate {
		return t.cumFactors[len(t.cumFactors)-1]
	}
	lo, hi, ans := 0, len(t.dates)-1, -1
	for lo <= hi {
		mid := (lo + hi) / 2
		if t.dates[mid] <= target {
			ans = mid
			lo = mid + 1
		} else {
			hi = mid - 1
		}
	}
	if ans >= 0 {
		return t.cumFactors[ans]
	}
	return 1.0
}

func calcCdiCompoundingFactor(startIso, endIso string, annualRate float64, table *cdiCumulativeTable) float64 {
	s := sliceDate(startIso)
	e := sliceDate(endIso)
	if e <= s {
		return 1.0
	}
	if table == nil {
		return math.Pow(1.0+annualRate, daysBetween(s, e)/365.0)
	}
	factor := 1.0
	if s < table.firstDate {
		preEnd := e
		if table.firstDate < preEnd {
			preEnd = table.firstDate
		}
		factor *= math.Pow(1.0+annualRate, daysBetween(s, preEnd)/365.0)
	}
	overlapStart := s
	if table.firstDate > overlapStart {
		overlapStart = table.firstDate
	}
	overlapEnd := e
	if table.lastDate < overlapEnd {
		overlapEnd = table.lastDate
	}
	if overlapEnd > overlapStart {
		startCum := table.findAtOrBefore(overlapStart)
		endCum := table.findAtOrBefore(overlapEnd)
		if startCum > 0 && endCum >= startCum {
			factor *= endCum / startCum
		}
	}
	if e > table.lastDate {
		postStart := s
		if table.lastDate > postStart {
			postStart = table.lastDate
		}
		factor *= math.Pow(1.0+annualRate, daysBetween(postStart, e)/365.0)
	}
	return factor
}

func getLastDayOfNextMonthIso(monthKey string) string {
	parts := strings.Split(monthKey, "-")
	if len(parts) < 2 {
		return monthKey + "-28"
	}
	y, err1 := strconv.Atoi(parts[0])
	m, err2 := strconv.Atoi(parts[1])
	if err1 != nil || err2 != nil || y <= 0 || m < 1 || m > 12 {
		return monthKey + "-28"
	}
	// First day of month+2 minus 1 day = last day of next month
	dt := time.Date(y, time.Month(m+2), 0, 0, 0, 0, 0, time.UTC)
	switch dt.Weekday() {
	case time.Saturday:
		dt = dt.AddDate(0, 0, -1)
	case time.Sunday:
		dt = dt.AddDate(0, 0, -2)
	}
	return dt.Format("2006-01-02")
}

func CalcProgressiveCapitalGainTaxBrl(profitBrl float64) float64 {
	if profitBrl <= 0 {
		return 0
	}
	type taxTier struct {
		limit float64
		rate  float64
	}
	tiers := []taxTier{
		{limit: 5_000_000, rate: 0.15},
		{limit: 10_000_000, rate: 0.175},
		{limit: 30_000_000, rate: 0.20},
		{limit: math.Inf(1), rate: 0.225},
	}
	remaining := profitBrl
	prevLimit := 0.0
	tax := 0.0
	for _, tier := range tiers {
		slice := math.Min(remaining, tier.limit-prevLimit)
		if slice > 0 {
			tax += slice * tier.rate
			remaining -= slice
		}
		prevLimit = tier.limit
		if remaining <= 0 {
			break
		}
	}
	return round2(tax)
}

func resolveVenue(e BitcoinEntry) string {
	if e.Venue != "" {
		return e.Venue
	}
	if e.Source == "carteira" {
		return "br_self_p2p"
	}
	return "br_exchange"
}

func getHistoricalPriceNearDate(dateIso string, history []HistoricalPricePoint, fallbackBrl float64) float64 {
	if len(history) == 0 {
		return fallbackBrl
	}
	target := sliceDate(dateIso)
	targetTime, err := time.Parse("2006-01-02", target)
	if err != nil {
		return fallbackBrl
	}
	best := history[0]
	bestTime, _ := time.Parse("2006-01-02", sliceDate(best.Date))
	bestDiff := math.Abs(targetTime.Sub(bestTime).Seconds())

	for i := 1; i < len(history); i++ {
		pt := history[i]
		ptDate := sliceDate(pt.Date)
		if ptDate == target {
			return pt.BtcBrl
		}
		ptTime, err := time.Parse("2006-01-02", ptDate)
		if err != nil {
			continue
		}
		diff := math.Abs(targetTime.Sub(ptTime).Seconds())
		if diff < bestDiff {
			bestDiff = diff
			best = pt
		} else if ptDate > target {
			break
		}
	}
	if best.BtcBrl > 0 {
		return best.BtcBrl
	}
	return fallbackBrl
}

func computeCycleZone(drawdownFromAthPct float64) string {
	dd := math.Max(0, drawdownFromAthPct)
	if dd >= 50 {
		return "acumulacao_forte"
	}
	if dd >= 30 {
		return "dca_normal"
	}
	if dd > 0 {
		return "reduzir_aportes"
	}
	return "euforia"
}

func futureValueMonthly(monthlyBrl, annualRatePct float64, years int) float64 {
	months := years * 12
	if monthlyBrl <= 0 || months <= 0 {
		return 0
	}
	annualRate := annualRatePct / 100.0
	if annualRate == 0 {
		return monthlyBrl * float64(months)
	}
	monthlyRate := math.Pow(1.0+annualRate, 1.0/12.0) - 1.0
	return monthlyBrl * ((math.Pow(1.0+monthlyRate, float64(months)) - 1.0) / monthlyRate) * (1.0 + monthlyRate)
}

func simulateScenarios(monthlyBrl, cdiAnnualPercent float64) []ScenarioRow {
	rates := []float64{0, 10, 20, 35}
	yearsList := []int{5, 10}
	rows := make([]ScenarioRow, 0, len(rates)*len(yearsList))
	mb := math.Max(0, monthlyBrl)
	for _, years := range yearsList {
		invested := mb * 12 * float64(years)
		cdiFinal := futureValueMonthly(mb, cdiAnnualPercent, years)
		for _, rate := range rates {
			btcFinal := futureValueMonthly(mb, rate, years)
			rows = append(rows, ScenarioRow{
				AnnualRatePct: rate,
				Years:         years,
				InvestedBrl:   invested,
				BtcFinalBrl:   btcFinal,
				BtcProfitBrl:  btcFinal - invested,
				CdiFinalBrl:   cdiFinal,
				CdiProfitBrl:  cdiFinal - invested,
				DiffBrl:       btcFinal - cdiFinal,
			})
		}
	}
	return rows
}

func computeRealizationTranches(
	tranches []SellTranche,
	currentBtc, avgPriceBrl, principalBrl, currentPriceBrl, athBrl float64,
) []RealizationTrancheResult {
	out := make([]RealizationTrancheResult, 0, len(tranches))
	cumulativeSoldPct := 0.0
	cumulativeRecoveredBrl := 0.0

	for _, t := range tranches {
		triggerPrice := 0.0
		if t.Kind == "ath" {
			triggerPrice = math.Max(0, athBrl)
		} else if avgPriceBrl > 0 {
			triggerPrice = avgPriceBrl * (1.0 + math.Max(0, t.GainPercent)/100.0)
		}

		effectiveSellPct := math.Min(math.Max(0, t.SellPercent), math.Max(0, 100.0-cumulativeSoldPct))
		cumulativeSoldPct += effectiveSellPct

		btcToSell := 0.0
		if currentBtc > 0 {
			btcToSell = (currentBtc * effectiveSellPct) / 100.0
		}
		estimatedBrl := btcToSell * triggerPrice
		cumulativeRecoveredBrl += estimatedBrl

		triggered := t.ExecutedAt == "" && currentBtc > 0 && triggerPrice > 0 && currentPriceBrl >= triggerPrice
		pctOfPrincipal := 0.0
		if principalBrl > 0 {
			pctOfPrincipal = (cumulativeRecoveredBrl / principalBrl) * 100.0
		}

		out = append(out, RealizationTrancheResult{
			Tranche:                           t,
			TriggerPriceBrl:                   triggerPrice,
			Triggered:                         triggered,
			EffectiveSellPercent:              effectiveSellPct,
			BtcToSell:                         btcToSell,
			SatsToSell:                        int64(math.Round(btcToSell * SatsPerBTC)),
			EstimatedBrl:                      estimatedBrl,
			CumulativeRecoveredBrl:            cumulativeRecoveredBrl,
			CumulativeRecoveredPctOfPrincipal: pctOfPrincipal,
		})
	}
	return out
}

func RunBitcoinEngine(input EngineInput) EngineResult {
	sorted := make([]BitcoinEntry, len(input.Entries))
	copy(sorted, input.Entries)
	sort.SliceStable(sorted, func(i, j int) bool {
		return sorted[i].Date < sorted[j].Date
	})

	todayIso := input.TodayIso
	if len(todayIso) < 10 {
		todayIso = time.Now().UTC().Format("2006-01-02")
	} else {
		todayIso = todayIso[:10]
	}
	currentYearStr := todayIso[:4]
	annualRate := math.Max(0, input.Settings.AnnualCdiPercent) / 100.0
	cdiTable := buildCdiCumulativeTable(input.CdiHistory)

	var currentBtc, remainingCostBrl, remainingCostUsd, grossInvestedBrl, grossSoldBrl float64
	var buysCount, sellsCount int

	type yearAcc struct {
		aportadoBrl      float64
		vendidoBrl       float64
		btcComprado      float64
		btcVendido       float64
		usdComprado      float64
		aportesCount     int
		btcSaldoFimAno   float64
		costSaldoFimAno  float64
	}
	type monthFiscalAcc struct {
		offExchangeVolumeBrl     float64
		brSalesTotalBrl          float64
		brRealizedProfitBrl      float64
		foreignSalesTotalBrl     float64
		foreignRealizedProfitBrl float64
	}

	yearlyMap := make(map[string]*yearAcc)
	monthlyMap := make(map[string]*monthFiscalAcc)
	consistencyMap := make(map[string][]bool)

	for _, e := range sorted {
		if len(e.Date) < 7 {
			continue
		}
		yr := e.Date[:4]
		mKey := e.Date[:7]
		monthIdx, _ := strconv.Atoi(e.Date[5:7])
		monthIdx--
		venue := resolveVenue(e)

		if _, ok := yearlyMap[yr]; !ok {
			yearlyMap[yr] = &yearAcc{}
		}
		if _, ok := monthlyMap[mKey]; !ok {
			monthlyMap[mKey] = &monthFiscalAcc{}
		}
		if _, ok := consistencyMap[yr]; !ok {
			consistencyMap[yr] = make([]bool, 12)
		}

		if venue == "br_self_p2p" || venue == "foreign_exchange" {
			monthlyMap[mKey].offExchangeVolumeBrl += e.BrlTotal
		}

		totalUsd := 0.0
		if e.UnitPriceUsd > 0 && e.BtcQty > 0 {
			totalUsd = e.UnitPriceUsd * e.BtcQty
		} else if e.UsdBrlAtDate > 0 {
			totalUsd = e.BrlTotal / e.UsdBrlAtDate
		} else if input.Quote.UsdBrl > 0 {
			totalUsd = e.BrlTotal / input.Quote.UsdBrl
		}

		if e.Type == "compra" {
			buysCount++
			currentBtc += e.BtcQty
			remainingCostBrl += e.BrlTotal
			remainingCostUsd += totalUsd
			grossInvestedBrl += e.BrlTotal

			yearlyMap[yr].aportadoBrl += e.BrlTotal
			yearlyMap[yr].btcComprado += e.BtcQty
			yearlyMap[yr].usdComprado += totalUsd
			yearlyMap[yr].aportesCount++

			if monthIdx >= 0 && monthIdx < 12 {
				consistencyMap[yr][monthIdx] = true
			}
		} else {
			sellsCount++
			avgUnitBrl := 0.0
			avgUnitUsd := 0.0
			if currentBtc > 0 {
				avgUnitBrl = remainingCostBrl / currentBtc
				avgUnitUsd = remainingCostUsd / currentBtc
			}
			soldQty := math.Min(currentBtc, e.BtcQty)
			costBasisSoldBrl := soldQty * avgUnitBrl
			realizedProfitBrl := e.BrlTotal - costBasisSoldBrl

			currentBtc = math.Max(0, currentBtc-e.BtcQty)
			remainingCostBrl = math.Max(0, remainingCostBrl-costBasisSoldBrl)
			remainingCostUsd = math.Max(0, remainingCostUsd-soldQty*avgUnitUsd)
			grossSoldBrl += e.BrlTotal

			yearlyMap[yr].vendidoBrl += e.BrlTotal
			yearlyMap[yr].btcVendido += e.BtcQty

			if venue == "foreign_exchange" {
				monthlyMap[mKey].foreignSalesTotalBrl += e.BrlTotal
				monthlyMap[mKey].foreignRealizedProfitBrl += realizedProfitBrl
			} else {
				monthlyMap[mKey].brSalesTotalBrl += e.BrlTotal
				monthlyMap[mKey].brRealizedProfitBrl += realizedProfitBrl
			}
		}

		yearlyMap[yr].btcSaldoFimAno = currentBtc
		yearlyMap[yr].costSaldoFimAno = remainingCostBrl
	}

	currentSats := int64(math.Round(currentBtc * SatsPerBTC))
	currentValueBrl := currentBtc * input.Quote.BtcBrl
	currentValueUsd := currentBtc * input.Quote.BtcUsd
	avgPriceBrl := 0.0
	avgPriceUsd := 0.0
	if currentBtc > 1e-8 {
		avgPriceBrl = remainingCostBrl / currentBtc
		avgPriceUsd = remainingCostUsd / currentBtc
	}
	avgPriceVsTodayPct := 0.0
	if avgPriceBrl > 0 {
		avgPriceVsTodayPct = ((input.Quote.BtcBrl - avgPriceBrl) / avgPriceBrl) * 100.0
	}

	appreciationBrl := currentValueBrl - remainingCostBrl
	appreciationPct := 0.0
	if remainingCostBrl > 0 {
		appreciationPct = (appreciationBrl / remainingCostBrl) * 100.0
	}

	cdiEquivalentBrl := 0.0
	for _, e := range sorted {
		factor := calcCdiCompoundingFactor(e.Date, todayIso, annualRate, cdiTable)
		if e.Type == "compra" {
			cdiEquivalentBrl += e.BrlTotal * factor
		} else {
			cdiEquivalentBrl = math.Max(0, cdiEquivalentBrl-e.BrlTotal*factor)
		}
	}
	vsCdiDiffBrl := currentValueBrl - cdiEquivalentBrl

	annualizedReturnPct := 0.0
	if len(sorted) > 0 && remainingCostBrl > 0 && currentValueBrl > 0 {
		weightedDays := 0.0
		totalWeight := 0.0
		for _, e := range sorted {
			if e.Type == "compra" {
				d := math.Max(1.0, daysBetween(e.Date, todayIso))
				weightedDays += d * e.BrlTotal
				totalWeight += e.BrlTotal
			}
		}
		avgYears := 1.0
		if totalWeight > 0 {
			avgYears = weightedDays / totalWeight / 365.0
		}
		totalMultiple := (currentValueBrl + grossSoldBrl) / math.Max(1.0, grossInvestedBrl)
		if avgYears >= 0.1 && totalMultiple > 0 {
			annualizedReturnPct = (math.Pow(totalMultiple, 1.0/math.Max(0.25, avgYears)) - 1.0) * 100.0
		}
	}

	// Monthly Fiscal Records
	mKeys := make([]string, 0, len(monthlyMap))
	for k := range monthlyMap {
		mKeys = append(mKeys, k)
	}
	sort.Sort(sort.Reverse(sort.StringSlice(mKeys)))

	monthlyFiscal := make([]MonthlyFiscalRecord, 0, len(mKeys))
	for _, mKey := range mKeys {
		m := monthlyMap[mKey]
		status := "dispensado"
		if m.offExchangeVolumeBrl > Decripto2291AndCapitalGainExemptBRL {
			status = "obrigatorio_35k"
		} else if m.offExchangeVolumeBrl > DecriptoIN1888BRL {
			status = "atencao_30k"
		}
		brTaxExempt := m.brSalesTotalBrl <= Decripto2291AndCapitalGainExemptBRL
		darf := 0.0
		if !brTaxExempt && m.brRealizedProfitBrl > 0 {
			darf = CalcProgressiveCapitalGainTaxBrl(m.brRealizedProfitBrl)
		}
		foreignTax := 0.0
		if m.foreignRealizedProfitBrl > 0 {
			foreignTax = round2(m.foreignRealizedProfitBrl * ForeignFixedRate)
		}
		monthlyFiscal = append(monthlyFiscal, MonthlyFiscalRecord{
			MonthKey:                 mKey,
			Year:                     mKey[:4],
			DueDateIso:               getLastDayOfNextMonthIso(mKey),
			OffExchangeVolumeBrl:     round2(m.offExchangeVolumeBrl),
			DecriptoStatus:           status,
			BrSalesTotalBrl:          round2(m.brSalesTotalBrl),
			BrRealizedProfitBrl:      round2(m.brRealizedProfitBrl),
			BrTaxExempt:              brTaxExempt,
			Darf4600DueBrl:           darf,
			ForeignSalesTotalBrl:     round2(m.foreignSalesTotalBrl),
			ForeignRealizedProfitBrl: round2(m.foreignRealizedProfitBrl),
			ForeignTaxEstimatedBrl:   foreignTax,
		})
	}

	// Annual IRPF Summaries
	yearsSet := map[string]bool{currentYearStr: true}
	for y := range yearlyMap {
		yearsSet[y] = true
	}
	yearsAsc := make([]string, 0, len(yearsSet))
	for y := range yearsSet {
		yearsAsc = append(yearsAsc, y)
	}
	sort.Strings(yearsAsc)

	annualAsc := make([]AnnualIrpfSummary, 0, len(yearsAsc))
	rollingBtc := 0.0
	rollingCost := 0.0

	for _, yr := range yearsAsc {
		yrInt, _ := strconv.Atoi(yr)
		prevYr := strconv.Itoa(yrInt - 1)
		btcStart := rollingBtc
		costStart := rollingCost
		if acc, ok := yearlyMap[yr]; ok {
			rollingBtc = acc.btcSaldoFimAno
			rollingCost = acc.costSaldoFimAno
		}
		btcEnd := rollingBtc
		costEnd := rollingCost
		avgEnd := 0.0
		if btcEnd > 1e-8 {
			avgEnd = costEnd / btcEnd
		}

		exemptProfit := 0.0
		darfTotal := 0.0
		foreignProfit := 0.0
		foreignTax := 0.0
		decriptoCount := 0
		for _, mf := range monthlyFiscal {
			if mf.Year != yr {
				continue
			}
			if mf.BrTaxExempt && mf.BrRealizedProfitBrl > 0 {
				exemptProfit += mf.BrRealizedProfitBrl
			}
			darfTotal += mf.Darf4600DueBrl
			if mf.ForeignRealizedProfitBrl > 0 {
				foreignProfit += mf.ForeignRealizedProfitBrl
			}
			foreignTax += mf.ForeignTaxEstimatedBrl
			if mf.DecriptoStatus != "dispensado" {
				decriptoCount++
			}
		}

		mandatory := costEnd >= IRPFBensDireitosMinCostBRL || costStart >= IRPFBensDireitosMinCostBRL
		disc := fmt.Sprintf("Saldo zerado (0,00000000 BTC) em 31/12/%s.", yr)
		if btcEnd > 0 {
			btcFmt := strings.ReplaceAll(fmt.Sprintf("%.8f", btcEnd), ".", ",")
			disc = fmt.Sprintf(
				"Saldo de %s BTC (Bitcoin), mantido em custódia própria e/ou corretoras conforme histórico de aquisições. Custo total de aquisição em 31/12/%s: %s (preço médio ponderado de %s/BTC).",
				btcFmt, yr, formatBrlPtBR(costEnd), formatBrlPtBR(avgEnd),
			)
		}

		annualAsc = append(annualAsc, AnnualIrpfSummary{
			Year:                  yr,
			PrevYear:              prevYr,
			BtcStartOfYear:        btcStart,
			CostStartOfYearBrl:    round2(costStart),
			BtcEndOfYear:          btcEnd,
			CostEndOfYearBrl:      round2(costEnd),
			AvgCostEndOfYearBrl:   round2(avgEnd),
			MandatoryBensDireitos: mandatory,
			ExemptProfitTotalBrl:  round2(exemptProfit),
			Darf4600TotalBrl:      round2(darfTotal),
			ForeignProfitTotalBrl: round2(foreignProfit),
			ForeignTaxTotalBrl:    round2(foreignTax),
			DecriptoMonthsCount:   decriptoCount,
			DiscriminacaoText:     disc,
		})
	}
	annualIrpfByYear := make([]AnnualIrpfSummary, len(annualAsc))
	for i := range annualAsc {
		annualIrpfByYear[i] = annualAsc[len(annualAsc)-1-i]
	}

	// Evolution Series
	evolutionSeries := make([]EvolutionPoint, 0)
	if len(sorted) > 0 {
		startY, _ := strconv.Atoi(sorted[0].Date[:4])
		startM, _ := strconv.Atoi(sorted[0].Date[5:7])
		endY, _ := strconv.Atoi(todayIso[:4])
		endM, _ := strconv.Atoi(todayIso[5:7])

		monthKeys := make([]string, 0)
		curY, curM := startY, startM
		for curY < endY || (curY == endY && curM <= endM) {
			monthKeys = append(monthKeys, fmt.Sprintf("%04d-%02d", curY, curM))
			curM++
			if curM > 12 {
				curM = 1
				curY++
			}
			if len(monthKeys) > 180 {
				break
			}
		}

		for idx, mKey := range monthKeys {
			isLast := idx == len(monthKeys)-1
			checkpoint := mKey + "-28"
			if isLast {
				checkpoint = todayIso
			}
			btcAcc := 0.0
			netInvAcc := 0.0
			cdiAcc := 0.0
			fallbackPrice := input.Quote.BtcBrl

			for _, e := range sorted {
				d := sliceDate(e.Date)
				if d > checkpoint {
					break
				}
				if e.Date[:7] <= mKey && e.UnitPriceBrl > 0 {
					fallbackPrice = e.UnitPriceBrl
				}
				factor := calcCdiCompoundingFactor(e.Date, checkpoint, annualRate, cdiTable)
				if e.Type == "compra" {
					btcAcc += e.BtcQty
					netInvAcc += e.BrlTotal
					cdiAcc += e.BrlTotal * factor
				} else {
					avgCost := 0.0
					if btcAcc > 0 {
						avgCost = netInvAcc / btcAcc
					}
					sold := math.Min(btcAcc, e.BtcQty)
					btcAcc = math.Max(0, btcAcc-e.BtcQty)
					netInvAcc = math.Max(0, netInvAcc-sold*avgCost)
					cdiAcc = math.Max(0, cdiAcc-e.BrlTotal*factor)
				}
			}

			dayPrice := input.Quote.BtcBrl
			if !isLast {
				dayPrice = getHistoricalPriceNearDate(checkpoint, input.History, fallbackPrice)
			}
			evolutionSeries = append(evolutionSeries, EvolutionPoint{
				Date:        checkpoint,
				Label:       mKey[5:7] + "/" + mKey[:4],
				BtcValueBrl: round2(btcAcc * dayPrice),
				InvestedBrl: round2(netInvAcc),
				CdiBrl:      round2(cdiAcc),
			})
		}
	}

	// Yearly Metrics (newest first)
	yKeys := make([]string, 0, len(yearlyMap))
	for y := range yearlyMap {
		yKeys = append(yKeys, y)
	}
	sort.Sort(sort.Reverse(sort.StringSlice(yKeys)))

	yearlyMetrics := make([]YearlyMetric, 0, len(yKeys))
	for _, yr := range yKeys {
		acc := yearlyMap[yr]
		avgBrl := 0.0
		avgUsd := 0.0
		if acc.btcComprado > 0 {
			avgBrl = acc.aportadoBrl / acc.btcComprado
			avgUsd = acc.usdComprado / acc.btcComprado
		}
		yearlyMetrics = append(yearlyMetrics, YearlyMetric{
			Year:           yr,
			AportadoBrl:    acc.aportadoBrl,
			VendidoBrl:     acc.vendidoBrl,
			BtcComprado:    acc.btcComprado,
			BtcVendido:     acc.btcVendido,
			BtcSaldoFimAno: acc.btcSaldoFimAno,
			AvgPriceBrl:    avgBrl,
			AvgPriceUsd:    avgUsd,
			AportesCount:   acc.aportesCount,
			ValorFimAnoBrl: acc.btcSaldoFimAno * input.Quote.BtcBrl,
		})
	}

	// DCA Consistency & Streak
	cKeys := make([]string, 0, len(consistencyMap))
	for y := range consistencyMap {
		cKeys = append(cKeys, y)
	}
	sort.Sort(sort.Reverse(sort.StringSlice(cKeys)))

	dcaConsistency := make([]DcaConsistencyYear, 0, len(cKeys))
	for _, yr := range cKeys {
		months := consistencyMap[yr]
		active := 0
		for _, ok := range months {
			if ok {
				active++
			}
		}
		dcaConsistency = append(dcaConsistency, DcaConsistencyYear{
			Year:        yr,
			Months:      months,
			ActiveCount: active,
		})
	}

	dcaStreak := 0
	if len(sorted) > 0 {
		checkY, _ := strconv.Atoi(todayIso[:4])
		checkM, _ := strconv.Atoi(todayIso[5:7])
		checkM--
		curMonths := consistencyMap[strconv.Itoa(checkY)]
		if len(curMonths) == 0 || !curMonths[checkM] {
			checkM--
			if checkM < 0 {
				checkM = 11
				checkY--
			}
		}
		for guard := 0; guard < 120; guard++ {
			ms := consistencyMap[strconv.Itoa(checkY)]
			if len(ms) <= checkM || checkM < 0 || !ms[checkM] {
				break
			}
			dcaStreak++
			checkM--
			if checkM < 0 {
				checkM = 11
				checkY--
			}
		}
	}

	// Cushion & Buckets
	cushionBalance := 0.0
	for _, mov := range input.CushionMovements {
		if mov.Kind == "deposito" {
			cushionBalance += mov.AmountBrl
		} else {
			cushionBalance -= mov.AmountBrl
		}
	}
	cushionBalance = math.Max(0, cushionBalance)

	effectiveAth := math.Max(input.Quote.AthBrl, input.Quote.BtcBrl)
	if input.Settings.CustomAthBrl != nil && *input.Settings.CustomAthBrl > 0 {
		effectiveAth = *input.Settings.CustomAthBrl
	}
	drawdownPct := 0.0
	if effectiveAth > 0 {
		drawdownPct = math.Max(0, ((effectiveAth-input.Quote.BtcBrl)/effectiveAth)*100.0)
	}

	unlockedBuckets := make([]BucketTier, 0)
	for _, b := range input.Buckets {
		if drawdownPct >= b.DrawdownPercent && b.ExecutedAt == "" {
			unlockedBuckets = append(unlockedBuckets, b)
		}
	}

	// Realization Plan
	cycleZone := computeCycleZone(drawdownPct)
	realizationTranches := computeRealizationTranches(
		input.SellTranches, currentBtc, avgPriceBrl, remainingCostBrl, input.Quote.BtcBrl, effectiveAth,
	)
	triggeredTranches := make([]RealizationTrancheResult, 0)
	for _, rt := range realizationTranches {
		if rt.Triggered {
			triggeredTranches = append(triggeredTranches, rt)
		}
	}

	monthlyBtcBrl := 0.0
	if input.DcaPlan != nil {
		monthlyBtcBrl = math.Max(0, input.DcaPlan.MonthlyBrl) * (math.Max(0, input.DcaPlan.BtcPercent) / 100.0)
	}
	scenarioRows := simulateScenarios(monthlyBtcBrl, input.Settings.AnnualCdiPercent)

	// Alerts
	activeAlerts := make([]StackrAlert, 0)
	if input.Settings.AlertsEnabled {
		for _, b := range unlockedBuckets {
			if b.AlertEnabled {
				activeAlerts = append(activeAlerts, StackrAlert{
					ID:          "alert-" + b.ID,
					Kind:        "bucket",
					Title:       b.Label + " liberado",
					Description: fmt.Sprintf("BTC está %.1f%% abaixo da máxima (gatilho -%.0f%%).", drawdownPct, b.DrawdownPercent),
					ActionTab:   "buckets",
				})
			}
		}
		for _, rt := range triggeredTranches {
			if rt.Tranche.AlertEnabled {
				activeAlerts = append(activeAlerts, StackrAlert{
					ID:          "alert-" + rt.Tranche.ID,
					Kind:        "realization",
					Title:       rt.Tranche.Label + " atingida",
					Description: fmt.Sprintf("BTC alcançou o preço-gatilho de R$ %s. Venda planejada: %.0f%% da posição.", formatIntPtBR(rt.TriggerPriceBrl), rt.EffectiveSellPercent),
					ActionTab:   "realization",
				})
			}
		}
	}

	existingTxids := make(map[string]bool)
	for _, e := range input.Entries {
		id := strings.ToLower(strings.TrimSpace(e.Txid))
		if id != "" {
			existingTxids[id] = true
		}
	}
	for _, w := range input.Wallets {
		missing := 0
		for _, tx := range w.Txs {
			if tx.NetSats > 0 && !existingTxids[strings.ToLower(tx.Txid)] {
				missing++
			}
		}
		if missing > 0 {
			activeAlerts = append(activeAlerts, StackrAlert{
				ID:          "alert-wallet-" + w.ID,
				Kind:        "wallet",
				Title:       fmt.Sprintf("%s: %d recebimento(s) pendente(s)", w.Label, missing),
				Description: "Existem transações recebidas on-chain ainda não incorporadas em Aportes.",
				ActionTab:   "wallets",
			})
		}
	}
	for _, fm := range monthlyFiscal {
		if fm.Darf4600DueBrl > 0 {
			activeAlerts = append(activeAlerts, StackrAlert{
				ID:          "alert-darf-" + fm.MonthKey,
				Kind:        "fiscal",
				Title:       "DARF 4600 apurado em " + fm.MonthKey,
				Description: fmt.Sprintf("Vendas acima de R$ 35 mil no mês com imposto estimado de R$ %s.", strings.ReplaceAll(fmt.Sprintf("%.2f", fm.Darf4600DueBrl), ".", ",")),
				ActionTab:   "fiscal",
			})
		} else if fm.DecriptoStatus == "obrigatorio_35k" {
			activeAlerts = append(activeAlerts, StackrAlert{
				ID:          "alert-decripto-" + fm.MonthKey,
				Kind:        "fiscal",
				Title:       "Obrigação DeCripto em " + fm.MonthKey,
				Description: "Movimentação fora de corretora nacional superou R$ 35 mil no mês.",
				ActionTab:   "fiscal",
			})
		}
	}

	var firstEntryYear *string
	if len(sorted) > 0 && len(sorted[0].Date) >= 4 {
		fy := sorted[0].Date[:4]
		firstEntryYear = &fy
	}

	return EngineResult{
		CurrentBtc:             currentBtc,
		CurrentSats:            currentSats,
		CurrentValueBrl:        currentValueBrl,
		CurrentValueUsd:        currentValueUsd,
		GrossInvestedBrl:       grossInvestedBrl,
		RemainingCostBrl:       remainingCostBrl,
		RemainingCostUsd:       remainingCostUsd,
		AvgPriceBrl:            avgPriceBrl,
		AvgPriceUsd:            avgPriceUsd,
		AvgPriceVsTodayPct:     avgPriceVsTodayPct,
		AppreciationBrl:        appreciationBrl,
		AppreciationPct:        appreciationPct,
		CdiEquivalentBrl:       cdiEquivalentBrl,
		VsCdiDiffBrl:           vsCdiDiffBrl,
		AnnualizedReturnPct:    annualizedReturnPct,
		BuysCount:              buysCount,
		SellsCount:             sellsCount,
		FirstEntryYear:         firstEntryYear,
		CushionBalanceBrl:      cushionBalance,
		EffectiveAthBrl:        effectiveAth,
		DrawdownFromAthPct:     drawdownPct,
		UnlockedBucketsCount:   len(unlockedBuckets),
		CycleZone:              cycleZone,
		RealizationTranches:    realizationTranches,
		TriggeredTranchesCount: len(triggeredTranches),
		ScenarioRows:           scenarioRows,
		EvolutionSeries:        evolutionSeries,
		YearlyMetrics:          yearlyMetrics,
		DcaConsistency:         dcaConsistency,
		DcaStreakMonths:        dcaStreak,
		MonthlyFiscal:          monthlyFiscal,
		AnnualIrpfByYear:       annualIrpfByYear,
		ActiveAlerts:           activeAlerts,
	}
}
