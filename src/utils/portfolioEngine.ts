import { buildEtfCatalog, EQT_ETF_MAP, ETF_MAP, INDICATORS } from '../data/etfCatalog.ts';
import { resolveMappingForUs, US_TO_EQT_MAPPINGS } from '../data/usToEqtMap.ts';
import type {
  ChartPoint,
  ComparisonChartPoint,
  ComparisonMetrics,
  Frequency,
  HoldingSummary,
  IndicatorKey,
  OhlcBar,
  PairedHoldingComparison,
  PortfolioAnalyticsResult,
  RebalanceEvent,
  RiskMetrics,
  SymbolMarketMeta,
  UsToEqtMapping,
  UsVsEqtComparisonResult,
} from '../types/portfolio.ts';
import { computeTechnicalIndicator, type IndicatorSeriesBar } from './indicators.ts';

const INITIAL_CAPITAL = 10000;
const RISK_FREE_RATE_ANNUAL = 0.04;

function periodsPerYear(frequency: Frequency): number {
  if (frequency === 'daily') return 252;
  if (frequency === 'weekly') return 52;
  return 12;
}

function monthsToPeriods(months: number, frequency: Frequency): number {
  if (frequency === 'daily') return Math.max(2, Math.round(months * 21));
  if (frequency === 'weekly') return Math.max(2, Math.round((months * 52) / 12));
  return Math.max(2, Math.round(months));
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i];
  return sum / arr.length;
}

function stdDev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const avg = mean(arr);
  let sumSq = 0;
  for (let i = 0; i < arr.length; i++) {
    const diff = arr[i] - avg;
    sumSq += diff * diff;
  }
  return Math.sqrt(sumSq / (arr.length - 1));
}

function pearsonCorrelation(a: number[], b: number[]): number | null {
  if (a.length !== b.length || a.length < 3) return null;
  const mA = mean(a);
  const mB = mean(b);
  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - mA;
    const db = b[i] - mB;
    cov += da * db;
    varA += da * da;
    varB += db * db;
  }
  if (varA <= 0 || varB <= 0) return null;
  return cov / Math.sqrt(varA * varB);
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (idx - lower);
}

function monthsBetween(startIso: string, endIso: string): number {
  const s = new Date(`${startIso}T00:00:00Z`);
  const e = new Date(`${endIso}T00:00:00Z`);
  return (
    (e.getUTCFullYear() - s.getUTCFullYear()) * 12 +
    (e.getUTCMonth() - s.getUTCMonth()) +
    (e.getUTCDate() - s.getUTCDate()) / 30.4375
  );
}

function computeRiskMetrics(
  values: number[],
  returns: number[],
  dates: string[],
  frequency: Frequency,
  rebalanceCount: number,
  benchmarkReturns: number[] | null
): RiskMetrics {
  const ppy = periodsPerYear(frequency);
  const rfPerPeriod = RISK_FREE_RATE_ANNUAL / ppy;

  const firstVal = values[0] || INITIAL_CAPITAL;
  const lastVal = values[values.length - 1] || INITIAL_CAPITAL;
  const totalReturnPct = ((lastVal - firstVal) / firstVal) * 100;

  const yearsElapsed =
    dates.length >= 2
      ? Math.max(
          1 / 365,
          (Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) /
            (365.25 * 86400 * 1000)
        )
      : 1;
  const cagrPct =
    lastVal > 0 && firstVal > 0
      ? (Math.pow(lastVal / firstVal, 1 / yearsElapsed) - 1) * 100
      : 0;

  const volPeriod = stdDev(returns);
  const annualizedVolatilityPct = volPeriod * Math.sqrt(ppy) * 100;

  const excess = returns.map((r) => r - rfPerPeriod);
  const sharpeRatio = volPeriod > 0 ? (mean(excess) / volPeriod) * Math.sqrt(ppy) : 0;

  const downsideDiffs = returns
    .filter((r) => r < rfPerPeriod)
    .map((r) => r - rfPerPeriod);
  const downsideDev =
    downsideDiffs.length > 0
      ? Math.sqrt(downsideDiffs.reduce((acc, d) => acc + d * d, 0) / returns.length)
      : 0;
  const sortinoRatio =
    downsideDev > 0 ? (mean(excess) / downsideDev) * Math.sqrt(ppy) : 0;

  const var95 = percentile(returns, 5);
  const tailReturns = returns.filter((r) => r <= var95);
  const cvar95 = tailReturns.length > 0 ? mean(tailReturns) : var95;

  let peak = values[0] || 1;
  let maxDd = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] > peak) peak = values[i];
    const dd = (values[i] - peak) / peak;
    if (dd < maxDd) maxDd = dd;
  }
  const maxDrawdownPct = maxDd * 100;
  const calmarRatio = maxDrawdownPct < 0 ? cagrPct / Math.abs(maxDrawdownPct) : 0;

  const bestPeriodPct = returns.length > 0 ? Math.max(...returns) * 100 : 0;
  const worstPeriodPct = returns.length > 0 ? Math.min(...returns) * 100 : 0;
  const positivePeriodsPct =
    returns.length > 0
      ? (returns.filter((r) => r > 0).length / returns.length) * 100
      : 0;

  let betaVsBenchmark: number | null = null;
  let alphaAnnualizedPct: number | null = null;
  let correlationVsBenchmark: number | null = null;

  if (
    benchmarkReturns &&
    benchmarkReturns.length === returns.length &&
    returns.length >= 3
  ) {
    const mP = mean(returns);
    const mB = mean(benchmarkReturns);
    let cov = 0;
    let varB = 0;
    let varP = 0;
    for (let i = 0; i < returns.length; i++) {
      const dp = returns[i] - mP;
      const db = benchmarkReturns[i] - mB;
      cov += dp * db;
      varB += db * db;
      varP += dp * dp;
    }
    if (varB > 0) {
      betaVsBenchmark = cov / varB;
      const alphaPeriod = mP - rfPerPeriod - betaVsBenchmark * (mB - rfPerPeriod);
      alphaAnnualizedPct = alphaPeriod * ppy * 100;
    }
    if (varB > 0 && varP > 0) {
      correlationVsBenchmark = cov / Math.sqrt(varB * varP);
    }
  }

  return {
    totalReturnPct,
    cagrPct,
    annualizedVolatilityPct,
    sharpeRatio,
    sortinoRatio,
    var95Pct: var95 * 100,
    cvar95Pct: cvar95 * 100,
    maxDrawdownPct,
    calmarRatio,
    bestPeriodPct,
    worstPeriodPct,
    positivePeriodsPct,
    rebalanceCount,
    betaVsBenchmark,
    alphaAnnualizedPct,
    correlationVsBenchmark,
  };
}

