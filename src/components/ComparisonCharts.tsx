import React, { useState } from 'react';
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
import { BENCHMARK_MAP, ETF_CHART_PALETTE } from '../data/etfCatalog.ts';
import type {
  ComparisonChartPoint,
  UsVsEqtComparisonResult,
} from '../types/portfolio.ts';

interface ComparisonChartsProps {
  comparison: UsVsEqtComparisonResult;
  benchmarkSymbol: string;
  rollingWindowMonths: number;
}

type LowerViewMode = 'spread' | 'drawdown' | 'tracking';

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
  return `$${val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const ComparisonCharts: React.FC<ComparisonChartsProps> = ({
  comparison,
  benchmarkSymbol,
  rollingWindowMonths,
}) => {
  const [valueMode, setValueMode] = useState<'pct' | 'usd'>('pct');
  const [showBenchmark, setShowBenchmark] = useState<boolean>(true);
  const [showIndividualPairs, setShowIndividualPairs] = useState<boolean>(false);
  const [lowerView, setLowerView] = useState<LowerViewMode>('spread');

  const benchmarkName = BENCHMARK_MAP[benchmarkSymbol]?.name ?? benchmarkSymbol;

  const renderPrimaryTooltip = ({
    active,
    payload,
    label,
  }: {
    active?: boolean;
    payload?: Array<{ payload?: ComparisonChartPoint }>;
    label?: string;
  }) => {
    if (!active || !payload || payload.length === 0) return null;
    const pt = payload[0]?.payload;
    if (!pt) return null;

    return (
      <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-sm px-3.5 py-2.5 text-xs min-w-[230px]">
        <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-slate-100">
          <span className="font-mono font-semibold text-slate-900">{label}</span>
          {(pt.usRebalanced || pt.eqtRebalanced) && (
            <span className="text-[11px] font-medium text-blue-700">Rebalanced</span>
          )}
        </div>

        <div className="space-y-1 font-mono tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-700 font-sans font-medium flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-blue-700 inline-block" />
              US Portfolio
            </span>
            <span className="font-semibold text-slate-900">
              {valueMode === 'pct' ? formatSignedPct(pt.usPct) : formatUsd(pt.usValue)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-700 font-sans font-medium flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-teal-700 inline-block" />
              EQT Portfolio
            </span>
            <span className="font-semibold text-teal-800">
              {valueMode === 'pct' ? formatSignedPct(pt.eqtPct) : formatUsd(pt.eqtValue)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 pt-1 mt-1 border-t border-slate-100">
            <span className="text-slate-500 font-sans">Spread (EQT − US)</span>
            <span
              className={`font-semibold ${
                pt.spreadPct >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {valueMode === 'pct'
                ? formatSignedPct(pt.spreadPct)
                : `${pt.eqtValue - pt.usValue >= 0 ? '+' : '-'}$${Math.abs(
                    pt.eqtValue - pt.usValue
                  ).toFixed(2)}`}
            </span>
          </div>

          {showBenchmark && pt.benchmarkPct !== undefined && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 font-sans flex items-center gap-1.5">
                <span className="w-2.5 border-t border-dashed border-slate-500 inline-block" />
                {benchmarkSymbol}
              </span>
              <span className="text-slate-700">
                {valueMode === 'pct'
                  ? formatSignedPct(pt.benchmarkPct)
                  : formatUsd(pt.benchmarkValue)}
              </span>
            </div>
          )}

          {showIndividualPairs && valueMode === 'pct' && (
            <div className="pt-1.5 mt-1.5 border-t border-slate-100 space-y-1">
              {comparison.pairedHoldings.map((h) => {
                const uVal = pt[`us_${h.usSymbol}`] as number | undefined;
                const eVal = pt[`eqt_${h.eqtSymbol}`] as number | undefined;
                return (
                  <div
                    key={`${h.usSymbol}-${h.eqtSymbol}`}
                    className="flex items-center justify-between gap-3 text-[11px]"
                  >
                    <span className="text-slate-500">
                      {h.usSymbol} / {h.eqtSymbol}
                    </span>
                    <span className="text-slate-700">
                      {formatSignedPct(uVal)} / {formatSignedPct(eVal)}
                    </span>
                  </div>
                );
              })}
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
    payload?: Array<{ payload?: ComparisonChartPoint }>;
    label?: string;
  }) => {
    if (!active || !payload || payload.length === 0) return null;
    const pt = payload[0]?.payload;
    if (!pt) return null;

    return (
      <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-sm px-3.5 py-2.5 text-xs min-w-[220px]">
        <div className="font-mono font-semibold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100">
          {label}
        </div>
        <div className="space-y-1 font-mono tabular-nums">
          {lowerView === 'spread' && (
            <>
              <div className="flex items-center justify-between gap-4">
                <span className="font-sans text-slate-600">Cumulative Spread</span>
                <span
                  className={`font-semibold ${
                    pt.spreadPct >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatSignedPct(pt.spreadPct)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-sans text-slate-500">Value Delta ($10k)</span>
                <span className="text-slate-800">
                  {pt.eqtValue - pt.usValue >= 0 ? '+' : '-'}$
                  {Math.abs(pt.eqtValue - pt.usValue).toFixed(2)}
                </span>
              </div>
            </>
          )}

          {lowerView === 'drawdown' && (
            <>
              <div className="flex items-center justify-between gap-4">
                <span className="font-sans text-blue-700 font-medium">US Drawdown</span>
                <span className="text-slate-900">{pt.usDrawdownPct.toFixed(2)}%</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-sans text-teal-700 font-medium">EQT Drawdown</span>
                <span className="text-slate-900">{pt.eqtDrawdownPct.toFixed(2)}%</span>
              </div>
              {showBenchmark && pt.benchmarkDrawdownPct !== undefined && (
                <div className="flex items-center justify-between gap-4">
                  <span className="font-sans text-slate-500">{benchmarkSymbol} Drawdown</span>
                  <span className="text-slate-700">{pt.benchmarkDrawdownPct.toFixed(2)}%</span>
                </div>
              )}
            </>
          )}

          {lowerView === 'tracking' && (
            <>
              <div className="flex items-center justify-between gap-4">
                <span className="font-sans text-amber-700 font-medium">
                  Tracking Error ({rollingWindowMonths}m)
                </span>
                <span className="text-slate-900">
                  {pt.rollingTrackingErrorPct !== null
                    ? `${pt.rollingTrackingErrorPct.toFixed(2)}%`
                    : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-sans text-teal-700">
                  Rolling Spread ({rollingWindowMonths}m)
                </span>
                <span className="text-slate-900">{formatSignedPct(pt.rollingSpreadPct)}</span>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Comparison Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showBenchmark}
              onChange={(e) => setShowBenchmark(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 accent-blue-700 cursor-pointer"
            />
            <span>Benchmark ({benchmarkSymbol})</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showIndividualPairs}
              onChange={(e) => setShowIndividualPairs(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 accent-blue-700 cursor-pointer"
            />
            <span>Individual ETF Legs</span>
          </label>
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

      {/* Primary Head-to-Head US vs EQT Chart */}
      <div className="border border-slate-200 rounded-lg bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              US vs EQT Cumulative Performance
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {comparison.dateRangeLabel}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {comparison.metrics.commonSessions} common trading sessions
              <span className="mx-1.5" aria-hidden="true">·</span>
              USD adjusted total return
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-blue-700 inline-block" />
              US Portfolio
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-teal-700 inline-block" />
              EQT Portfolio (UCITS)
            </span>
            {showBenchmark && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 border-t-2 border-dashed border-slate-500 inline-block" />
                {benchmarkSymbol} ({benchmarkName})
              </span>
            )}
          </div>
        </div>

        <div className="w-full h-[380px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={comparison.points}
              syncId="quantfolio-comparison"
              margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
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
                tickFormatter={(v: number) =>
                  valueMode === 'pct'
                    ? `${v > 0 ? '+' : ''}${v.toFixed(0)}%`
                    : `$${(v / 1000).toFixed(1)}k`
                }
                width={62}
                tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={renderPrimaryTooltip as never} />

              <ReferenceLine
                y={valueMode === 'pct' ? 0 : 10000}
                stroke="#94a3b8"
                strokeDasharray="2 4"
                strokeWidth={1}
              />

              {/* Optional individual US (solid thin) & EQT (dashed thin) pair legs */}
              {showIndividualPairs &&
                valueMode === 'pct' &&
                comparison.pairedHoldings.map((pair, idx) => {
                  const color = ETF_CHART_PALETTE[idx % ETF_CHART_PALETTE.length];
                  return (
                    <React.Fragment key={`${pair.usSymbol}-${pair.eqtSymbol}`}>
                      <Line
                        type="monotone"
                        dataKey={`us_${pair.usSymbol}`}
                        name={`US ${pair.usSymbol}`}
                        stroke={color}
                        strokeWidth={1.15}
                        strokeOpacity={0.55}
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey={`eqt_${pair.eqtSymbol}`}
                        name={`EQT ${pair.eqtSymbol}`}
                        stroke={color}
                        strokeWidth={1.15}
                        strokeDasharray="3 3"
                        strokeOpacity={0.55}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </React.Fragment>
                  );
                })}

              {showBenchmark && (
                <Line
                  type="monotone"
                  dataKey={valueMode === 'pct' ? 'benchmarkPct' : 'benchmarkValue'}
                  name={benchmarkSymbol}
                  stroke="#64748b"
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                  dot={false}
                  isAnimationActive={false}
                />
              )}

              <Line
                type="monotone"
                dataKey={valueMode === 'pct' ? 'usPct' : 'usValue'}
                name="US Portfolio"
                stroke="#1d4ed8"
                strokeWidth={2.25}
                dot={false}
                activeDot={{ r: 4, fill: '#1d4ed8', stroke: '#ffffff', strokeWidth: 2 }}
                isAnimationActive={false}
              />

              <Line
                type="monotone"
                dataKey={valueMode === 'pct' ? 'eqtPct' : 'eqtValue'}
                name="EQT Portfolio"
                stroke="#0f766e"
                strokeWidth={2.25}
                dot={false}
                activeDot={{ r: 4, fill: '#0f766e', stroke: '#ffffff', strokeWidth: 2 }}
                isAnimationActive={false}
              />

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

        {showIndividualPairs && valueMode === 'usd' && (
          <p className="mt-2 text-[11px] text-slate-500">
            Switch to Return (%) scale to overlay normalized individual US and EQT leg curves.
          </p>
        )}
      </div>

      {/* Synchronized Secondary Diagnostic Subplot */}
      <div className="border border-slate-200 rounded-lg bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {lowerView === 'spread'
                ? 'Cumulative Return Spread (EQT − US)'
                : lowerView === 'drawdown'
                  ? 'Underwater Drawdown Comparison'
                  : `${rollingWindowMonths}-Month Rolling Tracking Error & Spread`}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {lowerView === 'spread'
                ? 'Positive values indicate EQT (UCITS) outperformance over the equivalent US portfolio'
                : lowerView === 'drawdown'
                  ? 'Side-by-side peak-to-trough percentage declines on common trading days'
                  : `Annualized ${rollingWindowMonths}-month tracking error (left) vs annualized rolling spread (right)`}
            </p>
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            {(
              [
                { key: 'spread', label: 'Spread' },
                { key: 'drawdown', label: 'Drawdown' },
                { key: 'tracking', label: `Tracking (${rollingWindowMonths}m)` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setLowerView(tab.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  lowerView === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="w-full h-[230px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={comparison.points}
              syncId="quantfolio-comparison"
              margin={{ top: 6, right: lowerView === 'tracking' ? 16 : 12, left: 4, bottom: 4 }}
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
                width={62}
                tickFormatter={(v: number) => `${v > 0 && lowerView === 'spread' ? '+' : ''}${v.toFixed(1)}%`}
                tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
              />

              {lowerView === 'tracking' && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  width={56}
                  tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`}
                  tick={{ fontSize: 11, fill: '#0f766e', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
              )}

              <Tooltip content={renderLowerTooltip as never} />
              <ReferenceLine yAxisId="left" y={0} stroke="#94a3b8" strokeDasharray="2 4" />

              {lowerView === 'spread' && (
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="spreadPct"
                  name="EQT − US Spread"
                  stroke="#0f766e"
                  strokeWidth={1.75}
                  fill="#0f766e"
                  fillOpacity={0.14}
                  isAnimationActive={false}
                />
              )}

              {lowerView === 'drawdown' && (
                <>
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="usDrawdownPct"
                    name="US Drawdown"
                    stroke="#1d4ed8"
                    strokeWidth={1.6}
                    fill="#1d4ed8"
                    fillOpacity={0.1}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="eqtDrawdownPct"
                    name="EQT Drawdown"
                    stroke="#0f766e"
                    strokeWidth={1.75}
                    dot={false}
                    isAnimationActive={false}
                  />
                  {showBenchmark && (
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="benchmarkDrawdownPct"
                      name={`${benchmarkSymbol} Drawdown`}
                      stroke="#64748b"
                      strokeWidth={1.2}
                      strokeDasharray="4 4"
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                </>
              )}

              {lowerView === 'tracking' && (
                <>
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="rollingTrackingErrorPct"
                    name="Rolling Tracking Error (%)"
                    stroke="#d97706"
                    strokeWidth={1.6}
                    fill="#d97706"
                    fillOpacity={0.12}
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="rollingSpreadPct"
                    name="Rolling Return Spread (%)"
                    stroke="#0f766e"
                    strokeWidth={1.6}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
