package engine

const (
	SatsPerBTC                             = 100_000_000
	DecriptoIN1888BRL                      = 30_000.0
	Decripto2291AndCapitalGainExemptBRL    = 35_000.0
	IRPFBensDireitosMinCostBRL             = 5_000.0
	ForeignFixedRate                       = 0.15
)

type BitcoinEntry struct {
	ID           string  `json:"id"`
	Date         string  `json:"date"`
	Type         string  `json:"type"`
	BrlTotal     float64 `json:"brlTotal"`
	BtcQty       float64 `json:"btcQty"`
	UnitPriceBrl float64 `json:"unitPriceBrl"`
	UnitPriceUsd float64 `json:"unitPriceUsd"`
	UsdBrlAtDate float64 `json:"usdBrlAtDate"`
	FeeBrl       float64 `json:"feeBrl,omitempty"`
	Source       string  `json:"source"`
	Venue        string  `json:"venue,omitempty"`
	Platform     string  `json:"platform,omitempty"`
	Notes        string  `json:"notes,omitempty"`
	Txid         string  `json:"txid,omitempty"`
	WalletID     string  `json:"walletId,omitempty"`
}

type DcaPlan struct {
	MonthlyBrl     float64 `json:"monthlyBrl"`
	DayOfMonth     int     `json:"dayOfMonth"`
	BtcPercent     float64 `json:"btcPercent"`
	CushionPercent float64 `json:"cushionPercent"`
}

type OnChainTxRecord struct {
	Txid         string `json:"txid"`
	Date         string `json:"date"`
	Timestamp    int64  `json:"timestamp"`
	SatsReceived int64  `json:"satsReceived"`
	SatsSent     int64  `json:"satsSent"`
	NetSats      int64  `json:"netSats"`
	Confirmed    bool   `json:"confirmed"`
	Address      string `json:"address,omitempty"`
}

type BitcoinWallet struct {
	ID                 string            `json:"id"`
	Label              string            `json:"label"`
	Descriptor         string            `json:"descriptor"`
	Kind               string            `json:"kind"`
	WalletModel        string            `json:"walletModel"`
	ScriptLabel        string            `json:"scriptLabel"`
	BalanceSats        int64             `json:"balanceSats"`
	UsedAddressesCount int               `json:"usedAddressesCount"`
	LastSyncedAt       string            `json:"lastSyncedAt,omitempty"`
	Txs                []OnChainTxRecord `json:"txs"`
	SyncError          string            `json:"syncError,omitempty"`
}

type LiquidityMovement struct {
	ID        string  `json:"id"`
	Date      string  `json:"date"`
	Kind      string  `json:"kind"`
	AmountBrl float64 `json:"amountBrl"`
	BucketID  string  `json:"bucketId,omitempty"`
	Notes     string  `json:"notes,omitempty"`
}

type BucketTier struct {
	ID                string  `json:"id"`
	Label             string  `json:"label"`
	DrawdownPercent   float64 `json:"drawdownPercent"`
	AllocationPercent float64 `json:"allocationPercent"`
	AlertEnabled      bool    `json:"alertEnabled"`
	ExecutedAt        string  `json:"executedAt,omitempty"`
}

type SellTranche struct {
	ID           string  `json:"id"`
	Label        string  `json:"label"`
	Kind         string  `json:"kind"`
	GainPercent  float64 `json:"gainPercent"`
	SellPercent  float64 `json:"sellPercent"`
	AlertEnabled bool    `json:"alertEnabled"`
	ExecutedAt   string  `json:"executedAt,omitempty"`
}

type RealizationTrancheResult struct {
	Tranche                           SellTranche `json:"tranche"`
	TriggerPriceBrl                   float64     `json:"triggerPriceBrl"`
	Triggered                         bool        `json:"triggered"`
	EffectiveSellPercent              float64     `json:"effectiveSellPercent"`
	BtcToSell                         float64     `json:"btcToSell"`
	SatsToSell                        int64       `json:"satsToSell"`
	EstimatedBrl                      float64     `json:"estimatedBrl"`
	CumulativeRecoveredBrl            float64     `json:"cumulativeRecoveredBrl"`
	CumulativeRecoveredPctOfPrincipal float64     `json:"cumulativeRecoveredPctOfPrincipal"`
}