export interface AnalyticsParams {
  series: Record<string, OhlcBar[]>;
  allocations: Record<string, number>; // keyed by Yahoo symbol, percentages summing to 100
  benchmarkSymbol: string;
  frequency: Frequency;
  indicator: IndicatorKey;
  indicatorWindow: number;
  rebalanceThresholdPct: number;
  rebalancePeriodMonths: number;
  rollingWindowMonths: number;
  allowedDates?: Set<string>;
  displaySymbolMap?: Record<string, string>;
  mappings?: UsToEqtMapping[];
}

export function runPortfolioAnalytics(
  params: AnalyticsParams
): PortfolioAnalyticsResult | null {
  const {
    series,
    allocations,
    benchmarkSymbol,
    frequency,
    indicator,
    indicatorWindow,
    rebalanceThresholdPct,
    rebalancePeriodMonths,
    rollingWindowMonths,
    allowedDates,
    displaySymbolMap,
    mappings,
  } = params;

  const activeSymbols = Object.entries(allocations)
    .filter(([, weight]) => weight > 0)
    .map(([sym]) => sym)
    .filter((sym) => Array.isArray(series[sym]) && series[sym].length > 1);

  if (activeSymbols.length === 0) {
    return null;
  }

  const allRelevantSymbols = Array.from(
    new Set([
      ...activeSymbols,
      ...(series[benchmarkSymbol]?.length ? [benchmarkSymbol] : []),
    ])
  );

  const mapsBySymbol: Record<string, Map<string, OhlcBar>> = {};
  for (const sym of allRelevantSymbols) {
    const map = new Map<string, OhlcBar>();
    for (const bar of series[sym] ?? []) {
      map.set(bar.date, bar);
    }
    mapsBySymbol[sym] = map;
  }

  // Common trading dates across all active portfolio symbols (and optional external calendar intersection)
  const dateSet = new Set<string>(series[activeSymbols[0]].map((b) => b.date));
  for (let i = 1; i < activeSymbols.length; i++) {
    const symMap = mapsBySymbol[activeSymbols[i]];
    for (const d of Array.from(dateSet)) {
      if (!symMap.has(d)) {
        dateSet.delete(d);
      }
    }
  }
  if (allowedDates) {
    for (const d of Array.from(dateSet)) {
      if (!allowedDates.has(d)) {
        dateSet.delete(d);
      }
    }
  }

  const dates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));
  if (dates.length < 2) {
    return null;
  }

  const totalWeightPct = activeSymbols.reduce((acc, s) => acc + (allocations[s] || 0), 0);
  if (totalWeightPct <= 0) return null;

  const targetWeights: Record<string, number> = {};
  for (const sym of activeSymbols) {
    targetWeights[sym] = (allocations[sym] || 0) / totalWeightPct;
  }

  const shares: Record<string, number> = {};
  const basePrices: Record<string, number> = {};
  for (const sym of activeSymbols) {
    const bar0 = mapsBySymbol[sym].get(dates[0])!;
    basePrices[sym] = bar0.close;
    shares[sym] = (INITIAL_CAPITAL * targetWeights[sym]) / bar0.close;
  }

  const portfolioValues: number[] = [];
  const portfolioPcts: number[] = [];
  const portfolioHighs: number[] = [];
  const portfolioLows: number[] = [];
  const rebalanceEvents: RebalanceEvent[] = [];
  const rebalancedDateSet = new Set<string>();
  const etfPctsByDate: Array<Record<string, number>> = [];

  let lastRebalanceDate = dates[0];
  const driftThresholdFraction = rebalanceThresholdPct / 100;

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i];
    let totalNav = 0;
    let totalHigh = 0;
    let totalLow = 0;
    const etfValues: Record<string, number> = {};
    const etfPcts: Record<string, number> = {};

    for (const sym of activeSymbols) {
      const bar = mapsBySymbol[sym].get(date)!;
      const val = shares[sym] * bar.close;
      etfValues[sym] = val;
      totalNav += val;
      totalHigh += shares[sym] * bar.high;
      totalLow += shares[sym] * bar.low;
      const displayKey = displaySymbolMap?.[sym] ?? sym;
      etfPcts[displayKey] = ((bar.close - basePrices[sym]) / basePrices[sym]) * 100;
    }

    portfolioValues.push(totalNav);
    portfolioPcts.push(((totalNav - INITIAL_CAPITAL) / INITIAL_CAPITAL) * 100);
    portfolioHighs.push(Math.max(totalHigh, totalNav));
    portfolioLows.push(Math.min(totalLow, totalNav));
    etfPctsByDate.push(etfPcts);

    if (i > 0 && activeSymbols.length > 1 && totalNav > 0) {
      let maxDrift = 0;
      for (const sym of activeSymbols) {
        const currentWeight = etfValues[sym] / totalNav;
        const drift = Math.abs(currentWeight - targetWeights[sym]);
        if (drift > maxDrift) maxDrift = drift;
      }

      const elapsedMonths = monthsBetween(lastRebalanceDate, date);
      const scheduledDue = elapsedMonths >= rebalancePeriodMonths;
      const thresholdBreached = maxDrift >= driftThresholdFraction;

      if (scheduledDue || thresholdBreached) {
        for (const sym of activeSymbols) {
          const bar = mapsBySymbol[sym].get(date)!;
          shares[sym] = (totalNav * targetWeights[sym]) / bar.close;
        }
        lastRebalanceDate = date;
        rebalancedDateSet.add(date);
        rebalanceEvents.push({
          date,
          reason: thresholdBreached ? 'threshold' : 'scheduled',
          maxDriftPct: Number((maxDrift * 100).toFixed(2)),
        });
      }
    }
  }

  // Align benchmark onto portfolio dates
  const benchMap = mapsBySymbol[benchmarkSymbol];
  const hasBenchmark = Boolean(benchMap && benchMap.size > 1);
  const benchmarkValues: number[] = [];
  const benchmarkPcts: number[] = [];
  let lastBenchPrice: number | null = null;
  let firstBenchPrice: number | null = null;

  if (hasBenchmark) {
    for (const date of dates) {
      const bar = benchMap.get(date);
      if (bar) {
        lastBenchPrice = bar.close;
      }
      if (firstBenchPrice === null && lastBenchPrice !== null) {
        firstBenchPrice = lastBenchPrice;
      }
      if (lastBenchPrice !== null && firstBenchPrice !== null) {
        const val = (INITIAL_CAPITAL * lastBenchPrice) / firstBenchPrice;
        benchmarkValues.push(val);
        benchmarkPcts.push(((lastBenchPrice - firstBenchPrice) / firstBenchPrice) * 100);
      } else {
        benchmarkValues.push(INITIAL_CAPITAL);
        benchmarkPcts.push(0);
      }
    }
  }

  const portfolioReturns: number[] = [];
  const benchmarkReturns: number[] = [];
  for (let i = 1; i < dates.length; i++) {
    portfolioReturns.push(
      (portfolioValues[i] - portfolioValues[i - 1]) / portfolioValues[i - 1]
    );
    if (hasBenchmark) {
      benchmarkReturns.push(
        (benchmarkValues[i] - benchmarkValues[i - 1]) / benchmarkValues[i - 1]
      );
    }
  }

  const portfolioDrawdowns: number[] = [];
  let peakNav = portfolioValues[0];
  for (let i = 0; i < dates.length; i++) {
    if (portfolioValues[i] > peakNav) peakNav = portfolioValues[i];
    portfolioDrawdowns.push(((portfolioValues[i] - peakNav) / peakNav) * 100);
  }

  const benchmarkDrawdowns: number[] = [];
  if (hasBenchmark) {
    let peakBench = benchmarkValues[0];
    for (let i = 0; i < dates.length; i++) {
      if (benchmarkValues[i] > peakBench) peakBench = benchmarkValues[i];
      benchmarkDrawdowns.push(((benchmarkValues[i] - peakBench) / peakBench) * 100);
    }
  }

  const indicatorInput: IndicatorSeriesBar[] = dates.map((date, i) => ({
    date,
    high: portfolioHighs[i],
    low: portfolioLows[i],
    close: portfolioValues[i],
    portfolioPct: portfolioPcts[i],
  }));
  const indicatorResult = computeTechnicalIndicator(
    indicatorInput,
    indicator,
    indicatorWindow
  );
  const signalMap = new Map<string, 'buy' | 'sell'>();
  for (const sig of indicatorResult.signals) {
    signalMap.set(sig.date, sig.type);
  }

  const ppy = periodsPerYear(frequency);
  const rfPerPeriod = RISK_FREE_RATE_ANNUAL / ppy;
  const rollWindow = Math.min(
    Math.max(2, monthsToPeriods(rollingWindowMonths, frequency)),
    Math.max(2, portfolioReturns.length)
  );

  const rollingReturnPct: Array<number | null> = new Array(dates.length).fill(null);
  const rollingVolatilityPct: Array<number | null> = new Array(dates.length).fill(null);
  const rollingSharpe: Array<number | null> = new Array(dates.length).fill(null);

  const benchRollingReturnPct: Array<number | null> = new Array(dates.length).fill(null);
  const benchRollingVolatilityPct: Array<number | null> = new Array(dates.length).fill(null);
  const benchRollingSharpe: Array<number | null> = new Array(dates.length).fill(null);

  for (let i = rollWindow; i < dates.length; i++) {
    const windowSlice = portfolioReturns.slice(i - rollWindow, i);
    const avg = mean(windowSlice);
    const vol = stdDev(windowSlice);
    rollingReturnPct[i] = Number((avg * ppy * 100).toFixed(2));
    rollingVolatilityPct[i] = Number((vol * Math.sqrt(ppy) * 100).toFixed(2));
    rollingSharpe[i] =
      vol > 0 ? Number((((avg - rfPerPeriod) / vol) * Math.sqrt(ppy)).toFixed(2)) : 0;

    if (hasBenchmark) {
      const bSlice = benchmarkReturns.slice(i - rollWindow, i);
      const bAvg = mean(bSlice);
      const bVol = stdDev(bSlice);
      benchRollingReturnPct[i] = Number((bAvg * ppy * 100).toFixed(2));
      benchRollingVolatilityPct[i] = Number((bVol * Math.sqrt(ppy) * 100).toFixed(2));
      benchRollingSharpe[i] =
        bVol > 0 ? Number((((bAvg - rfPerPeriod) / bVol) * Math.sqrt(ppy)).toFixed(2)) : 0;
    }
  }

  const points: ChartPoint[] = dates.map((date, i) => {
    const point: ChartPoint = {
      date,
      portfolioPct: Number(portfolioPcts[i].toFixed(2)),
      portfolioValue: Number(portfolioValues[i].toFixed(2)),
      benchmarkPct: hasBenchmark ? Number(benchmarkPcts[i].toFixed(2)) : undefined,
      benchmarkValue: hasBenchmark ? Number(benchmarkValues[i].toFixed(2)) : undefined,
      indicator: indicatorResult.values[i],
      indicatorSignal: indicatorResult.signalLine[i],
      drawdownPct: Number(portfolioDrawdowns[i].toFixed(2)),
      benchmarkDrawdownPct: hasBenchmark ? Number(benchmarkDrawdowns[i].toFixed(2)) : undefined,
      rollingReturnPct: rollingReturnPct[i],
      rollingVolatilityPct: rollingVolatilityPct[i],
      rollingSharpe: rollingSharpe[i],
      benchmarkRollingReturnPct: hasBenchmark ? benchRollingReturnPct[i] : null,
      benchmarkRollingVolatilityPct: hasBenchmark ? benchRollingVolatilityPct[i] : null,
      benchmarkRollingSharpe: hasBenchmark ? benchRollingSharpe[i] : null,
      signal: signalMap.get(date) ?? null,
      rebalanced: rebalancedDateSet.has(date),
      etfPcts: etfPctsByDate[i],
    };
    for (const sym of activeSymbols) {
      const displayKey = displaySymbolMap?.[sym] ?? sym;
      point[`etf_${displayKey}`] = Number(etfPctsByDate[i][displayKey].toFixed(2));
    }
    return point;
  });

  const portfolioRisk = computeRiskMetrics(
    portfolioValues,
    portfolioReturns,
    dates,
    frequency,
    rebalanceEvents.length,
    hasBenchmark ? benchmarkReturns : null
  );

  const benchmarkRisk = hasBenchmark
    ? computeRiskMetrics(benchmarkValues, benchmarkReturns, dates, frequency, 0, null)
    : null;

  const activeCatalog = mappings ? buildEtfCatalog(mappings) : null;
  const activeEtfMap = activeCatalog ? activeCatalog.etfMap : ETF_MAP;
  const activeEqtEtfMap = activeCatalog ? activeCatalog.eqtEtfMap : EQT_ETF_MAP;

  const finalDate = dates[dates.length - 1];
  const finalNav = portfolioValues[portfolioValues.length - 1] || INITIAL_CAPITAL;
  const holdings: HoldingSummary[] = activeSymbols.map((sym) => {
    const displayKey = displaySymbolMap?.[sym] ?? sym;
    const info = activeEtfMap[displayKey] ?? activeEqtEtfMap[sym];
    const targetWeightPct = targetWeights[sym] * 100;
    const finalBar = mapsBySymbol[sym].get(finalDate)!;
    const endingVal = shares[sym] * finalBar.close;
    const endingWeightPct = (endingVal / finalNav) * 100;
    const driftPct = endingWeightPct - targetWeightPct;

    const symPrices = dates.map((d) => mapsBySymbol[sym].get(d)!.close);
    const symReturns: number[] = [];
    for (let i = 1; i < symPrices.length; i++) {
      symReturns.push((symPrices[i] - symPrices[i - 1]) / symPrices[i - 1]);
    }
    const totalReturnPct =
      ((symPrices[symPrices.length - 1] - symPrices[0]) / symPrices[0]) * 100;
    const vol = stdDev(symReturns);
    const annualizedVolPct = vol * Math.sqrt(ppy) * 100;
    const excess = symReturns.map((r) => r - rfPerPeriod);
    const sharpeRatio = vol > 0 ? (mean(excess) / vol) * Math.sqrt(ppy) : 0;
    const contributionPct = (targetWeightPct / 100) * totalReturnPct;

    return {
      symbol: displayKey,
      name: info?.name ?? displayKey,
      category: info?.category ?? 'ETF',
      targetWeightPct,
      endingWeightPct,
      driftPct,
      totalReturnPct,
      annualizedVolPct,
      sharpeRatio,
      contributionPct,
    };
  });

  return {
    points,
    signals: indicatorResult.signals,
    rebalanceEvents,
    portfolioRisk,
    benchmarkRisk,
    holdings,
    indicatorName: INDICATORS[indicator].name,
    dateRangeLabel: `${dates[0]} to ${dates[dates.length - 1]}`,
  };
}

