import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Lock,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  BENCHMARKS,
  buildEtfCatalog,
  INDICATOR_LIST,
  INDICATORS,
  PRESETS,
} from '../data/etfCatalog.ts';
import { resolveMappingForUs } from '../data/usToEqtMap.ts';
import type {
  Frequency,
  IndicatorKey,
  PresetKey,
  UsToEqtMapping,
} from '../types/portfolio.ts';
import { indexMappingsByUs } from '../utils/mappingCsv.ts';

interface ControlSidebarProps {
  mappings: UsToEqtMapping[];
  startDate: string;
  endDate: string;
  frequency: Frequency;
  preset: PresetKey;
  selectedEtfs: string[];
  allocations: Record<string, number>;
  eqtOverrides: Record<string, string>;
  benchmark: string;
  indicator: IndicatorKey;
  indicatorWindow: number;
  rebalanceThreshold: number;
  rebalancePeriodMonths: number;
  rollingWindowMonths: number;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onQuickRange: (years: number | 'YTD') => void;
  onFrequencyChange: (val: Frequency) => void;
  onPresetChange: (val: PresetKey) => void;
  onToggleEtf: (symbol: string) => void;
  onAllocationChange: (symbol: string, value: number) => void;
  onEqtOverrideChange: (usSymbol: string, eqtSymbol: string) => void;
  onEqualWeight: () => void;
  onNormalizeWeights: () => void;
  onBenchmarkChange: (symbol: string) => void;
  onIndicatorChange: (val: IndicatorKey) => void;
  onIndicatorWindowChange: (val: number) => void;
  onRebalanceThresholdChange: (val: number) => void;
  onRebalancePeriodChange: (val: number) => void;
  onRollingWindowChange: (val: number) => void;
  onResetDefaults: () => void;
}