type ScenarioRow struct {
	AnnualRatePct float64 `json:"annualRatePct"`
	Years         int     `json:"years"`
	InvestedBrl   float64 `json:"investedBrl"`
	BtcFinalBrl   float64 `json:"btcFinalBrl"`
	BtcProfitBrl  float64 `json:"btcProfitBrl"`
	CdiFinalBrl   float64 `json:"cdiFinalBrl"`
	CdiProfitBrl  float64 `json:"cdiProfitBrl"`
	DiffBrl       float64 `json:"diffBrl"`
}

type MarketQuote struct {
	BtcBrl             float64 `json:"btcBrl"`
	BtcUsd             float64 `json:"btcUsd"`
	UsdBrl             float64 `json:"usdBrl"`
	UsdBrlSource       string  `json:"usdBrlSource,omitempty"`
	AthUsd             float64 `json:"athUsd"`
	AthBrl             float64 `json:"athBrl"`
	CdiAnnualPercent   float64 `json:"cdiAnnualPercent,omitempty"`
	SelicAnnualPercent float64 `json:"selicAnnualPercent,omitempty"`
	IpcaAnnualPercent  float64 `json:"ipcaAnnualPercent,omitempty"`
	CdiSource          string  `json:"cdiSource,omitempty"`
	Source             string  `json:"source"`
	UpdatedAt          string  `json:"updatedAt"`
}

type HistoricalPricePoint struct {
	Date   string  `json:"date"`
	BtcBrl float64 `json:"btcBrl"`
	BtcUsd float64 `json:"btcUsd"`
}

type HistoricalCdiPoint struct {
	Date         string  `json:"date"`
	DailyRatePct float64 `json:"dailyRatePct"`
}

type StackrSettings struct {
	AnnualCdiPercent  float64  `json:"annualCdiPercent"`
	AutoSyncCdi       *bool    `json:"autoSyncCdi,omitempty"`
	CdiSourceLabel    string   `json:"cdiSourceLabel,omitempty"`
	CustomAthBrl      *float64 `json:"customAthBrl"`
	AlertsEnabled     bool     `json:"alertsEnabled"`
	DismissedAlertIds []string `json:"dismissedAlertIds,omitempty"`
}

type EngineInput struct {
	Entries          []BitcoinEntry         `json:"entries"`
	Quote            MarketQuote            `json:"quote"`
	History          []HistoricalPricePoint `json:"history"`
	CdiHistory       []HistoricalCdiPoint   `json:"cdiHistory,omitempty"`
	Wallets          []BitcoinWallet        `json:"wallets"`
	CushionMovements []LiquidityMovement    `json:"cushionMovements"`
	Buckets          []BucketTier           `json:"buckets"`
	Settings         StackrSettings         `json:"settings"`
	SellTranches     []SellTranche          `json:"sellTranches,omitempty"`
	DcaPlan          *DcaPlan               `json:"dcaPlan,omitempty"`
	TodayIso         string                 `json:"todayIso,omitempty"`
}

type EvolutionPoint struct {
	Date        string  `json:"date"`
	Label       string  `json:"label"`
	BtcValueBrl float64 `json:"btcValueBrl"`
	InvestedBrl float64 `json:"investedBrl"`
	CdiBrl      float64 `json:"cdiBrl"`
}

type YearlyMetric struct {
	Year           string  `json:"year"`
	AportadoBrl    float64 `json:"aportadoBrl"`
	VendidoBrl     float64 `json:"vendidoBrl"`
	BtcComprado    float64 `json:"btcComprado"`
	BtcVendido     float64 `json:"btcVendido"`
	BtcSaldoFimAno float64 `json:"btcSaldoFimAno"`
	AvgPriceBrl    float64 `json:"avgPriceBrl"`
	AvgPriceUsd    float64 `json:"avgPriceUsd"`
	AportesCount   int     `json:"aportesCount"`
	ValorFimAnoBrl float64 `json:"valorFimAnoBrl"`
}

type DcaConsistencyYear struct {
	Year        string `json:"year"`
	Months      []bool `json:"months"`
	ActiveCount int    `json:"activeCount"`
}

type StackrAlert struct {
	ID          string `json:"id"`
	Kind        string `json:"kind"`
	Title       string `json:"title"`
	Description string `json:"description"`
	ActionTab   string `json:"actionTab"`
}