export interface ComparisonParams {
  series: Record<string, OhlcBar[]>;
  meta?: Record<string, SymbolMarketMeta>;
  usAllocations: Record<string, number>; // keyed by US ticker (e.g. SPY: 60)
  eqtOverrides?: Record<string, string>; // optional override e.g. { MTUM: 'IUMO' }
  benchmarkSymbol: string;
  frequency: Frequency;
  indicator: IndicatorKey;
  indicatorWindow: number;
  rebalanceThresholdPct: number;
  rebalancePeriodMonths: number;
  rollingWindowMonths: number;
  mappings?: UsToEqtMapping[];
}

export function runUsVsEqtComparison(
  params: ComparisonParams
): UsVsEqtComparisonResult | null {
  const {
    series,
    meta,
    usAllocations,
    eqtOverrides,
    benchmarkSymbol,
    frequency,
    indicator,
    indicatorWindow,
    rebalanceThresholdPct,
    rebalancePeriodMonths,
    rollingWindowMonths,
    mappings = US_TO_EQT_MAPPINGS,
  } = params;

  const activeEntries = Object.entries(usAllocations).filter(([, w]) => w > 0);
  if (activeEntries.length === 0) return null;

  const usYahooAllocations: Record<string, number> = {};
  const usDisplayMap: Record<string, string> = {};
  const eqtYahooAllocations: Record<string, number> = {};
  const eqtDisplayMap: Record<string, string> = {};
  const missingUsSymbols: string[] = [];
  const missingEqtSymbols: string[] = [];

  interface ActivePair {
    usSymbol: string;
    usYahoo: string;
    eqtSymbol: string;
    eqtYahoo: string;
    weight: number;
    name: string;
    isin: string;
    assetClass: string;
    ocfPct: number;
    ocfLabel: string;
  }

  const activePairs: ActivePair[] = [];

  for (const [usSym, weight] of activeEntries) {
    const mapping = resolveMappingForUs(usSym, eqtOverrides, mappings);
    const usYahoo = mapping?.usYahooSymbol ?? usSym;
    const eqtSymbol = mapping?.eqtSymbol ?? usSym;
    const eqtYahoo = mapping?.eqtYahooSymbol ?? `${eqtSymbol}.L`;

    const hasUsSeries = Array.isArray(series[usYahoo]) && series[usYahoo].length > 1;
    const hasEqtSeries = Array.isArray(series[eqtYahoo]) && series[eqtYahoo].length > 1;

    if (!hasUsSeries) missingUsSymbols.push(usSym);
    if (!hasEqtSeries) missingEqtSymbols.push(eqtSymbol);

    if (hasUsSeries) {
      usYahooAllocations[usYahoo] = (usYahooAllocations[usYahoo] || 0) + weight;
      usDisplayMap[usYahoo] = usSym;
    }
    if (hasEqtSeries) {
      eqtYahooAllocations[eqtYahoo] = (eqtYahooAllocations[eqtYahoo] || 0) + weight;
      eqtDisplayMap[eqtYahoo] = eqtSymbol;
    }

    if (hasUsSeries && hasEqtSeries && mapping) {
      activePairs.push({
        usSymbol: usSym,
        usYahoo,
        eqtSymbol,
        eqtYahoo,
        weight,
        name: mapping.name,
        isin: mapping.isin,
        assetClass: mapping.assetClass,
        ocfPct: mapping.ocfPct,
        ocfLabel: mapping.ocfLabel,
      });
    }
  }

  const allUsYahoo = Object.keys(usYahooAllocations);
  const allEqtYahoo = Object.keys(eqtYahooAllocations);
  if (allUsYahoo.length === 0 || allEqtYahoo.length === 0) {
    return null;
  }

  // Compute exact common trading date calendar across ALL active US & EQT legs
  const allLegs = Array.from(new Set([...allUsYahoo, ...allEqtYahoo]));
  const commonDateSet = new Set<string>(series[allLegs[0]].map((b) => b.date));
  for (let i = 1; i < allLegs.length; i++) {
    const legDates = new Set<string>(series[allLegs[i]].map((b) => b.date));
    for (const d of Array.from(commonDateSet)) {
      if (!legDates.has(d)) {
        commonDateSet.delete(d);
      }
    }
  }

  if (commonDateSet.size < 2) {
    return null;
  }

  const usResult = runPortfolioAnalytics({
    series,
    allocations: usYahooAllocations,
    benchmarkSymbol,
    frequency,
    indicator,
    indicatorWindow,
    rebalanceThresholdPct,
    rebalancePeriodMonths,
    rollingWindowMonths,
    allowedDates: commonDateSet,
    displaySymbolMap: usDisplayMap,
    mappings,
  });

  const eqtResult = runPortfolioAnalytics({
    series,
    allocations: eqtYahooAllocations,
    benchmarkSymbol,
    frequency,
    indicator,
    indicatorWindow,
    rebalanceThresholdPct,
    rebalancePeriodMonths,
    rollingWindowMonths,
    allowedDates: commonDateSet,
    displaySymbolMap: eqtDisplayMap,
    mappings,
  });

  if (!usResult || !eqtResult || usResult.points.length !== eqtResult.points.length) {
    return null;
  }

  const n = usResult.points.length;
  const ppy = periodsPerYear(frequency);
  const rollWindow = Math.min(
    Math.max(2, monthsToPeriods(rollingWindowMonths, frequency)),
    Math.max(2, n - 1)
  );

  // Period returns for US and EQT portfolios
  const usReturns: number[] = [];
  const eqtReturns: number[] = [];
  const activeDiffs: number[] = [];
  for (let i = 1; i < n; i++) {
    const rUs =
      (usResult.points[i].portfolioValue - usResult.points[i - 1].portfolioValue) /
      usResult.points[i - 1].portfolioValue;
    const rEqt =
      (eqtResult.points[i].portfolioValue - eqtResult.points[i - 1].portfolioValue) /
      eqtResult.points[i - 1].portfolioValue;
    usReturns.push(rUs);
    eqtReturns.push(rEqt);
    activeDiffs.push(rEqt - rUs);
  }

  // Rolling tracking error
  const rollingTe: Array<number | null> = new Array(n).fill(null);
  for (let i = rollWindow; i < n; i++) {
    const slice = activeDiffs.slice(i - rollWindow, i);
    rollingTe[i] = Number((stdDev(slice) * Math.sqrt(ppy) * 100).toFixed(2));
  }

  const points: ComparisonChartPoint[] = usResult.points.map((up, i) => {
    const ep = eqtResult.points[i];
    const spreadPct = Number((ep.portfolioPct - up.portfolioPct).toFixed(2));
    const rollingSpreadPct =
      ep.rollingReturnPct !== null &&
      ep.rollingReturnPct !== undefined &&
      up.rollingReturnPct !== null &&
      up.rollingReturnPct !== undefined
        ? Number((ep.rollingReturnPct - up.rollingReturnPct).toFixed(2))
        : null;

    const pt: ComparisonChartPoint = {
      date: up.date,
      usPct: up.portfolioPct,
      usValue: up.portfolioValue,
      eqtPct: ep.portfolioPct,
      eqtValue: ep.portfolioValue,
      spreadPct,
      benchmarkPct: up.benchmarkPct,
      benchmarkValue: up.benchmarkValue,
      usDrawdownPct: up.drawdownPct,
      eqtDrawdownPct: ep.drawdownPct,
      benchmarkDrawdownPct: up.benchmarkDrawdownPct,
      usRollingReturnPct: up.rollingReturnPct ?? null,
      eqtRollingReturnPct: ep.rollingReturnPct ?? null,
      rollingSpreadPct,
      rollingTrackingErrorPct: rollingTe[i],
      usRollingSharpe: up.rollingSharpe ?? null,
      eqtRollingSharpe: ep.rollingSharpe ?? null,
      usRebalanced: Boolean(up.rebalanced),
      eqtRebalanced: Boolean(ep.rebalanced),
    };

    // Attach individual US & EQT legs for optional pair overlay
    for (const pair of activePairs) {
      if (up.etfPcts[pair.usSymbol] !== undefined) {
        pt[`us_${pair.usSymbol}`] = Number(up.etfPcts[pair.usSymbol].toFixed(2));
      }
      if (ep.etfPcts[pair.eqtSymbol] !== undefined) {
        pt[`eqt_${pair.eqtSymbol}`] = Number(ep.etfPcts[pair.eqtSymbol].toFixed(2));
      }
    }
    return pt;
  });

  // Aggregate US vs EQT tracking statistics
  const trackingErrorPct = stdDev(activeDiffs) * Math.sqrt(ppy) * 100;
  const corr = pearsonCorrelation(usReturns, eqtReturns) ?? 0;
  const rSquared = corr * corr;

  let betaEqtToUs = 1;
  if (usReturns.length >= 3) {
    const mU = mean(usReturns);
    const mE = mean(eqtReturns);
    let cov = 0;
    let varU = 0;
    for (let i = 0; i < usReturns.length; i++) {
      cov += (eqtReturns[i] - mE) * (usReturns[i] - mU);
      varU += (usReturns[i] - mU) * (usReturns[i] - mU);
    }
    if (varU > 0) betaEqtToUs = cov / varU;
  }

  const cumulativeSpreadPct =
    eqtResult.portfolioRisk.totalReturnPct - usResult.portfolioRisk.totalReturnPct;
  const annualizedTrackingDiffPct =
    eqtResult.portfolioRisk.cagrPct - usResult.portfolioRisk.cagrPct;
  const informationRatio =
    trackingErrorPct > 0.0001 ? annualizedTrackingDiffPct / trackingErrorPct : 0;

  const endingValueDeltaUsd =
    eqtResult.points[n - 1].portfolioValue - usResult.points[n - 1].portfolioValue;

  const totalPairWeight = activePairs.reduce((s, p) => s + p.weight, 0);
  const weightedEqtOcfPct =
    totalPairWeight > 0
      ? activePairs.reduce((s, p) => s + (p.weight / totalPairWeight) * p.ocfPct, 0)
      : 0;

  const metrics: ComparisonMetrics = {
    cumulativeSpreadPct,
    annualizedTrackingDiffPct,
    trackingErrorPct,
    correlation: corr,
    rSquared,
    betaEqtToUs,
    informationRatio,
    endingValueDeltaUsd,
    weightedEqtOcfPct,
    sharpeDelta:
      eqtResult.portfolioRisk.sharpeRatio - usResult.portfolioRisk.sharpeRatio,
    volatilityDeltaPct:
      eqtResult.portfolioRisk.annualizedVolatilityPct -
      usResult.portfolioRisk.annualizedVolatilityPct,
    maxDrawdownDeltaPct:
      eqtResult.portfolioRisk.maxDrawdownPct -
      usResult.portfolioRisk.maxDrawdownPct,
    commonSessions: n,
  };

  // Per-pair comparison metrics over the exact common dates
  const commonDates = usResult.points.map((p) => p.date);
  const rfPerPeriod = RISK_FREE_RATE_ANNUAL / ppy;

  const pairedHoldings: PairedHoldingComparison[] = activePairs.map((pair) => {
    const usMap = new Map(series[pair.usYahoo].map((b) => [b.date, b.close]));
    const eqtMap = new Map(series[pair.eqtYahoo].map((b) => [b.date, b.close]));

    const usPrices = commonDates.map((d) => usMap.get(d)!);
    const eqtPrices = commonDates.map((d) => eqtMap.get(d)!);

    const usRets: number[] = [];
    const eqtRets: number[] = [];
    const diffs: number[] = [];
    for (let i = 1; i < commonDates.length; i++) {
      const ru = (usPrices[i] - usPrices[i - 1]) / usPrices[i - 1];
      const re = (eqtPrices[i] - eqtPrices[i - 1]) / eqtPrices[i - 1];
      usRets.push(ru);
      eqtRets.push(re);
      diffs.push(re - ru);
    }

    const usTotalReturnPct =
      ((usPrices[usPrices.length - 1] - usPrices[0]) / usPrices[0]) * 100;
    const eqtTotalReturnPct =
      ((eqtPrices[eqtPrices.length - 1] - eqtPrices[0]) / eqtPrices[0]) * 100;

    const usVol = stdDev(usRets);
    const eqtVol = stdDev(eqtRets);
    const usSharpe =
      usVol > 0 ? (mean(usRets.map((r) => r - rfPerPeriod)) / usVol) * Math.sqrt(ppy) : 0;
    const eqtSharpe =
      eqtVol > 0 ? (mean(eqtRets.map((r) => r - rfPerPeriod)) / eqtVol) * Math.sqrt(ppy) : 0;

    const eqtMeta = meta?.[pair.eqtYahoo];

    return {
      usSymbol: pair.usSymbol,
      eqtSymbol: pair.eqtSymbol,
      eqtYahooSymbol: pair.eqtYahoo,
      name: pair.name,
      isin: pair.isin,
      assetClass: pair.assetClass,
      ocfPct: pair.ocfPct,
      ocfLabel: pair.ocfLabel,
      targetWeightPct: pair.weight,
      usTotalReturnPct,
      eqtTotalReturnPct,
      returnSpreadPct: eqtTotalReturnPct - usTotalReturnPct,
      usAnnualizedVolPct: usVol * Math.sqrt(ppy) * 100,
      eqtAnnualizedVolPct: eqtVol * Math.sqrt(ppy) * 100,
      pairCorrelation: pearsonCorrelation(usRets, eqtRets),
      pairTrackingErrorPct: diffs.length >= 2 ? stdDev(diffs) * Math.sqrt(ppy) * 100 : null,
      usSharpe,
      eqtSharpe,
      fxConverted: Boolean(eqtMeta?.fxConverted),
      originalCurrency: eqtMeta?.originalCurrency ?? 'USD',
    };
  });

  return {
    usResult,
    eqtResult,
    points,
    metrics,
    pairedHoldings,
    dateRangeLabel: usResult.dateRangeLabel,
    missingEqtSymbols,
    missingUsSymbols,
  };
}

