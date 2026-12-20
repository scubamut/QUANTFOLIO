import React from 'react';
import { BENCHMARK_MAP, ETF_CHART_PALETTE } from '../data/etfCatalog.ts';
import type { UsVsEqtComparisonResult } from '../types/portfolio.ts';

function fmtSignedPct(val: number): string {
  return `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`;
}

function fmtSignedNum(val: number, digits = 2): string {
  return `${val >= 0 ? '+' : ''}${val.toFixed(digits)}`;
}

function fmtNum(val: number | null, digits = 2): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return val.toFixed(digits);
}

export const ComparisonKpiStrip: React.FC<{
  comparison: UsVsEqtComparisonResult;
}> = ({ comparison }) => {
  const { usResult, eqtResult, metrics } = comparison;
  const us = usResult.portfolioRisk;
  const eqt = eqtResult.portfolioRisk;

  const kpis = [
    {
      label: 'US Portfolio Return',
      value: fmtSignedPct(us.totalReturnPct),
      positive: us.totalReturnPct >= 0,
      sub: `CAGR ${fmtSignedPct(us.cagrPct)} · Sharpe ${us.sharpeRatio.toFixed(2)}`,
    },
    {
      label: 'EQT Portfolio Return',
      value: fmtSignedPct(eqt.totalReturnPct),
      positive: eqt.totalReturnPct >= 0,
      sub: `CAGR ${fmtSignedPct(eqt.cagrPct)} · Sharpe ${eqt.sharpeRatio.toFixed(2)}`,
    },
    {
      label: 'Spread (EQT − US)',
      value: fmtSignedPct(metrics.cumulativeSpreadPct),
      positive: metrics.cumulativeSpreadPct >= 0,
      sub: `${metrics.annualizedTrackingDiffPct >= 0 ? '+' : ''}${metrics.annualizedTrackingDiffPct.toFixed(2)}%/yr · ${
        metrics.endingValueDeltaUsd >= 0 ? '+' : '-'
      }$${Math.abs(metrics.endingValueDeltaUsd).toFixed(0)} on $10k`,
    },
    {
      label: 'Tracking Error / Corr.',
      value: `${metrics.trackingErrorPct.toFixed(2)}%`,
      positive: null,
      sub: `r = ${metrics.correlation.toFixed(3)} · R² = ${(metrics.rSquared * 100).toFixed(1)}%`,
    },
    {
      label: 'Weighted EQT OCF',
      value: `${metrics.weightedEqtOcfPct.toFixed(2)}%`,
      positive: null,
      sub: `Max DD Δ ${fmtSignedPct(metrics.maxDrawdownDeltaPct)} · β ${metrics.betaEqtToUs.toFixed(2)}`,
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 border border-slate-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
      {kpis.map((kpi) => (
        <div key={kpi.label} className="px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
          <div
            className={`mt-1 text-xl font-mono font-semibold tabular-nums tracking-tight ${
              kpi.positive === true
                ? 'text-emerald-700'
                : kpi.positive === false
                  ? 'text-red-600'
                  : 'text-slate-900'
            }`}
          >
            {kpi.value}
          </div>
          <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 truncate">
            {kpi.sub}
          </div>
        </div>
      ))}
    </div>
  );
};

export const PairedHoldingsTable: React.FC<{
  comparison: UsVsEqtComparisonResult;
}> = ({ comparison }) => {
  const { pairedHoldings, metrics } = comparison;

  return (
    <section className="border border-slate-200 rounded-lg bg-white overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Mapped US vs EQT Holdings Breakdown
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Side-by-side return, tracking error, correlation, and UCITS Ongoing Charges Figure (OCF%) per ETF pair
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500">
          Weighted EQT OCF: {metrics.weightedEqtOcfPct.toFixed(2)}%
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4">US → EQT Pair</th>
              <th className="py-2.5 px-3">ISIN & Asset Class</th>
              <th className="py-2.5 px-3 text-right">Weight</th>
              <th className="py-2.5 px-3 text-right">EQT OCF</th>
              <th className="py-2.5 px-3 text-right">US Return</th>
              <th className="py-2.5 px-3 text-right">EQT Return</th>
              <th className="py-2.5 px-3 text-right">Spread</th>
              <th className="py-2.5 px-3 text-right">Track Err</th>
              <th className="py-2.5 px-4 text-right">Corr (r)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {pairedHoldings.map((h, idx) => (
              <tr
                key={`${h.usSymbol}-${h.eqtSymbol}`}
                className="hover:bg-slate-50/70 transition-colors"
              >
                <td className="py-2.5 px-4 whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{
                        backgroundColor: ETF_CHART_PALETTE[idx % ETF_CHART_PALETTE.length],
                      }}
                      aria-hidden="true"
                    />
                    <div>
                      <div className="font-mono font-semibold text-slate-900">
                        <span className="text-blue-800">{h.usSymbol}</span>
                        <span className="mx-1.5 text-slate-400 font-normal">→</span>
                        <span className="text-teal-800">{h.eqtSymbol}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[210px]">
                        {h.name}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-mono text-[11px] text-slate-700">{h.isin}</div>
                  <div className="text-[11px] text-slate-500 whitespace-nowrap">
                    {h.assetClass}
                    {h.fxConverted && (
                      <span className="text-slate-400"> · {h.originalCurrency}→USD</span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                  {h.targetWeightPct.toFixed(0)}%
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                  {h.ocfLabel}
                </td>
                <td
                  className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                    h.usTotalReturnPct >= 0 ? 'text-slate-900' : 'text-red-600'
                  }`}
                >
                  {fmtSignedPct(h.usTotalReturnPct)}
                </td>
                <td
                  className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                    h.eqtTotalReturnPct >= 0 ? 'text-slate-900' : 'text-red-600'
                  }`}
                >
                  {fmtSignedPct(h.eqtTotalReturnPct)}
                </td>
                <td
                  className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums ${
                    h.returnSpreadPct >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {fmtSignedPct(h.returnSpreadPct)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                  {h.pairTrackingErrorPct !== null ? `${h.pairTrackingErrorPct.toFixed(2)}%` : '—'}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                  {fmtNum(h.pairCorrelation, 3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export const ComparisonRiskMatrix: React.FC<{
  comparison: UsVsEqtComparisonResult;
  benchmarkSymbol: string;
}> = ({ comparison, benchmarkSymbol }) => {
  const us = comparison.usResult.portfolioRisk;
  const eqt = comparison.eqtResult.portfolioRisk;
  const br = comparison.usResult.benchmarkRisk;
  const m = comparison.metrics;
  const benchmarkName = BENCHMARK_MAP[benchmarkSymbol]?.name ?? benchmarkSymbol;

  const rows: Array<{
    metric: string;
    usVal: string;
    eqtVal: string;
    delta: string;
    deltaPositive?: boolean | null;
    benchVal: string;
  }> = [
    {
      metric: 'Total Cumulative Return',
      usVal: fmtSignedPct(us.totalReturnPct),
      eqtVal: fmtSignedPct(eqt.totalReturnPct),
      delta: fmtSignedPct(m.cumulativeSpreadPct),
      deltaPositive: m.cumulativeSpreadPct >= 0,
      benchVal: br ? fmtSignedPct(br.totalReturnPct) : '—',
    },
    {
      metric: 'Annualized Return (CAGR)',
      usVal: fmtSignedPct(us.cagrPct),
      eqtVal: fmtSignedPct(eqt.cagrPct),
      delta: fmtSignedPct(m.annualizedTrackingDiffPct),
      deltaPositive: m.annualizedTrackingDiffPct >= 0,
      benchVal: br ? fmtSignedPct(br.cagrPct) : '—',
    },
    {
      metric: 'Annualized Volatility',
      usVal: `${us.annualizedVolatilityPct.toFixed(2)}%`,
      eqtVal: `${eqt.annualizedVolatilityPct.toFixed(2)}%`,
      delta: fmtSignedPct(m.volatilityDeltaPct),
      deltaPositive: m.volatilityDeltaPct <= 0,
      benchVal: br ? `${br.annualizedVolatilityPct.toFixed(2)}%` : '—',
    },
    {
      metric: 'Sharpe Ratio (Rf = 4.0%)',
      usVal: fmtNum(us.sharpeRatio),
      eqtVal: fmtNum(eqt.sharpeRatio),
      delta: fmtSignedNum(m.sharpeDelta),
      deltaPositive: m.sharpeDelta >= 0,
      benchVal: br ? fmtNum(br.sharpeRatio) : '—',
    },
    {
      metric: 'Sortino Ratio',
      usVal: fmtNum(us.sortinoRatio),
      eqtVal: fmtNum(eqt.sortinoRatio),
      delta: fmtSignedNum(eqt.sortinoRatio - us.sortinoRatio),
      deltaPositive: eqt.sortinoRatio >= us.sortinoRatio,
      benchVal: br ? fmtNum(br.sortinoRatio) : '—',
    },
    {
      metric: 'Maximum Drawdown',
      usVal: `${us.maxDrawdownPct.toFixed(2)}%`,
      eqtVal: `${eqt.maxDrawdownPct.toFixed(2)}%`,
      delta: fmtSignedPct(m.maxDrawdownDeltaPct),
      deltaPositive: m.maxDrawdownDeltaPct >= 0,
      benchVal: br ? `${br.maxDrawdownPct.toFixed(2)}%` : '—',
    },
    {
      metric: 'Calmar Ratio',
      usVal: fmtNum(us.calmarRatio),
      eqtVal: fmtNum(eqt.calmarRatio),
      delta: fmtSignedNum(eqt.calmarRatio - us.calmarRatio),
      deltaPositive: eqt.calmarRatio >= us.calmarRatio,
      benchVal: br ? fmtNum(br.calmarRatio) : '—',
    },
    {
      metric: 'Historical VaR (95%)',
      usVal: `${us.var95Pct.toFixed(2)}%`,
      eqtVal: `${eqt.var95Pct.toFixed(2)}%`,
      delta: fmtSignedPct(eqt.var95Pct - us.var95Pct),
      deltaPositive: null,
      benchVal: br ? `${br.var95Pct.toFixed(2)}%` : '—',
    },
    {
      metric: 'Conditional VaR / CVaR (95%)',
      usVal: `${us.cvar95Pct.toFixed(2)}%`,
      eqtVal: `${eqt.cvar95Pct.toFixed(2)}%`,
      delta: fmtSignedPct(eqt.cvar95Pct - us.cvar95Pct),
      deltaPositive: null,
      benchVal: br ? `${br.cvar95Pct.toFixed(2)}%` : '—',
    },
    {
      metric: 'Beta vs Benchmark',
      usVal: fmtNum(us.betaVsBenchmark),
      eqtVal: fmtNum(eqt.betaVsBenchmark),
      delta:
        us.betaVsBenchmark !== null && eqt.betaVsBenchmark !== null
          ? fmtSignedNum(eqt.betaVsBenchmark - us.betaVsBenchmark)
          : '—',
      deltaPositive: null,
      benchVal: '1.00',
    },
    {
      metric: 'Annualized Tracking Error (EQT vs US)',
      usVal: '—',
      eqtVal: `${m.trackingErrorPct.toFixed(2)}%`,
      delta: `IR ${fmtSignedNum(m.informationRatio)}`,
      deltaPositive: null,
      benchVal: '—',
    },
    {
      metric: 'US ↔ EQT Correlation / R²',
      usVal: '1.000',
      eqtVal: `${m.correlation.toFixed(3)}`,
      delta: `R² ${(m.rSquared * 100).toFixed(1)}%`,
      deltaPositive: null,
      benchVal: '—',
    },
    {
      metric: 'Rebalance Events Executed',
      usVal: String(us.rebalanceCount),
      eqtVal: String(eqt.rebalanceCount),
      delta: fmtSignedNum(eqt.rebalanceCount - us.rebalanceCount, 0),
      deltaPositive: null,
      benchVal: '0',
    },
  ];

  return (
    <section className="border border-slate-200 rounded-lg bg-white overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            US vs EQT Institutional Risk & Tracking Matrix
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Direct comparison of US-domiciled ETFs against UCITS (EQT) equivalents and {benchmarkSymbol} ({benchmarkName})
          </p>
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          Risk-free rate: 4.00% annual
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4">Metric</th>
              <th className="py-2.5 px-4 text-right text-blue-800">US Portfolio</th>
              <th className="py-2.5 px-4 text-right text-teal-800">EQT Portfolio</th>
              <th className="py-2.5 px-4 text-right">Delta (EQT − US)</th>
              <th className="py-2.5 px-4 text-right">Benchmark ({benchmarkSymbol})</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {rows.map((row) => (
              <tr key={row.metric} className="hover:bg-slate-50/70 transition-colors">
                <td className="py-2.5 px-4 font-medium text-slate-800">{row.metric}</td>
                <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                  {row.usVal}
                </td>
                <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-teal-900">
                  {row.eqtVal}
                </td>
                <td
                  className={`py-2.5 px-4 text-right font-mono font-medium tabular-nums ${
                    row.deltaPositive === true
                      ? 'text-emerald-700'
                      : row.deltaPositive === false
                        ? 'text-red-600'
                        : 'text-slate-600'
                  }`}
                >
                  {row.delta}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                  {row.benchVal}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
