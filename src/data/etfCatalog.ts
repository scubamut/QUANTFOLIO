import type {
  BenchmarkInfo,
  EtfInfo,
  IndicatorKey,
  IndicatorMeta,
  PresetConfig,
  PresetKey,
  UsToEqtMapping,
} from '../types/portfolio.ts';
import { indexMappingsByUs } from '../utils/mappingCsv.ts';
import {
  ALL_CSV_EQT_YAHOO_SYMBOLS,
  ALL_CSV_US_YAHOO_SYMBOLS,
  US_TO_EQT_MAPPINGS,
} from './usToEqtMap.ts';

// All unique US ETFs from the US -> EQT mapping CSV, ordered with core staples first
const FEATURED_ORDER = [
  'SPY',
  'VOO',
  'QQQ',
  'URTH',
  'VT',
  'BND',
  'IEF',
  'TLT',
  'SHY',
  'TIP',
  'BNDX',
  'LQD',
  'HYG',
  'EEM',
  'VGK',
  'VNQ',
  'GLD',
  'SLV',
  'IJR',
  'RSP',
];

const featuredRank = new Map(FEATURED_ORDER.map((sym, idx) => [sym, idx]));

export function buildEtfCatalog(mappings: UsToEqtMapping[]): {
  etfList: EtfInfo[];
  etfMap: Record<string, EtfInfo>;
  eqtEtfMap: Record<string, EtfInfo>;
} {
  const { primaryByUs } = indexMappingsByUs(mappings);

  const etfList: EtfInfo[] = Object.values(primaryByUs)
    .map((m) => ({
      symbol: m.usSymbol,
      name: m.name,
      category: m.assetClass,
      expenseRatio: m.ocfLabel,
      eqtSymbol: m.eqtSymbol,
      eqtYahooSymbol: m.eqtYahooSymbol,
      isin: m.isin,
      ocfPct: m.ocfPct,
    }))
    .sort((a, b) => {
      const ra = featuredRank.get(a.symbol) ?? 999;
      const rb = featuredRank.get(b.symbol) ?? 999;
      if (ra !== rb) return ra - rb;
      return a.symbol.localeCompare(b.symbol);
    });

  const etfMap: Record<string, EtfInfo> = Object.fromEntries(
    etfList.map((etf) => [etf.symbol, etf])
  );

  const eqtEtfMap: Record<string, EtfInfo> = Object.fromEntries(
    mappings.map((m) => [
      m.eqtYahooSymbol,
      {
        symbol: m.eqtSymbol,
        name: `${m.eqtSymbol} (${m.assetClass} UCITS)`,
        category: m.assetClass,
        expenseRatio: m.ocfLabel,
        eqtSymbol: m.eqtSymbol,
        eqtYahooSymbol: m.eqtYahooSymbol,
        isin: m.isin,
        ocfPct: m.ocfPct,
      },
    ])
  );

  return { etfList, etfMap, eqtEtfMap };
}

const defaultCatalog = buildEtfCatalog(US_TO_EQT_MAPPINGS);
export const LOW_FEE_ETFS: EtfInfo[] = defaultCatalog.etfList;
export const ETF_MAP: Record<string, EtfInfo> = defaultCatalog.etfMap;
export const EQT_ETF_MAP: Record<string, EtfInfo> = defaultCatalog.eqtEtfMap;

export const BENCHMARKS: BenchmarkInfo[] = [
  { symbol: 'SPY', name: 'S&P 500 (US)' },
  { symbol: 'CSPX.L', name: 'S&P 500 UCITS (CSPX)' },
  { symbol: 'VT', name: 'FTSE Global All Cap (VT)' },
  { symbol: 'VWRA.L', name: 'FTSE All-World UCITS (VWRA)' },
  { symbol: 'URTH', name: 'MSCI World (URTH)' },
  { symbol: 'QQQ', name: 'Nasdaq 100 (QQQ)' },
  { symbol: 'BND', name: 'US Total Bond (BND)' },
  { symbol: 'ACWI', name: 'MSCI ACWI' },
  { symbol: 'IWM', name: 'Russell 2000' },
  { symbol: 'DIA', name: 'Dow Jones Industrial' },
];

export const BENCHMARK_MAP: Record<string, BenchmarkInfo> = Object.fromEntries(
  BENCHMARKS.map((b) => [b.symbol, b])
);

export const FX_CONVERSION_SYMBOLS = ['GBPUSD=X', 'EURUSD=X'];

export const ALL_ALLOWED_SYMBOLS: string[] = Array.from(
  new Set([
    ...ALL_CSV_US_YAHOO_SYMBOLS,
    ...ALL_CSV_EQT_YAHOO_SYMBOLS,
    ...BENCHMARKS.map((b) => b.symbol),
    ...FX_CONVERSION_SYMBOLS,
  ])
);

// Every preset uses 100% CSV-mapped US -> EQT ETF pairs for immediate head-to-head comparison
export const PRESETS: Record<PresetKey, PresetConfig> = {
  aggressive: {
    key: 'aggressive',
    label: 'Aggressive',
    description: 'High-growth equity tilt: QQQ (CNDX) 50% & VOO (VUAA) 50%.',
    allocations: { QQQ: 50, VOO: 50 },
    defaultIndicatorWindow: 14,
  },
  moderate: {
    key: 'moderate',
    label: 'Moderate',
    description: 'Global 80/20 core: SPY (CSPX) 40%, URTH (IWDA) 40%, BND (IUAA) 20%.',
    allocations: { SPY: 40, URTH: 40, BND: 20 },
    defaultIndicatorWindow: 21,
  },
  conservative: {
    key: 'conservative',
    label: 'Conservative',
    description: 'Income-oriented 70/30: BND (IUAA) 50%, IEF (CBU0) 20%, VOO (VUAA) 30%.',
    allocations: { BND: 50, IEF: 20, VOO: 30 },
    defaultIndicatorWindow: 50,
  },
  custom: {
    key: 'custom',
    label: 'Custom',
    description: 'Select 1 to 6 mapped ETFs from the 72 US→EQT pairs and set weights to 100%.',
    allocations: { SPY: 60, QQQ: 25, BND: 15 },
    defaultIndicatorWindow: 14,
  },
};