export const ControlSidebar: React.FC<ControlSidebarProps> = ({
  mappings,
  startDate,
  endDate,
  frequency,
  preset,
  selectedEtfs,
  allocations,
  eqtOverrides,
  benchmark,
  indicator,
  indicatorWindow,
  rebalanceThreshold,
  rebalancePeriodMonths,
  rollingWindowMonths,
  onStartDateChange,
  onEndDateChange,
  onQuickRange,
  onFrequencyChange,
  onPresetChange,
  onToggleEtf,
  onAllocationChange,
  onEqtOverrideChange,
  onEqualWeight,
  onNormalizeWeights,
  onBenchmarkChange,
  onIndicatorChange,
  onIndicatorWindowChange,
  onRebalanceThresholdChange,
  onRebalancePeriodChange,
  onRollingWindowChange,
  onResetDefaults,
}) => {
  const [etfPickerOpen, setEtfPickerOpen] = useState(false);
  const [etfSearch, setEtfSearch] = useState('');

  const isCustom = preset === 'custom';

  const { etfList } = useMemo(() => buildEtfCatalog(mappings), [mappings]);
  const { allByUs } = useMemo(() => indexMappingsByUs(mappings), [mappings]);

  const allocationSum = useMemo(() => {
    return selectedEtfs.reduce((sum, sym) => sum + (allocations[sym] ?? 0), 0);
  }, [selectedEtfs, allocations]);

  const weightedEqtOcf = useMemo(() => {
    if (allocationSum <= 0) return 0;
    return selectedEtfs.reduce((sum, sym) => {
      const mapping = resolveMappingForUs(sym, eqtOverrides, mappings);
      const w = (allocations[sym] ?? 0) / allocationSum;
      return sum + w * (mapping?.ocfPct ?? 0);
    }, 0);
  }, [selectedEtfs, allocations, allocationSum, eqtOverrides, mappings]);

  const isAllocationValid = Math.abs(allocationSum - 100) < 0.01 && selectedEtfs.length >= 1;

  const filteredEtfs = useMemo(() => {
    const q = etfSearch.trim().toLowerCase();
    if (!q) return etfList;
    return etfList.filter(
      (e) =>
        e.symbol.toLowerCase().includes(q) ||
        (e.eqtSymbol && e.eqtSymbol.toLowerCase().includes(q)) ||
        (e.isin && e.isin.toLowerCase().includes(q)) ||
        e.name.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    );
  }, [etfSearch, etfList]);

  const indicatorMeta = INDICATORS[indicator];

  return (
    <aside
      aria-label="Portfolio configuration controls"
      className="w-full lg:w-[344px] shrink-0 bg-slate-50/70 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col"
    >
      {/* Sidebar Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-white/70">
        <div className="flex items-center gap-2 text-slate-900">
          <SlidersHorizontal className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold tracking-tight">Parameters</h2>
        </div>
        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors px-2 py-1 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      <div className="divide-y divide-slate-200/80 overflow-y-auto flex-1">
        {/* 1. Timeframe & Frequency */}
        <section className="px-5 py-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-800">Timeframe & Frequency</h3>
            <div className="flex items-center gap-1">
              {(['YTD', 1, 3, 5] as const).map((range) => (
                <button
                  key={String(range)}
                  type="button"
                  onClick={() => onQuickRange(range)}
                  className="px-1.5 py-0.5 text-[11px] font-mono font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                >
                  {range === 'YTD' ? 'YTD' : `${range}Y`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-500 mb-1">Start Date</span>
              <input
                type="date"
                value={startDate}
                max={endDate}
                min="2005-01-01"
                onChange={(e) => e.target.value && onStartDateChange(e.target.value)}
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-500 mb-1">End Date</span>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => e.target.value && onEndDateChange(e.target.value)}
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </label>
          </div>

          <div>
            <span className="block text-[11px] font-medium text-slate-500 mb-1.5">
              Sampling Frequency
            </span>
            <div
              className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-lg"
              role="radiogroup"
              aria-label="Sampling frequency"
            >
              {(['daily', 'weekly', 'monthly'] as Frequency[]).map((freq) => {
                const active = frequency === freq;
                return (
                  <button
                    key={freq}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onFrequencyChange(freq)}
                    className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {freq}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2. Preset & Mapped US -> EQT ETF Selection */}
        <section className="px-5 py-4 space-y-3.5">
          <div>
            <span className="block text-xs font-semibold text-slate-800 mb-1.5">
              Portfolio Preset
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(['aggressive', 'moderate', 'conservative', 'custom'] as PresetKey[]).map((key) => {
                const active = preset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onPresetChange(key)}
                    className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {PRESETS[key].label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              {preset === 'custom'
                ? `Select 1 to 6 mapped ETFs from the ${mappings.length} US→EQT pairs and set weights to 100%.`
                : PRESETS[preset].description}
            </p>
          </div>

          {/* 72-Mapping US -> EQT Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-800">
                Mapped US → EQT Pairs
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {selectedEtfs.length} / 6 selected
              </span>
            </div>

            {!isCustom ? (
              <div className="flex items-center justify-between px-3 py-2 bg-white border border-slate-200 rounded-md text-xs text-slate-600">
                <span className="flex items-center gap-1.5 truncate">
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span className="font-mono font-medium text-slate-800 truncate">
                    {selectedEtfs.join(', ')}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onPresetChange('custom')}
                  className="text-blue-700 hover:text-blue-800 font-medium text-[11px] whitespace-nowrap ml-2 cursor-pointer"
                >
                  Customize
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setEtfPickerOpen((o) => !o)}
                  aria-expanded={etfPickerOpen}
                  className="w-full h-9 px-3 bg-white border border-slate-200 hover:border-slate-300 rounded-md flex items-center justify-between text-xs text-slate-800 transition-colors cursor-pointer"
                >
                  <span className="truncate font-mono font-medium">
                    {selectedEtfs.length > 0 ? selectedEtfs.join(' · ') : 'Select 1–6 ETFs'}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                      etfPickerOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {etfPickerOpen && (
                  <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                    <div className="px-2.5 py-2 border-b border-slate-100 flex items-center gap-2">
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      <input
                        type="text"
                        value={etfSearch}
                        onChange={(e) => setEtfSearch(e.target.value)}
                        placeholder={`Search ${mappings.length} pairs (US, EQT, ISIN, class)...`}
                        className="w-full text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                      />
                      {etfSearch && (
                        <button
                          type="button"
                          onClick={() => setEtfSearch('')}
                          aria-label="Clear ETF search"
                          className="text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {filteredEtfs.map((etf) => {
                        const checked = selectedEtfs.includes(etf.symbol);
                        const atLimit = !checked && selectedEtfs.length >= 6;
                        return (
                          <button
                            key={etf.symbol}
                            type="button"
                            disabled={atLimit}
                            onClick={() => onToggleEtf(etf.symbol)}
                            className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                              atLimit
                                ? 'opacity-45 cursor-not-allowed bg-slate-50/50'
                                : checked
                                  ? 'bg-blue-50/60 hover:bg-blue-50 cursor-pointer'
                                  : 'hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-semibold text-blue-800">
                                  {etf.symbol}
                                </span>
                                <span className="text-[10px] text-slate-400">→</span>
                                <span className="font-mono text-xs font-semibold text-teal-800">
                                  {etf.eqtSymbol}
                                </span>
                                <span className="text-[10px] font-mono text-slate-400">
                                  {etf.expenseRatio}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {etf.category} · {etf.name}
                              </div>
                            </div>
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                checked
                                  ? 'bg-blue-700 border-blue-700 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" strokeWidth={3} />}
                            </span>
                          </button>
                        );
                      })}
                      {filteredEtfs.length === 0 && (
                        <div className="px-3 py-4 text-xs text-slate-500 text-center">
                          No matching US → EQT pairs found.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Allocations Sliders */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Allocations (%)</span>
              {isCustom && selectedEtfs.length > 0 && (
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={onEqualWeight}
                    className="text-blue-700 hover:text-blue-900 font-medium cursor-pointer"
                  >
                    Equal
                  </button>
                  <span className="text-slate-300" aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={onNormalizeWeights}
                    className="text-blue-700 hover:text-blue-900 font-medium cursor-pointer"
                  >
                    Normalize
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {selectedEtfs.map((sym) => {
                const weight = allocations[sym] ?? 0;
                const mapping = resolveMappingForUs(sym, eqtOverrides, mappings);
                const multiOptions = allByUs[sym] ?? [];
                const distinctEqtOptions = Array.from(
                  new Set(multiOptions.map((m) => m.eqtSymbol))
                );

                return (
                  <div key={sym} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="font-mono font-semibold text-blue-800">{sym}</span>
                        <span className="text-[10px] text-slate-400">→</span>
                        {distinctEqtOptions.length > 1 ? (
                          <select
                            aria-label={`Select EQT mapping for ${sym}`}
                            value={mapping?.eqtSymbol ?? distinctEqtOptions[0]}
                            onChange={(e) => onEqtOverrideChange(sym, e.target.value)}
                            className="font-mono font-semibold text-teal-800 bg-white border border-slate-200 rounded px-1 py-0.5 text-[11px] focus:outline-none focus:border-blue-600"
                          >
                            {distinctEqtOptions.map((eqt) => (
                              <option key={eqt} value={eqt}>
                                {eqt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-mono font-semibold text-teal-800">
                            {mapping?.eqtSymbol ?? '—'}
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-slate-400 truncate ml-0.5">
                          {mapping?.ocfLabel ?? ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          aria-label={`${sym} allocation percentage`}
                          min={0}
                          max={100}
                          step={1}
                          disabled={!isCustom}
                          value={weight}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                            onAllocationChange(sym, val);
                          }}
                          className="w-13 h-6 px-1.5 text-right font-mono text-xs tabular-nums bg-white border border-slate-200 rounded text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-blue-600"
                        />
                        <span className="text-[11px] font-mono text-slate-500">%</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label={`${sym} allocation slider`}
                      min={0}
                      max={100}
                      step={1}
                      disabled={!isCustom}
                      value={weight}
                      onChange={(e) => onAllocationChange(sym, Number(e.target.value))}
                      className="quant-slider"
                    />
                  </div>
                );
              })}
            </div>

            {/* Allocation Sum, Weighted EQT OCF & Validation Banner */}
            <div className="pt-2 border-t border-slate-200/70 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Allocation Sum</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    isAllocationValid ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {allocationSum.toFixed(0)}%
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Weighted EQT OCF</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {weightedEqtOcf.toFixed(2)}%
                </span>
              </div>
              {!isAllocationValid && (
                <div
                  role="alert"
                  className="mt-2 px-2.5 py-2 bg-red-50 border border-red-200 rounded-md flex items-start gap-2 text-red-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-[11px] leading-snug">
                    <span className="font-semibold block">Allocation must equal 100%</span>
                    <span>
                      Current total is {allocationSum.toFixed(0)}% (
                      {allocationSum > 100
                        ? `reduce by ${(allocationSum - 100).toFixed(0)}%`
                        : `add ${(100 - allocationSum).toFixed(0)}%`}
                      ). Adjust sliders or click Normalize.
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 3. Benchmark ETF */}
        <section className="px-5 py-4 space-y-2">
          <label htmlFor="benchmark-select" className="block text-xs font-semibold text-slate-800">
            Benchmark ETF
          </label>
          <select
            id="benchmark-select"
            value={benchmark}
            onChange={(e) => onBenchmarkChange(e.target.value)}
            className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
          >
            {BENCHMARKS.map((b) => (
              <option key={b.symbol} value={b.symbol}>
                {b.symbol} — {b.name}
              </option>
            ))}
          </select>
        </section>

        {/* 4. Technical Indicator & Window */}
        <section className="px-5 py-4 space-y-3">
          <div>
            <label htmlFor="indicator-select" className="block text-xs font-semibold text-slate-800 mb-1.5">
              Technical Indicator (Lab)
            </label>
            <select
              id="indicator-select"
              value={indicator}
              onChange={(e) => onIndicatorChange(e.target.value as IndicatorKey)}
              className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            >
              {INDICATOR_LIST.map((ind) => (
                <option key={ind.key} value={ind.key}>
                  {ind.key} — {ind.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="indicator-window" className="text-slate-600 font-medium">
                Indicator Window
              </label>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {indicatorWindow} periods
              </span>
            </div>
            <input
              id="indicator-window"
              type="range"
              min={2}
              max={200}
              step={1}
              value={indicatorWindow}
              onChange={(e) => onIndicatorWindowChange(Number(e.target.value))}
              className="quant-slider"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>2</span>
              <span>50</span>
              <span>100</span>
              <span>200</span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500 pt-0.5">
              {indicatorMeta.signalRuleSummary}
            </p>
          </div>
        </section>

        {/* 5. Rebalancing & Rolling Parameters */}
        <section className="px-5 py-4 space-y-4">
          <h3 className="text-xs font-semibold text-slate-800">Rebalancing & Rolling Window</h3>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="rebalance-threshold" className="text-slate-600 font-medium">
                Rebalance Threshold
              </label>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {rebalanceThreshold.toFixed(2)}%
              </span>
            </div>
            <input
              id="rebalance-threshold"
              type="range"
              min={0.01}
              max={5}
              step={0.01}
              value={rebalanceThreshold}
              onChange={(e) => onRebalanceThresholdChange(Number(e.target.value))}
              className="quant-slider"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>0.01%</span>
              <span>2.50%</span>
              <span>5.00%</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="rebalance-period" className="text-slate-600 font-medium">
                Rebalance Period
              </label>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {rebalancePeriodMonths} mo
              </span>
            </div>
            <input
              id="rebalance-period"
              type="range"
              min={2}
              max={12}
              step={1}
              value={rebalancePeriodMonths}
              onChange={(e) => onRebalancePeriodChange(Number(e.target.value))}
              className="quant-slider"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>2 mo</span>
              <span>6 mo</span>
              <span>12 mo</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="rolling-window" className="text-slate-600 font-medium">
                Rolling Window
              </label>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {rollingWindowMonths} mo
              </span>
            </div>
            <input
              id="rolling-window"
              type="range"
              min={2}
              max={12}
              step={1}
              value={rollingWindowMonths}
              onChange={(e) => onRollingWindowChange(Number(e.target.value))}
              className="quant-slider"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>2 mo</span>
              <span>6 mo</span>
              <span>12 mo</span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
};