export function exportPortfolioCsv(
  result: PortfolioAnalyticsResult,
  activeSymbols: string[],
  benchmarkSymbol: string
) {
  const headers = [
    'Date',
    'Portfolio Return (%)',
    'Portfolio Value ($)',
    `Benchmark ${benchmarkSymbol} (%)`,
    'Drawdown (%)',
    `${result.indicatorName}`,
    'Signal',
    'Rolling Return (%)',
    'Rolling Volatility (%)',
    'Rolling Sharpe',
    'Rebalanced',
    ...activeSymbols.map((s) => `${s} Return (%)`),
  ];

  const rows = result.points.map((p) => [
    p.date,
    p.portfolioPct,
    p.portfolioValue,
    p.benchmarkPct ?? '',
    p.drawdownPct,
    p.indicator ?? '',
    p.signal ?? '',
    p.rollingReturnPct ?? '',
    p.rollingVolatilityPct ?? '',
    p.rollingSharpe ?? '',
    p.rebalanced ? 'Yes' : '',
    ...activeSymbols.map((s) => p.etfPcts[s]?.toFixed(2) ?? ''),
  ]);

  triggerCsvDownload(headers, rows, `quantfolio_analysis_${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportComparisonCsv(
  comparison: UsVsEqtComparisonResult,
  benchmarkSymbol: string
) {
  const headers = [
    'Date',
    'US Portfolio Return (%)',
    'EQT Portfolio Return (%)',
    'Spread EQT - US (%)',
    'US Portfolio Value ($)',
    'EQT Portfolio Value ($)',
    `Benchmark ${benchmarkSymbol} (%)`,
    'US Drawdown (%)',
    'EQT Drawdown (%)',
    'Rolling Tracking Error (%)',
    'Rolling Return Spread (%)',
    ...comparison.pairedHoldings.flatMap((h) => [
      `US ${h.usSymbol} (%)`,
      `EQT ${h.eqtSymbol} (%)`,
    ]),
  ];

  const rows = comparison.points.map((p) => [
    p.date,
    p.usPct,
    p.eqtPct,
    p.spreadPct,
    p.usValue,
    p.eqtValue,
    p.benchmarkPct ?? '',
    p.usDrawdownPct,
    p.eqtDrawdownPct,
    p.rollingTrackingErrorPct ?? '',
    p.rollingSpreadPct ?? '',
    ...comparison.pairedHoldings.flatMap((h) => [
      p[`us_${h.usSymbol}`] ?? '',
      p[`eqt_${h.eqtSymbol}`] ?? '',
    ]),
  ]);

  triggerCsvDownload(headers, rows, `quantfolio_us_vs_eqt_${new Date().toISOString().slice(0, 10)}.csv`);
}

function triggerCsvDownload(headers: string[], rows: Array<Array<unknown>>, filename: string) {
  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