export const INDICATORS: Record<IndicatorKey, IndicatorMeta> = {
  SMA: {
    key: 'SMA',
    name: 'Simple Moving Average',
    shortLabel: 'SMA',
    unit: '%',
    overlayType: 'price',
    signalLevels: [],
    signalRuleSummary: 'Buy when Portfolio crosses above SMA; Sell when crossing below SMA.',
  },
  EMA: {
    key: 'EMA',
    name: 'Exponential Moving Average',
    shortLabel: 'EMA',
    unit: '%',
    overlayType: 'price',
    signalLevels: [],
    signalRuleSummary: 'Buy when Portfolio crosses above EMA; Sell when crossing below EMA.',
  },
  ADX: {
    key: 'ADX',
    name: 'Average Directional Movement Index',
    shortLabel: 'ADX',
    unit: '',
    overlayType: 'oscillator',
    signalLevels: [
      { value: 25, label: 'Trend (25)', color: '#d97706' },
      { value: 50, label: 'Strong (50)', color: '#059669' },
    ],
    signalRuleSummary: 'Buy when ADX rises above 25 with positive momentum; Sell when dropping below 25 or reversing.',
  },
  MACD: {
    key: 'MACD',
    name: 'Moving Average Convergence Divergence',
    shortLabel: 'MACD',
    unit: '',
    overlayType: 'oscillator',
    signalLevels: [{ value: 0, label: 'Zero Line (0)', color: '#64748b' }],
    signalRuleSummary: 'Buy on bullish MACD/Signal crossover; Sell on bearish MACD/Signal crossover.',
  },
  RSI: {
    key: 'RSI',
    name: 'Relative Strength Index',
    shortLabel: 'RSI',
    unit: '',
    overlayType: 'oscillator',
    signalLevels: [
      { value: 70, label: 'Overbought (70)', color: '#dc2626' },
      { value: 30, label: 'Oversold (30)', color: '#059669' },
    ],
    signalRuleSummary: 'Buy when RSI exits oversold (crosses above 30); Sell when RSI exits overbought (crosses below 70).',
  },
  ROC: {
    key: 'ROC',
    name: 'Rate of Change',
    shortLabel: 'ROC',
    unit: '%',
    overlayType: 'oscillator',
    signalLevels: [{ value: 0, label: 'Zero Line (0%)', color: '#64748b' }],
    signalRuleSummary: 'Buy when ROC crosses above 0%; Sell when ROC crosses below 0%.',
  },
  PPO: {
    key: 'PPO',
    name: 'Percentage Price Oscillator',
    shortLabel: 'PPO',
    unit: '%',
    overlayType: 'oscillator',
    signalLevels: [{ value: 0, label: 'Zero Line (0%)', color: '#64748b' }],
    signalRuleSummary: 'Buy when PPO crosses above its 9-period signal line; Sell when crossing below.',
  },
  TRIX: {
    key: 'TRIX',
    name: 'TRIX',
    shortLabel: 'TRIX',
    unit: '%',
    overlayType: 'oscillator',
    signalLevels: [{ value: 0, label: 'Zero Line (0%)', color: '#64748b' }],
    signalRuleSummary: 'Buy when TRIX crosses above 0%; Sell when TRIX crosses below 0%.',
  },
  AROON: {
    key: 'AROON',
    name: 'Aroon Oscillator',
    shortLabel: 'Aroon Osc',
    unit: '',
    overlayType: 'oscillator',
    signalLevels: [
      { value: 50, label: 'Bullish (+50)', color: '#059669' },
      { value: 0, label: 'Neutral (0)', color: '#64748b' },
      { value: -50, label: 'Bearish (-50)', color: '#dc2626' },
    ],
    signalRuleSummary: 'Buy when Aroon Oscillator crosses above +50; Sell when crossing below -50.',
  },
  Chandelier: {
    key: 'Chandelier',
    name: 'Chandelier Exit',
    shortLabel: 'Chandelier Exit',
    unit: '%',
    overlayType: 'price',
    signalLevels: [],
    signalRuleSummary: 'Buy when Portfolio reclaims Chandelier Exit trailing level; Sell on break below trailing stop.',
  },
  STOCH: {
    key: 'STOCH',
    name: 'Stochastic Oscillator',
    shortLabel: 'Stoch %K',
    unit: '',
    overlayType: 'oscillator',
    signalLevels: [
      { value: 80, label: 'Overbought (80)', color: '#dc2626' },
      { value: 20, label: 'Oversold (20)', color: '#059669' },
    ],
    signalRuleSummary: 'Buy when %K crosses above 20 from oversold; Sell when %K crosses below 80 from overbought.',
  },
};

export const INDICATOR_LIST: IndicatorMeta[] = Object.values(INDICATORS);

export const ETF_CHART_PALETTE: string[] = [
  '#0f766e', // teal
  '#7c3aed', // violet
  '#0284c7', // sky
  '#b45309', // amber-dark
  '#be185d', // rose
  '#334155', // slate
];