type MonthlyFiscalRecord struct {
	MonthKey               string  `json:"monthKey"`
	Year                   string  `json:"year"`
	DueDateIso             string  `json:"dueDateIso"`
	OffExchangeVolumeBrl   float64 `json:"offExchangeVolumeBrl"`
	DecriptoStatus         string  `json:"decriptoStatus"`
	BrSalesTotalBrl        float64 `json:"brSalesTotalBrl"`
	BrRealizedProfitBrl    float64 `json:"brRealizedProfitBrl"`
	BrTaxExempt            bool    `json:"brTaxExempt"`
	Darf4600DueBrl         float64 `json:"darf4600DueBrl"`
	ForeignSalesTotalBrl   float64 `json:"foreignSalesTotalBrl"`
	ForeignRealizedProfitBrl float64 `json:"foreignRealizedProfitBrl"`
	ForeignTaxEstimatedBrl float64 `json:"foreignTaxEstimatedBrl"`
}

type AnnualIrpfSummary struct {
	Year                  string  `json:"year"`
	PrevYear              string  `json:"prevYear"`
	BtcStartOfYear        float64 `json:"btcStartOfYear"`
	CostStartOfYearBrl    float64 `json:"costStartOfYearBrl"`
	BtcEndOfYear          float64 `json:"btcEndOfYear"`
	CostEndOfYearBrl      float64 `json:"costEndOfYearBrl"`
	AvgCostEndOfYearBrl   float64 `json:"avgCostEndOfYearBrl"`
	MandatoryBensDireitos bool    `json:"mandatoryBensDireitos"`
	ExemptProfitTotalBrl  float64 `json:"exemptProfitTotalBrl"`
	Darf4600TotalBrl      float64 `json:"darf4600TotalBrl"`
	ForeignProfitTotalBrl float64 `json:"foreignProfitTotalBrl"`
	ForeignTaxTotalBrl    float64 `json:"foreignTaxTotalBrl"`
	DecriptoMonthsCount   int     `json:"decriptoMonthsCount"`
	DiscriminacaoText     string  `json:"discriminacaoText"`
}

type EngineResult struct {
	CurrentBtc             float64                    `json:"currentBtc"`
	CurrentSats            int64                      `json:"currentSats"`
	CurrentValueBrl        float64                    `json:"currentValueBrl"`
	CurrentValueUsd        float64                    `json:"currentValueUsd"`
	GrossInvestedBrl       float64                    `json:"grossInvestedBrl"`
	RemainingCostBrl       float64                    `json:"remainingCostBrl"`
	RemainingCostUsd       float64                    `json:"remainingCostUsd"`
	AvgPriceBrl            float64                    `json:"avgPriceBrl"`
	AvgPriceUsd            float64                    `json:"avgPriceUsd"`
	AvgPriceVsTodayPct     float64                    `json:"avgPriceVsTodayPct"`
	AppreciationBrl        float64                    `json:"appreciationBrl"`
	AppreciationPct        float64                    `json:"appreciationPct"`
	CdiEquivalentBrl       float64                    `json:"cdiEquivalentBrl"`
	VsCdiDiffBrl           float64                    `json:"vsCdiDiffBrl"`
	AnnualizedReturnPct    float64                    `json:"annualizedReturnPct"`
	BuysCount              int                        `json:"buysCount"`
	SellsCount             int                        `json:"sellsCount"`
	FirstEntryYear         *string                    `json:"firstEntryYear"`
	CushionBalanceBrl      float64                    `json:"cushionBalanceBrl"`
	EffectiveAthBrl        float64                    `json:"effectiveAthBrl"`
	DrawdownFromAthPct     float64                    `json:"drawdownFromAthPct"`
	UnlockedBucketsCount   int                        `json:"unlockedBucketsCount"`
	CycleZone              string                     `json:"cycleZone"`
	RealizationTranches    []RealizationTrancheResult `json:"realizationTranches"`
	TriggeredTranchesCount int                        `json:"triggeredTranchesCount"`
	ScenarioRows           []ScenarioRow              `json:"scenarioRows"`
	EvolutionSeries        []EvolutionPoint           `json:"evolutionSeries"`
	YearlyMetrics          []YearlyMetric             `json:"yearlyMetrics"`
	DcaConsistency         []DcaConsistencyYear       `json:"dcaConsistency"`
	DcaStreakMonths        int                        `json:"dcaStreakMonths"`
	MonthlyFiscal          []MonthlyFiscalRecord      `json:"monthlyFiscal"`
	AnnualIrpfByYear       []AnnualIrpfSummary        `json:"annualIrpfByYear"`
	ActiveAlerts           []StackrAlert              `json:"activeAlerts"`
}
