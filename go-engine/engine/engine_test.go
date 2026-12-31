package engine

import (
	"math"
	"testing"
)

func almostEqual(a, b, tol float64) bool {
	return math.Abs(a-b) <= tol
}

func TestWeightedAverageAndDailyCdi(t *testing.T) {
	input := EngineInput{
		TodayIso: "2026-06-10",
		Quote: MarketQuote{
			BtcBrl: 400000,
			BtcUsd: 70000,
			UsdBrl: 5.71,
			AthBrl: 500000,
		},
		Settings: StackrSettings{
			AnnualCdiPercent: 12.0,
			AlertsEnabled:    true,
		},
		Entries: []BitcoinEntry{
			{ID: "1", Date: "2026-06-01", Type: "compra", BrlTotal: 1000, BtcQty: 0.005, UnitPriceBrl: 200000, Venue: "br_exchange"},
			{ID: "2", Date: "2026-06-05", Type: "compra", BrlTotal: 3000, BtcQty: 0.005, UnitPriceBrl: 600000, Venue: "br_exchange"},
		},
		CdiHistory: []HistoricalCdiPoint{
			{Date: "2026-06-01", DailyRatePct: 0.05},
			{Date: "2026-06-02", DailyRatePct: 0.05},
			{Date: "2026-06-05", DailyRatePct: 0.05},
			{Date: "2026-06-10", DailyRatePct: 0.05},
		},
		Buckets: []BucketTier{
			{ID: "b1", Label: "Balde 15%", DrawdownPercent: 15, AllocationPercent: 25, AlertEnabled: true},
		},
	}

	res := RunBitcoinEngine(input)
	if !almostEqual(res.CurrentBtc, 0.01, 1e-8) {
		t.Fatalf("expected 0.01 BTC, got %.8f", res.CurrentBtc)
	}
	if !almostEqual(res.AvgPriceBrl, 400000, 0.01) {
		t.Fatalf("expected avg price 400000, got %.2f", res.AvgPriceBrl)
	}
	if res.CdiEquivalentBrl <= 4000 {
		t.Fatalf("expected CDI equivalent > 4000, got %.2f", res.CdiEquivalentBrl)
	}
	if res.UnlockedBucketsCount != 1 {
		t.Fatalf("expected 1 unlocked bucket at 20%% drawdown, got %d", res.UnlockedBucketsCount)
	}
}

func TestFiscalRulesDarfDecriptoForeign(t *testing.T) {
	input := EngineInput{
		TodayIso: "2026-06-15",
		Quote: MarketQuote{
			BtcBrl: 450000,
			BtcUsd: 78000,
			UsdBrl: 5.75,
			AthBrl: 500000,
		},
		Settings: StackrSettings{
			AnnualCdiPercent: 13.65,
			AlertsEnabled:    true,
		},
		Entries: []BitcoinEntry{
			{ID: "buy1", Date: "2026-01-10", Type: "compra", BrlTotal: 20000, BtcQty: 0.1, UnitPriceBrl: 200000, Venue: "br_exchange"},
			{ID: "sellBr", Date: "2026-03-10", Type: "venda", BrlTotal: 40000, BtcQty: 0.05, UnitPriceBrl: 800000, Venue: "br_exchange"},
			{ID: "sellFx", Date: "2026-03-15", Type: "venda", BrlTotal: 10000, BtcQty: 0.02, UnitPriceBrl: 500000, Venue: "foreign_exchange"},
		},
	}

	res := RunBitcoinEngine(input)
	var mar *MonthlyFiscalRecord
	for i := range res.MonthlyFiscal {
		if res.MonthlyFiscal[i].MonthKey == "2026-03" {
			mar = &res.MonthlyFiscal[i]
		}
	}
	if mar == nil {
		t.Fatalf("expected 2026-03 fiscal record")
	}
	if mar.BrTaxExempt {
		t.Fatalf("expected non-exempt BR sales > 35k")
	}
	// Cost basis of 0.05 BTC = 10,000; profit = 30,000; 15% DARF = 4,500
	if !almostEqual(mar.Darf4600DueBrl, 4500, 0.01) {
		t.Fatalf("expected DARF 4500, got %.2f", mar.Darf4600DueBrl)
	}
	// Foreign cost basis of 0.02 BTC = 4,000; profit = 6,000; 15% = 900
	if !almostEqual(mar.ForeignTaxEstimatedBrl, 900, 0.01) {
		t.Fatalf("expected foreign tax 900, got %.2f", mar.ForeignTaxEstimatedBrl)
	}
}

func TestProgressiveTaxBrackets(t *testing.T) {
	tax := CalcProgressiveCapitalGainTaxBrl(6_000_000)
	expected := 5_000_000*0.15 + 1_000_000*0.175
	if !almostEqual(tax, expected, 0.01) {
		t.Fatalf("expected %.2f, got %.2f", expected, tax)
	}
}
