import React from 'react';
import { BENCHMARK_MAP, ETF_CHART_PALETTE } from '../data/etfCatalog.ts';
import type { PortfolioAnalyticsResult } from '../types/portfolio.ts';

interface AnalyticsTablesProps {
  result: PortfolioAnalyticsResult;
  benchmarkSymbol: string;
  activeSection: 'overview' | 'holdings' | 'risk';
}

function fmtSignedPct(val: number): string {
  return `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`;
}

function fmtNum(val: number | null, digits = 2): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return val.toFixed(digits);
}

export const KpiStrip: React.FC<{
  result: PortfolioAnalyticsResult;
  benchmarkSymbol: string;
}> = ({ result, benchmarkSymbol }) => {
  const { portfolioRisk: pr, benchmarkRisk: br } = result;
  const latestPoint = result.points[result.points.length - 1];

  const kpis = [
    {
      label: 'Total Return',
      value: fmtSignedPct(pr.totalReturnPct),
      positive: pr.totalReturnPct >= 0,
      sub: br
        ? `vs ${benchmarkSymbol} ${fmtSignedPct(br.totalReturnPct)}`
        : `$10k → $${latestPoint.portfolioValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
    },
    {
      label: 'CAGR (Annualized)',
      value: fmtSignedPct(pr.cagrPct),
      positive: pr.cagrPct >= 0,
      sub: `Volatility ${pr.annualizedVolatilityPct.toFixed(2)}%`,
    },
    {
      label: 'Sharpe Ratio',
      value: pr.sharpeRatio.toFixed(2),
      positive: pr.sharpeRatio >= 1 ? true : pr.sharpeRatio < 0 ? false : null,
      sub: `Sortino ${pr.sortinoRatio.toFixed(2)} · Rf 4.0%`,
    },
    {
      label: 'Max Drawdown',
      value: `${pr.maxDrawdownPct.toFixed(2)}%`,
      positive: false,
      sub: br ? `${benchmarkSymbol} ${br.maxDrawdownPct.toFixed(2)}%` : `Calmar ${pr.calmarRatio.toFixed(2)}`,
    },
    {
      label: 'VaR / CVaR (95%)',
      value: `${pr.var95Pct.toFixed(2)}%`,
      positive: null,
      sub: `CVaR ${pr.cvar95Pct.toFixed(2)}% · ${pr.rebalanceCount} rebal.`,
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

export const AnalyticsTables: React.FC<AnalyticsTablesProps> = ({
  result,
  benchmarkSymbol,
  activeSection,
}) => {
  const { portfolioRisk: pr, benchmarkRisk: br, holdings, rebalanceEvents } = result;
  const benchmarkName = BENCHMARK_MAP[benchmarkSymbol]?.name ?? benchmarkSymbol;

  const riskRows: Array<{
    metric: string;
    portfolio: string;
    benchmark: string;
    note: string;
  }> = [
    {
      metric: 'Total Cumulative Return',
      portfolio: fmtSignedPct(pr.totalReturnPct),
      benchmark: br ? fmtSignedPct(br.totalReturnPct) : '—',
      note: 'Adjusted close total return',
    },
    {
      metric: 'Annualized Return (CAGR)',
      portfolio: fmtSignedPct(pr.cagrPct),
      benchmark: br ? fmtSignedPct(br.cagrPct) : '—',
      note: 'Compound annual growth rate',
    },
    {
      metric: 'Annualized Volatility',
      portfolio: `${pr.annualizedVolatilityPct.toFixed(2)}%`,
      benchmark: br ? `${br.annualizedVolatilityPct.toFixed(2)}%` : '—',
      note: 'Standard deviation of period returns',
    },
    {
      metric: 'Sharpe Ratio (Rf = 4.0%)',
      portfolio: fmtNum(pr.sharpeRatio),
      benchmark: br ? fmtNum(br.sharpeRatio) : '—',
      note: 'Excess return per unit of total risk',
    },
    {
      metric: 'Sortino Ratio',
      portfolio: fmtNum(pr.sortinoRatio),
      benchmark: br ? fmtNum(br.sortinoRatio) : '—',
      note: 'Excess return per unit of downside risk',
    },
    {
      metric: 'Historical VaR (95%)',
      portfolio: `${pr.var95Pct.toFixed(2)}%`,
      benchmark: br ? `${br.var95Pct.toFixed(2)}%` : '—',
      note: '5th percentile single-period return',
    },
    {
      metric: 'Conditional VaR / CVaR (95%)',
      portfolio: `${pr.cvar95Pct.toFixed(2)}%`,
      benchmark: br ? `${br.cvar95Pct.toFixed(2)}%` : '—',
      note: 'Expected shortfall beyond 95% VaR',
    },
    {
      metric: 'Maximum Drawdown',
      portfolio: `${pr.maxDrawdownPct.toFixed(2)}%`,
      benchmark: br ? `${br.maxDrawdownPct.toFixed(2)}%` : '—',
      note: 'Largest peak-to-trough decline',
    },
    {
      metric: 'Calmar Ratio',
      portfolio: fmtNum(pr.calmarRatio),
      benchmark: br ? fmtNum(br.calmarRatio) : '—',
      note: 'CAGR divided by abs(Max Drawdown)',
    },
    {
      metric: 'Beta vs Benchmark',
      portfolio: fmtNum(pr.betaVsBenchmark),
      benchmark: '1.00',
      note: `Sensitivity relative to ${benchmarkSymbol}`,
    },
    {
      metric: 'Annualized Alpha (Jensen)',
      portfolio: pr.alphaAnnualizedPct !== null ? fmtSignedPct(pr.alphaAnnualizedPct) : '—',
      benchmark: '0.00%',
      note: `Risk-adjusted excess return vs ${benchmarkSymbol}`,
    },
    {
      metric: 'Correlation vs Benchmark',
      portfolio: fmtNum(pr.correlationVsBenchmark),
      benchmark: '1.00',
      note: 'Pearson period return correlation',
    },
    {
      metric: 'Positive Periods / Best / Worst',
      portfolio: `${pr.positivePeriodsPct.toFixed(1)}% · ${fmtSignedPct(pr.bestPeriodPct)} / ${fmtSignedPct(pr.worstPeriodPct)}`,
      benchmark: br
        ? `${br.positivePeriodsPct.toFixed(1)}% · ${fmtSignedPct(br.bestPeriodPct)} / ${fmtSignedPct(br.worstPeriodPct)}`
        : '—',
      note: 'Hit rate and period return extremes',
    },
  ];

  const showHoldings = activeSection === 'overview' || activeSection === 'holdings';
  const showRisk = activeSection === 'overview' || activeSection === 'risk';

  return (
    <div className="space-y-6">
      {/* Holdings Breakdown Table */}
      {showHoldings && (
        <section id="holdings-section" className="border border-slate-200 rounded-lg bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Portfolio Holdings & Drift</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Target weights, ending post-rebalance weights, standalone performance, and return attribution
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {rebalanceEvents.length} rebalance {rebalanceEvents.length === 1 ? 'event' : 'events'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">ETF</th>
                  <th className="py-2.5 px-3">Asset Class</th>
                  <th className="py-2.5 px-3 text-right">Target Wt</th>
                  <th className="py-2.5 px-3 text-right">End Wt</th>
                  <th className="py-2.5 px-3 text-right">Drift</th>
                  <th className="py-2.5 px-3 text-right">Return</th>
                  <th className="py-2.5 px-3 text-right">Volatility</th>
                  <th className="py-2.5 px-4 text-right">Sharpe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {holdings.map((h, idx) => (
                  <tr key={h.symbol} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: ETF_CHART_PALETTE[idx % ETF_CHART_PALETTE.length] }}
                          aria-hidden="true"
                        />
                        <div>
                          <div className="font-mono font-semibold text-slate-900">{h.symbol}</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                            {h.name}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{h.category}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {h.targetWeightPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {h.endingWeightPct.toFixed(1)}%
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                        Math.abs(h.driftPct) >= 1 ? 'text-amber-700 font-medium' : 'text-slate-500'
                      }`}
                    >
                      {fmtSignedPct(h.driftPct)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-medium tabular-nums ${
                        h.totalReturnPct >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {fmtSignedPct(h.totalReturnPct)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {h.annualizedVolPct.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {h.sharpeRatio.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {rebalanceEvents.length > 0 && (
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/40 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
              <span className="font-semibold text-slate-700">Recent Rebalances:</span>
              {rebalanceEvents.slice(-5).map((ev, idx) => (
                <span key={`${ev.date}-${idx}`} className="font-mono tabular-nums">
                  {ev.date} ({ev.reason === 'threshold' ? `drift ${ev.maxDriftPct}%` : 'scheduled'})
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Risk Analysis Comparison Matrix */}
      {showRisk && (
        <section id="risk-section" className="border border-slate-200 rounded-lg bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Risk & Performance Report</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Quantitative comparison against {benchmarkSymbol} ({benchmarkName})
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
                  <th className="py-2.5 px-4 text-right">Portfolio</th>
                  <th className="py-2.5 px-4 text-right">Benchmark ({benchmarkSymbol})</th>
                  <th className="py-2.5 px-4 hidden md:table-cell">Definition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {riskRows.map((row) => (
                  <tr key={row.metric} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-slate-800">{row.metric}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {row.portfolio}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {row.benchmark}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 hidden md:table-cell">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
