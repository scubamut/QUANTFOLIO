import React, { useMemo, useState } from 'react';
import {
  Area,
  Brush,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BENCHMARK_MAP, ETF_CHART_PALETTE, INDICATORS } from '../data/etfCatalog.ts';
import type {
  ChartPoint,
  IndicatorKey,
  PortfolioAnalyticsResult,
} from '../types/portfolio.ts';

export interface PlotToggles {
  individualEtfs: boolean;
  benchmark: boolean;
  indicator: boolean;
  signals: boolean;
  drawdown: boolean;
  rolling: boolean;
}

interface PortfolioChartsProps {
  result: PortfolioAnalyticsResult;
  activeSymbols: string[];
  benchmarkSymbol: string;
  indicatorKey: IndicatorKey;
  indicatorWindow: number;
  rollingWindowMonths: number;
  toggles: PlotToggles;
  onToggleChange: (key: keyof PlotToggles, value: boolean) => void;
}

type RollingMetricMode = 'all' | 'return' | 'volatility' | 'sharpe';

function formatAxisDate(dateStr: string): string {
  if (!dateStr || dateStr.length < 7) return dateStr;
  return dateStr.slice(0, 7);
}

function formatSignedPct(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`;
}

function formatUsd(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const PortfolioCharts: React.FC<PortfolioChartsProps> = ({
  result,
  activeSymbols,
  benchmarkSymbol,
  indicatorKey,
  indicatorWindow,
  rollingWindowMonths,
  toggles,
  onToggleChange,
}) => {
  const [valueMode, setValueMode] = useState<'pct' | 'usd'>('pct');
  const [rollingMetric, setRollingMetric] = useState<RollingMetricMode>('all');

  const indicatorMeta = INDICATORS[indicatorKey];
  const showSignals = toggles.indicator && toggles.signals;
  const showLowerPanel = toggles.drawdown || toggles.rolling;
  const hasSecondaryIndicatorAxis = toggles.indicator;
  const hasSignalLine = indicatorKey === 'MACD' || indicatorKey === 'PPO' || indicatorKey === 'STOCH';

  // Cap vertical signal lines if there are too many to avoid visual clutter
  const visibleSignals = useMemo(() => {
    if (!showSignals) return [];
    const maxLines = 40;
    if (result.signals.length <= maxLines) return result.signals;
    return result.signals.slice(-maxLines);
  }, [showSignals, result.signals]);

  const benchmarkName = BENCHMARK_MAP[benchmarkSymbol]?.name ?? benchmarkSymbol;

  const checkboxItems: Array<{
    key: keyof PlotToggles;
    label: string;
    disabled?: boolean;
    hint?: string;
  }> = [
    { key: 'individualEtfs', label: 'Individual ETFs' },
    { key: 'benchmark', label: `Benchmark (${benchmarkSymbol})` },
    { key: 'indicator', label: `Indicator (${indicatorKey})` },
    {
      key: 'signals',
      label: 'Signals',
      disabled: !toggles.indicator,
      hint: !toggles.indicator ? 'Enable Indicator first' : undefined,
    },
    { key: 'drawdown', label: 'Drawdown' },
    { key: 'rolling', label: `Rolling (${rollingWindowMonths}m)` },
  ];

  const renderPrimaryTooltip = ({
    active,
    payload,
    label,
  }: {
    active?: boolean;
    payload?: Array<{ dataKey?: string; name?: string; value?: number; color?: string; payload?: ChartPoint }>;
    label?: string;
  }) => {
    if (!active || !payload || payload.length === 0) return null;
    const point = payload[0]?.payload;
    if (!point) return null;

    return (
      <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-sm px-3.5 py-2.5 text-xs min-w-[210px]">
        <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-slate-100">
          <span className="font-mono font-semibold text-slate-900">{label}</span>
          {point.rebalanced && (
            <span className="text-[11px] font-medium text-blue-700">Rebalanced</span>
          )}
        </div>

        <div className="space-y-1 font-mono tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600 font-sans font-medium flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-blue-700 inline-block" />
              Portfolio
            </span>
            <span className="font-semibold text-slate-900">
              {valueMode === 'pct'
                ? formatSignedPct(point.portfolioPct)
                : formatUsd(point.portfolioValue)}
            </span>
          </div>

          {toggles.benchmark && point.benchmarkPct !== undefined && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-600 font-sans flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-slate-500 inline-block border-t border-dashed border-slate-500" />
                {benchmarkSymbol}
              </span>
              <span className="text-slate-800">
                {valueMode === 'pct'
                  ? formatSignedPct(point.benchmarkPct)
                  : formatUsd(point.benchmarkValue)}
              </span>
            </div>
          )}

          {toggles.individualEtfs &&
            activeSymbols.map((sym, idx) => (
              <div key={sym} className="flex items-center justify-between gap-4">
                <span className="text-slate-600 font-sans flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-0.5 inline-block"
                    style={{ backgroundColor: ETF_CHART_PALETTE[idx % ETF_CHART_PALETTE.length] }}
                  />
                  {sym}
                </span>
                <span className="text-slate-700">{formatSignedPct(point.etfPcts[sym])}</span>
              </div>
            ))}

          {toggles.indicator && point.indicator !== null && point.indicator !== undefined && (
            <div className="pt-1.5 mt-1.5 border-t border-slate-100 space-y-1">
              <div className="flex items-center justify-between gap-4">
                <span className="text-amber-700 font-sans font-medium">
                  {indicatorMeta.shortLabel}({indicatorWindow})
                </span>
                <span className="text-amber-800 font-semibold">
                  {point.indicator.toFixed(2)}
                  {indicatorMeta.unit}
                </span>
              </div>
              {hasSignalLine && point.indicatorSignal !== null && point.indicatorSignal !== undefined && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-sans">Signal Line</span>
                  <span className="text-slate-700">
                    {point.indicatorSignal.toFixed(2)}
                    {indicatorMeta.unit}
                  </span>
                </div>
              )}
            </div>
          )}

          {showSignals && point.signal && (
            <div
              className={`pt-1.5 mt-1.5 border-t border-slate-100 font-sans font-semibold ${
                point.signal === 'buy' ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {point.signal === 'buy' ? 'Buy Signal Triggered' : 'Sell Signal Triggered'}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderLowerTooltip = ({
    active,
    payload,
    label,
  }: {
    active?: boolean;
    payload?: Array<{ payload?: ChartPoint }>;
    label?: string;
  }) => {
    if (!active || !payload || payload.length === 0) return null;
    const point = payload[0]?.payload;
    if (!point) return null;

    return (
      <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-sm px-3.5 py-2.5 text-xs min-w-[205px]">
        <div className="font-mono font-semibold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100">
          {label}
        </div>
        <div className="space-y-1 font-mono tabular-nums">
          {toggles.drawdown && (
            <>
              <div className="flex items-center justify-between gap-4">
                <span className="font-sans text-red-700 font-medium">Portfolio Drawdown</span>
                <span className="text-red-700 font-semibold">{point.drawdownPct.toFixed(2)}%</span>
              </div>
              {toggles.benchmark && point.benchmarkDrawdownPct !== undefined && (
                <div className="flex items-center justify-between gap-4">
                  <span className="font-sans text-slate-500">{benchmarkSymbol} Drawdown</span>
                  <span className="text-slate-700">{point.benchmarkDrawdownPct.toFixed(2)}%</span>
                </div>
              )}
            </>
          )}

          {toggles.rolling && (
            <div className={toggles.drawdown ? 'pt-1.5 mt-1.5 border-t border-slate-100 space-y-1' : 'space-y-1'}>
              {(rollingMetric === 'all' || rollingMetric === 'return') && (
                <div className="flex items-center justify-between gap-4">
                  <span className="font-sans text-blue-700">Rolling Return ({rollingWindowMonths}m)</span>
                  <span className="text-slate-900">{formatSignedPct(point.rollingReturnPct)}</span>
                </div>
              )}
              {(rollingMetric === 'all' || rollingMetric === 'volatility') && (
                <div className="flex items-center justify-between gap-4">
                  <span className="font-sans text-amber-700">Rolling Vol ({rollingWindowMonths}m)</span>
                  <span className="text-slate-900">
                    {point.rollingVolatilityPct !== null && point.rollingVolatilityPct !== undefined
                      ? `${point.rollingVolatilityPct.toFixed(2)}%`
                      : '—'}
                  </span>
                </div>
              )}
              {(rollingMetric === 'all' || rollingMetric === 'sharpe') && (
                <div className="flex items-center justify-between gap-4">
                  <span className="font-sans text-emerald-700">Rolling Sharpe ({rollingWindowMonths}m)</span>
                  <span className="text-slate-900">
                    {point.rollingSharpe !== null && point.rollingSharpe !== undefined
                      ? point.rollingSharpe.toFixed(2)
                      : '—'}
                  </span>
                </div>
              )}
              {toggles.benchmark && rollingMetric === 'return' && point.benchmarkRollingReturnPct !== null && (
                <div className="flex items-center justify-between gap-4">
                  <span className="font-sans text-slate-500">{benchmarkSymbol} Roll Ret</span>
                  <span className="text-slate-700">{formatSignedPct(point.benchmarkRollingReturnPct)}</span>
                </div>
              )}
              {toggles.benchmark && rollingMetric === 'sharpe' && point.benchmarkRollingSharpe !== null && (
                <div className="flex items-center justify-between gap-4">
                  <span className="font-sans text-slate-500">{benchmarkSymbol} Roll Sharpe</span>
                  <span className="text-slate-700">{point.benchmarkRollingSharpe?.toFixed(2) ?? '—'}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Plot Overlay Checkboxes & Scale Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2" role="group" aria-label="Chart overlays">
          {checkboxItems.map((item) => {
            const checked = toggles[item.key] && !item.disabled;
            return (
              <label
                key={item.key}
                title={item.hint}
                className={`inline-flex items-center gap-2 text-xs font-medium select-none whitespace-nowrap ${
                  item.disabled ? 'text-slate-400 cursor-not-allowed' : 'text-slate-700 hover:text-slate-900 cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={item.disabled}
                  onChange={(e) => onToggleChange(item.key, e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600/30 disabled:opacity-50 accent-blue-700 cursor-pointer disabled:cursor-not-allowed"
                />
                <span>{item.label}</span>
              </label>
            );
          })}
        </div>

        {/* Scale Toggle */}
        <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md shrink-0">
          <button
            type="button"
            onClick={() => setValueMode('pct')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              valueMode === 'pct'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Return (%)
          </button>
          <button
            type="button"
            onClick={() => setValueMode('usd')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              valueMode === 'usd'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Growth ($10k)
          </button>
        </div>
      </div>

      {/* Primary Portfolio Performance Chart */}
      <div className="border border-slate-200 rounded-lg bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Portfolio Performance</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {result.dateRangeLabel}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {result.points.length} observations
              {toggles.indicator && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  Secondary Y-Axis: {indicatorMeta.name} ({indicatorWindow})
                </>
              )}
              {showSignals && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {result.signals.length} signals detected
                </>
              )}
            </p>
          </div>

          {/* Clean Unboxed Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-blue-700 inline-block" />
              Portfolio
            </span>
            {toggles.benchmark && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-dashed border-slate-500 inline-block" />
                {benchmarkSymbol} ({benchmarkName})
              </span>
            )}
            {toggles.individualEtfs &&
              activeSymbols.map((sym, idx) => (
                <span key={sym} className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                  <span
                    className="w-2.5 h-0.5 inline-block"
                    style={{ backgroundColor: ETF_CHART_PALETTE[idx % ETF_CHART_PALETTE.length] }}
                  />
                  {sym}
                </span>
              ))}
            {toggles.indicator && (
              <span className="inline-flex items-center gap-1.5 text-amber-700">
                <span className="w-3 h-0.5 bg-amber-600 inline-block" />
                {indicatorMeta.shortLabel}
              </span>
            )}
            {showSignals && (
              <>
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <span className="w-3 border-t border-dashed border-emerald-600 inline-block" />
                  Buy
                </span>
                <span className="inline-flex items-center gap-1.5 text-red-600">
                  <span className="w-3 border-t border-dashed border-red-600 inline-block" />
                  Sell
                </span>
              </>
            )}
          </div>
        </div>

        <div className="w-full h-[380px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={result.points}
              syncId="quantfolio-charts"
              margin={{ top: 8, right: hasSecondaryIndicatorAxis ? 16 : 8, left: 4, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatAxisDate}
                minTickGap={42}
                tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                tickFormatter={(v: number) =>
                  valueMode === 'pct' ? `${v > 0 ? '+' : ''}${v.toFixed(0)}%` : `$${(v / 1000).toFixed(1)}k`
                }
                width={62}
                tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
              />

              {hasSecondaryIndicatorAxis && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  width={56}
                  tickFormatter={(v: number) => `${v.toFixed(0)}${indicatorMeta.unit}`}
                  tick={{ fontSize: 11, fill: '#b45309', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
              )}

              <Tooltip content={renderPrimaryTooltip as never} />

              {/* Baseline 0% or $10k line */}
              <ReferenceLine
                yAxisId="left"
                y={valueMode === 'pct' ? 0 : 10000}
                stroke="#94a3b8"
                strokeDasharray="2 4"
                strokeWidth={1}
              />

              {/* Indicator-specific horizontal signal levels on secondary Y-axis */}
              {showSignals &&
                indicatorMeta.signalLevels.map((lvl) => (
                  <ReferenceLine
                    key={lvl.label}
                    yAxisId="right"
                    y={lvl.value}
                    stroke={lvl.color}
                    strokeDasharray="4 4"
                    strokeOpacity={0.65}
                    label={{
                      value: lvl.label,
                      position: 'insideTopRight',
                      fill: lvl.color,
                      fontSize: 10,
                      fontFamily: 'IBM Plex Mono',
                    }}
                  />
                ))}

              {/* Buy / Sell vertical signal lines */}
              {visibleSignals.map((sig, i) => (
                <ReferenceLine
                  key={`${sig.date}-${sig.type}-${i}`}
                  yAxisId="left"
                  x={sig.date}
                  stroke={sig.type === 'buy' ? '#059669' : '#dc2626'}
                  strokeDasharray="3 3"
                  strokeOpacity={0.55}
                  strokeWidth={1.25}
                />
              ))}

              {/* Individual ETF lines (only in Return % mode for normalized comparison, or converted via ETF return %) */}
              {toggles.individualEtfs &&
                valueMode === 'pct' &&
                activeSymbols.map((sym, idx) => (
                  <Line
                    key={sym}
                    yAxisId="left"
                    type="monotone"
                    dataKey={`etf_${sym}`}
                    name={sym}
                    stroke={ETF_CHART_PALETTE[idx % ETF_CHART_PALETTE.length]}
                    strokeWidth={1.35}
                    strokeOpacity={0.78}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}

              {/* Benchmark dashed line */}
              {toggles.benchmark && (
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey={valueMode === 'pct' ? 'benchmarkPct' : 'benchmarkValue'}
                  name={benchmarkSymbol}
                  stroke="#64748b"
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                  dot={false}
                  isAnimationActive={false}
                />
              )}

              {/* Primary Portfolio Performance Line */}
              <Line
                yAxisId="left"
                type="monotone"
                dataKey={valueMode === 'pct' ? 'portfolioPct' : 'portfolioValue'}
                name="Portfolio"
                stroke="#1d4ed8"
                strokeWidth={2.25}
                dot={false}
                activeDot={{ r: 4, fill: '#1d4ed8', stroke: '#ffffff', strokeWidth: 2 }}
                isAnimationActive={false}
              />

              {/* Technical Indicator on Secondary Y-Axis */}
              {toggles.indicator && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="indicator"
                  name={indicatorMeta.shortLabel}
                  stroke="#d97706"
                  strokeWidth={1.6}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              )}

              {/* MACD / PPO / STOCH Signal Line on Secondary Y-Axis */}
              {toggles.indicator && hasSignalLine && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="indicatorSignal"
                  name="Signal Line"
                  stroke="#9333ea"
                  strokeWidth={1.25}
                  strokeDasharray="3 3"
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              )}

              <Brush
                dataKey="date"
                height={24}
                stroke="#cbd5e1"
                fill="#f8fafc"
                tickFormatter={formatAxisDate}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {toggles.individualEtfs && valueMode === 'usd' && (
          <p className="mt-2 text-[11px] text-slate-500">
            Switch to Return (%) scale to overlay normalized individual ETF curves on a common baseline.
          </p>
        )}

        {/* Recent Indicator Signals Strip when Signals enabled */}
        {showSignals && (
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold text-slate-800">
                Latest {indicatorMeta.shortLabel} Signals
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {result.signals.filter((s) => s.type === 'buy').length} Buy
                <span className="mx-1.5" aria-hidden="true">·</span>
                {result.signals.filter((s) => s.type === 'sell').length} Sell
              </span>
            </div>
            {result.signals.length === 0 ? (
              <p className="text-xs text-slate-500">
                No signal crossings occurred for {indicatorMeta.name}({indicatorWindow}) in this timeframe.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-1.5 text-xs">
                {result.signals.slice(-6).reverse().map((sig, i) => (
                  <div
                    key={`${sig.date}-${sig.type}-${i}`}
                    className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-b-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-[11px] font-semibold uppercase shrink-0 ${
                          sig.type === 'buy' ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {sig.type}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {sig.date}
                      </span>
                      <span className="text-[11px] text-slate-600 truncate" title={sig.reason}>
                        {sig.reason}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-800 shrink-0">
                      {sig.indicatorValue}
                      {indicatorMeta.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Synchronized Secondary Subplot: Drawdown & Rolling Statistics */}
      {showLowerPanel && (
        <div className="border border-slate-200 rounded-lg bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {toggles.drawdown && toggles.rolling
                  ? `Underwater Drawdown & ${rollingWindowMonths}-Month Rolling Statistics`
                  : toggles.drawdown
                    ? 'Underwater Drawdown (%)'
                    : `${rollingWindowMonths}-Month Rolling Statistics`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {toggles.drawdown && toggles.rolling
                  ? 'Left axis: Drawdown (%) · Right axis: Rolling Performance / Volatility / Sharpe'
                  : toggles.drawdown
                    ? 'Peak-to-trough percentage decline over the selected timeframe'
                    : `Rolling annualized return, volatility, and Sharpe ratio (${rollingWindowMonths}-month window)`}
              </p>
            </div>

            {toggles.rolling && (
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'return', label: 'Return' },
                    { key: 'volatility', label: 'Volatility' },
                    { key: 'sharpe', label: 'Sharpe' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setRollingMetric(tab.key)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      rollingMetric === tab.key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="w-full h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={result.points}
                syncId="quantfolio-charts"
                margin={{ top: 6, right: toggles.drawdown && toggles.rolling ? 16 : 8, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatAxisDate}
                  minTickGap={42}
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />

                {/* Left Axis: Drawdown if drawdown is on, else Rolling */}
                <YAxis
                  yAxisId="ddLeft"
                  width={62}
                  tickFormatter={(v: number) =>
                    toggles.drawdown
                      ? `${v.toFixed(0)}%`
                      : rollingMetric === 'sharpe'
                        ? v.toFixed(1)
                        : `${v.toFixed(0)}%`
                  }
                  tick={{
                    fontSize: 11,
                    fill: toggles.drawdown ? '#b91c1c' : '#475569',
                    fontFamily: 'IBM Plex Mono',
                  }}
                  axisLine={false}
                  tickLine={false}
                />

                {/* Secondary Y-Axis when both Drawdown AND Rolling are enabled */}
                {toggles.drawdown && toggles.rolling && (
                  <YAxis
                    yAxisId="rollRight"
                    orientation="right"
                    width={56}
                    tickFormatter={(v: number) =>
                      rollingMetric === 'sharpe' ? v.toFixed(1) : `${v.toFixed(0)}%`
                    }
                    tick={{ fontSize: 11, fill: '#1d4ed8', fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                )}

                <Tooltip content={renderLowerTooltip as never} />

                <ReferenceLine yAxisId="ddLeft" y={0} stroke="#94a3b8" strokeDasharray="2 4" />

                {toggles.drawdown && (
                  <Area
                    yAxisId="ddLeft"
                    type="monotone"
                    dataKey="drawdownPct"
                    name="Portfolio Drawdown"
                    stroke="#dc2626"
                    strokeWidth={1.6}
                    fill="#dc2626"
                    fillOpacity={0.12}
                    isAnimationActive={false}
                  />
                )}

                {toggles.drawdown && toggles.benchmark && (
                  <Line
                    yAxisId="ddLeft"
                    type="monotone"
                    dataKey="benchmarkDrawdownPct"
                    name={`${benchmarkSymbol} Drawdown`}
                    stroke="#64748b"
                    strokeWidth={1.25}
                    strokeDasharray="4 4"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}

                {toggles.rolling && (rollingMetric === 'all' || rollingMetric === 'return') && (
                  <Line
                    yAxisId={toggles.drawdown ? 'rollRight' : 'ddLeft'}
                    type="monotone"
                    dataKey="rollingReturnPct"
                    name="Rolling Return (%)"
                    stroke="#1d4ed8"
                    strokeWidth={1.75}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}

                {toggles.rolling && (rollingMetric === 'all' || rollingMetric === 'volatility') && (
                  <Line
                    yAxisId={toggles.drawdown ? 'rollRight' : 'ddLeft'}
                    type="monotone"
                    dataKey="rollingVolatilityPct"
                    name="Rolling Volatility (%)"
                    stroke="#d97706"
                    strokeWidth={1.6}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}

                {toggles.rolling && (rollingMetric === 'all' || rollingMetric === 'sharpe') && (
                  <Line
                    yAxisId={toggles.drawdown ? 'rollRight' : 'ddLeft'}
                    type="monotone"
                    dataKey="rollingSharpe"
                    name="Rolling Sharpe"
                    stroke="#059669"
                    strokeWidth={1.6}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}

                {toggles.rolling && toggles.benchmark && rollingMetric === 'return' && (
                  <Line
                    yAxisId={toggles.drawdown ? 'rollRight' : 'ddLeft'}
                    type="monotone"
                    dataKey="benchmarkRollingReturnPct"
                    name={`${benchmarkSymbol} Rolling Return`}
                    stroke="#64748b"
                    strokeWidth={1.35}
                    strokeDasharray="4 4"
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}

                {toggles.rolling && toggles.benchmark && rollingMetric === 'sharpe' && (
                  <Line
                    yAxisId={toggles.drawdown ? 'rollRight' : 'ddLeft'}
                    type="monotone"
                    dataKey="benchmarkRollingSharpe"
                    name={`${benchmarkSymbol} Rolling Sharpe`}
                    stroke="#64748b"
                    strokeWidth={1.35}
                    strokeDasharray="4 4"
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
