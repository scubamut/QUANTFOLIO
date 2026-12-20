export type Frequency = 'daily' | 'weekly' | 'monthly';

export type PresetKey = 'aggressive' | 'moderate' | 'conservative' | 'custom';

export type PortfolioSide = 'us' | 'eqt';

export type IndicatorKey =
  | 'SMA'
  | 'EMA'
  | 'ADX'
  | 'MACD'
  | 'RSI'
  | 'ROC'
  | 'PPO'
  | 'TRIX'
  | 'AROON'
  | 'Chandelier'
  | 'STOCH';

export interface UsToEqtMapping {
  no: number;
  usSymbol: string;
  eqtSymbol: string;
  usYahooSymbol: string;
  eqtYahooSymbol: string;
  name: string;
  isin: string;
  ocfPct: number;
  ocfLabel: string;
  assetClass: string;
  assetGroup: 'US Equities' | 'International Equities' | 'Fixed Income' | 'Real Estate & Alts' | 'Factors & Thematic';
}

export interface EtfInfo {
  symbol: string;
  name: string;
  category: string;
  expenseRatio: string;
  eqtSymbol?: string;
  eqtYahooSymbol?: string;
  isin?: string;
  ocfPct?: number;
}

export interface BenchmarkInfo {
  symbol: string;
  name: string;
}

export interface IndicatorMeta {
  key: IndicatorKey;
  name: string;
  shortLabel: string;
  unit: string;
  overlayType: 'price' | 'oscillator';
  signalLevels: { value: number; label: string; color: string }[];
  signalRuleSummary: string;
}

export interface PresetConfig {
  key: PresetKey;
  label: string;
  description: string;
  allocations: Record<string, number>; // percentages 0-100
  defaultIndicatorWindow: number;
}

export interface OhlcBar {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SymbolMarketMeta {
  currency: string;
  originalCurrency: string;
  exchange: string;
  fxConverted: boolean;
}

export interface MarketDataResponse {
  series: Record<string, OhlcBar[]>;
  meta?: Record<string, SymbolMarketMeta>;
  fetchedAt: string;
  frequency: Frequency;
  missingSymbols: string[];
  errors?: Record<string, string>;
}

export interface SignalEvent {
  date: string;
  type: 'buy' | 'sell';
  reason: string;
  indicatorValue: number;
  portfolioPct: number;
}

export interface RebalanceEvent {
  date: string;
  reason: 'scheduled' | 'threshold';
  maxDriftPct: number;
}

export interface ChartPoint {
  date: string;
  portfolioPct: number;
  portfolioValue: number;
  benchmarkPct?: number;
  benchmarkValue?: number;
  indicator?: number | null;
  indicatorSignal?: number | null;
  drawdownPct: number;
  benchmarkDrawdownPct?: number;
  rollingReturnPct?: number | null;
  rollingVolatilityPct?: number | null;
  rollingSharpe?: number | null;
  benchmarkRollingReturnPct?: number | null;
  benchmarkRollingVolatilityPct?: number | null;
  benchmarkRollingSharpe?: number | null;
  signal?: 'buy' | 'sell' | null;
  rebalanced?: boolean;
  etfPcts: Record<string, number>;
  [key: string]: unknown;
}

export interface RiskMetrics {
  totalReturnPct: number;
  cagrPct: number;
  annualizedVolatilityPct: number;
  sharpeRatio: number;
  sortinoRatio: number;
  var95Pct: number;
  cvar95Pct: number;
  maxDrawdownPct: number;
  calmarRatio: number;
  bestPeriodPct: number;
  worstPeriodPct: number;
  positivePeriodsPct: number;
  rebalanceCount: number;
  betaVsBenchmark: number | null;
  alphaAnnualizedPct: number | null;
  correlationVsBenchmark: number | null;
}

export interface HoldingSummary {
  symbol: string;
  name: string;
  category: string;
  targetWeightPct: number;
  endingWeightPct: number;
  driftPct: number;
  totalReturnPct: number;
  annualizedVolPct: number;
  sharpeRatio: number;
  contributionPct: number;
}

export interface PortfolioAnalyticsResult {
  points: ChartPoint[];
  signals: SignalEvent[];
  rebalanceEvents: RebalanceEvent[];
  portfolioRisk: RiskMetrics;
  benchmarkRisk: RiskMetrics | null;
  holdings: HoldingSummary[];
  indicatorName: string;
  dateRangeLabel: string;
}

export interface ComparisonChartPoint {
  date: string;
  usPct: number;
  usValue: number;
  eqtPct: number;
  eqtValue: number;
  spreadPct: number; // eqtPct - usPct
  benchmarkPct?: number;
  benchmarkValue?: number;
  usDrawdownPct: number;
  eqtDrawdownPct: number;
  benchmarkDrawdownPct?: number;
  usRollingReturnPct: number | null;
  eqtRollingReturnPct: number | null;
  rollingSpreadPct: number | null;
  rollingTrackingErrorPct: number | null;
  usRollingSharpe: number | null;
  eqtRollingSharpe: number | null;
  usRebalanced: boolean;
  eqtRebalanced: boolean;
  [key: string]: unknown;
}

export interface ComparisonMetrics {
  cumulativeSpreadPct: number; // eqtTotalReturn - usTotalReturn
  annualizedTrackingDiffPct: number; // eqtCagr - usCagr
  trackingErrorPct: number; // annualized stdDev(r_eqt - r_us) * 100
  correlation: number; // Pearson correlation between US & EQT returns
  rSquared: number;
  betaEqtToUs: number;
  informationRatio: number;
  endingValueDeltaUsd: number; // eqtEndingVal - usEndingVal on $10k
  weightedEqtOcfPct: number;
  sharpeDelta: number;
  volatilityDeltaPct: number;
  maxDrawdownDeltaPct: number;
  commonSessions: number;
}

export interface PairedHoldingComparison {
  usSymbol: string;
  eqtSymbol: string;
  eqtYahooSymbol: string;
  name: string;
  isin: string;
  assetClass: string;
  ocfPct: number;
  ocfLabel: string;
  targetWeightPct: number;
  usTotalReturnPct: number;
  eqtTotalReturnPct: number;
  returnSpreadPct: number; // eqt - us
  usAnnualizedVolPct: number;
  eqtAnnualizedVolPct: number;
  pairCorrelation: number | null;
  pairTrackingErrorPct: number | null;
  usSharpe: number;
  eqtSharpe: number;
  fxConverted: boolean;
  originalCurrency: string;
}

export interface UsVsEqtComparisonResult {
  usResult: PortfolioAnalyticsResult;
  eqtResult: PortfolioAnalyticsResult;
  points: ComparisonChartPoint[];
  metrics: ComparisonMetrics;
  pairedHoldings: PairedHoldingComparison[];
  dateRangeLabel: string;
  missingEqtSymbols: string[];
  missingUsSymbols: string[];
}
