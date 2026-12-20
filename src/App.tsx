import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { AnalyticsTables, KpiStrip } from './components/AnalyticsTables.tsx';
import { ComparisonCharts } from './components/ComparisonCharts.tsx';
import {
  ComparisonKpiStrip,
  ComparisonRiskMatrix,
  PairedHoldingsTable,
} from './components/ComparisonTables.tsx';
import { ControlSidebar } from './components/ControlSidebar.tsx';
import { MappingDirectory, type CustomMapMeta } from './components/MappingDirectory.tsx';
import { PortfolioCharts, type PlotToggles } from './components/PortfolioCharts.tsx';
import { PythonCodeTab } from './components/PythonCodeTab.tsx';
import { PRESETS } from './data/etfCatalog.ts';
import { resolveMappingForUs, US_TO_EQT_MAPPINGS } from './data/usToEqtMap.ts';
import type {
  Frequency,
  IndicatorKey,
  MarketDataResponse,
  OhlcBar,
  PortfolioSide,
  PresetKey,
  SymbolMarketMeta,
  UsToEqtMapping,
  UsVsEqtComparisonResult,
} from './types/portfolio.ts';
import {
  downloadTextFile,
  generateColabNotebookJson,
} from './utils/colabGenerator.ts';
import {
  exportComparisonCsv,
  exportPortfolioCsv,
  runUsVsEqtComparison,
} from './utils/portfolioEngine.ts';

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

const DEFAULT_START_DATE = '2023-01-01';
const DEFAULT_PRESET: PresetKey = 'custom';
const DEFAULT_ALLOCATIONS: Record<string, number> = { ...PRESETS.custom.allocations };
const DEFAULT_ETFS = Object.keys(DEFAULT_ALLOCATIONS);
const CUSTOM_MAP_STORAGE_KEY = 'quantfolio_custom_etf_map_v1';

interface StoredCustomMap {
  filename: string;
  importedAt: string;
  mappings: UsToEqtMapping[];
}

function loadStoredCustomMap(): StoredCustomMap | null {
  try {
    const raw = window.localStorage.getItem(CUSTOM_MAP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCustomMap>;
    if (
      !parsed ||
      typeof parsed.filename !== 'string' ||
      !Array.isArray(parsed.mappings) ||
      parsed.mappings.length === 0
    ) {
      return null;
    }
    const valid = parsed.mappings.every(
      (m) =>
        m &&
        typeof m.usSymbol === 'string' &&
        typeof m.eqtSymbol === 'string' &&
        typeof m.usYahooSymbol === 'string' &&
        typeof m.eqtYahooSymbol === 'string'
    );
    if (!valid) return null;
    return {
      filename: parsed.filename,
      importedAt: typeof parsed.importedAt === 'string' ? parsed.importedAt : '',
      mappings: parsed.mappings,
    };
  } catch {
    return null;
  }
}

type ViewTab = 'compare' | 'lab' | 'risk' | 'mapping' | 'code';

function normalizeToHundred(
  symbols: string[],
  current: Record<string, number>
): Record<string, number> {
  if (symbols.length === 0) return {};
  const total = symbols.reduce((sum, sym) => sum + (current[sym] ?? 0), 0);
  if (total <= 0) {
    const base = Math.floor(100 / symbols.length);
    const rem = 100 - base * symbols.length;
    const eq: Record<string, number> = {};
    symbols.forEach((sym, i) => {
      eq[sym] = base + (i < rem ? 1 : 0);
    });
    return eq;
  }
  const raw = symbols.map((sym) => ((current[sym] ?? 0) / total) * 100);
  const floored = raw.map((v) => Math.floor(v));
  const remainder = 100 - floored.reduce((a, b) => a + b, 0);
  const remainders = raw
    .map((v, i) => ({ i, frac: v - floored[i] }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remainder; k++) {
    floored[remainders[k].i] += 1;
  }
  const next: Record<string, number> = {};
  symbols.forEach((sym, i) => {
    next[sym] = floored[i];
  });
  return next;
}

export default function App() {
  const initialCustomMap = useMemo(() => loadStoredCustomMap(), []);
  const [mappings, setMappings] = useState<UsToEqtMapping[]>(
    () => initialCustomMap?.mappings ?? US_TO_EQT_MAPPINGS
  );
  const [customMapMeta, setCustomMapMeta] = useState<CustomMapMeta | null>(() =>
    initialCustomMap
      ? { filename: initialCustomMap.filename, importedAt: initialCustomMap.importedAt }
      : null
  );

  const [activeTab, setActiveTab] = useState<ViewTab>('compare');
  const [labSide, setLabSide] = useState<PortfolioSide>('us');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Dashboard parameters
  const [startDate, setStartDate] = useState<string>(DEFAULT_START_DATE);
  const [endDate, setEndDate] = useState<string>(() => getTodayIso());
  const [frequency, setFrequency] = useState<Frequency>('daily');
  const [preset, setPreset] = useState<PresetKey>(DEFAULT_PRESET);
  const [selectedEtfs, setSelectedEtfs] = useState<string[]>(() => {
    const activeMap = initialCustomMap?.mappings ?? US_TO_EQT_MAPPINGS;
    const available = new Set(activeMap.map((m) => m.usSymbol));
    const surviving = DEFAULT_ETFS.filter((s) => available.has(s));
    if (surviving.length > 0) return surviving;
    return Array.from(available).slice(0, 3);
  });
  const [allocations, setAllocations] = useState<Record<string, number>>(() => {
    const activeMap = initialCustomMap?.mappings ?? US_TO_EQT_MAPPINGS;
    const available = new Set(activeMap.map((m) => m.usSymbol));
    const surviving = DEFAULT_ETFS.filter((s) => available.has(s));
    if (surviving.length === DEFAULT_ETFS.length) return { ...DEFAULT_ALLOCATIONS };
    const syms = surviving.length > 0 ? surviving : Array.from(available).slice(0, 3);
    return normalizeToHundred(syms, DEFAULT_ALLOCATIONS);
  });
  const [eqtOverrides, setEqtOverrides] = useState<Record<string, string>>({});
  const [benchmark, setBenchmark] = useState<string>('SPY');
  const [indicator, setIndicator] = useState<IndicatorKey>('RSI');
  const [indicatorWindow, setIndicatorWindow] = useState<number>(14);
  const [rebalanceThreshold, setRebalanceThreshold] = useState<number>(2.0);
  const [rebalancePeriodMonths, setRebalancePeriodMonths] = useState<number>(6);
  const [rollingWindowMonths, setRollingWindowMonths] = useState<number>(6);

  const [toggles, setToggles] = useState<PlotToggles>({
    individualEtfs: false,
    benchmark: true,
    indicator: false,
    signals: false,
    drawdown: true,
    rolling: false,
  });

  // Market data state
  const [seriesBySymbol, setSeriesBySymbol] = useState<Record<string, OhlcBar[]>>({});
  const [metaBySymbol, setMetaBySymbol] = useState<Record<string, SymbolMarketMeta>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [missingWarnings, setMissingWarnings] = useState<string[]>([]);
  const [fetchTrigger, setFetchTrigger] = useState<number>(0);

  // Keep last valid comparison so UI doesn't blank while dragging custom sliders
  const lastValidComparisonRef = useRef<UsVsEqtComparisonResult | null>(null);

  // Collect all US Yahoo symbols + all mapped EQT Yahoo symbols + Benchmark
  const symbolsNeeded = useMemo(() => {
    const set = new Set<string>([benchmark]);
    for (const usSym of selectedEtfs) {
      const mapping = resolveMappingForUs(usSym, eqtOverrides, mappings);
      if (mapping) {
        set.add(mapping.usYahooSymbol);
        set.add(mapping.eqtYahooSymbol);
      } else {
        set.add(usSym);
      }
    }
    return Array.from(set).sort();
  }, [selectedEtfs, eqtOverrides, benchmark, mappings]);

  const symbolsKey = symbolsNeeded.join(',');

  useEffect(() => {
    if (!symbolsKey || !startDate || !endDate || startDate >= endDate) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorMessage(null);

      try {
        const query = new URLSearchParams({
          symbols: symbolsKey,
          start: startDate,
          end: endDate,
          frequency,
        });
        const response = await fetch(`/api/market-data?${query.toString()}`, {
          signal: controller.signal,
        });

        const data = (await response.json()) as MarketDataResponse & { error?: string };
        if (!response.ok) {
          throw new Error(data.error || `Market data request failed (${response.status})`);
        }

        setSeriesBySymbol(data.series || {});
        setMetaBySymbol(data.meta || {});
        setMissingWarnings(data.missingSymbols || []);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to fetch market data from Yahoo Finance. Please retry.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [symbolsKey, startDate, endDate, frequency, fetchTrigger]);

  // Handlers
  const handleQuickRange = useCallback((range: number | 'YTD') => {
    const today = new Date();
    const endIso = today.toISOString().slice(0, 10);
    let start: Date;
    if (range === 'YTD') {
      start = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
    } else {
      start = new Date(
        Date.UTC(today.getUTCFullYear() - range, today.getUTCMonth(), today.getUTCDate())
      );
    }
    setStartDate(start.toISOString().slice(0, 10));
    setEndDate(endIso);
  }, []);

  const handlePresetChange = useCallback((nextPreset: PresetKey) => {
    setPreset(nextPreset);
    const config = PRESETS[nextPreset];
    if (nextPreset !== 'custom') {
      const syms = Object.keys(config.allocations);
      setSelectedEtfs(syms);
      setAllocations({ ...config.allocations });
      setIndicatorWindow(config.defaultIndicatorWindow);
    }
  }, []);

  const handleToggleEtf = useCallback((symbol: string) => {
    setSelectedEtfs((prev) => {
      const exists = prev.includes(symbol);
      if (exists) {
        if (prev.length <= 1) return prev;
        const next = prev.filter((s) => s !== symbol);
        setAllocations((alloc) => {
          const copy = { ...alloc };
          delete copy[symbol];
          return copy;
        });
        return next;
      } else {
        if (prev.length >= 6) return prev;
        const next = [...prev, symbol];
        setAllocations((alloc) => ({ ...alloc, [symbol]: 0 }));
        return next;
      }
    });
  }, []);

  const handleAddOrToggleFromDirectory = useCallback(
    (mapping: UsToEqtMapping) => {
      setPreset('custom');
      const alreadyIn = selectedEtfs.includes(mapping.usSymbol);
      const currentOverride = eqtOverrides[mapping.usSymbol];

      if (alreadyIn && (!currentOverride || currentOverride === mapping.eqtSymbol)) {
        // Remove if more than 1 ETF selected
        if (selectedEtfs.length <= 1) return;
        const nextSyms = selectedEtfs.filter((s) => s !== mapping.usSymbol);
        setSelectedEtfs(nextSyms);
        setAllocations((prev) => {
          const copy = { ...prev };
          delete copy[mapping.usSymbol];
          return normalizeToHundred(nextSyms, copy);
        });
      } else if (alreadyIn) {
        // Switch the EQT override (e.g., MTUM -> IWMO vs IUMO)
        setEqtOverrides((prev) => ({
          ...prev,
          [mapping.usSymbol]: mapping.eqtSymbol,
        }));
      } else {
        if (selectedEtfs.length >= 6) return;
        const nextSyms = [...selectedEtfs, mapping.usSymbol];
        setSelectedEtfs(nextSyms);
        setEqtOverrides((prev) => ({
          ...prev,
          [mapping.usSymbol]: mapping.eqtSymbol,
        }));
        setAllocations((prev) => {
          const addedWeight = Math.max(10, Math.round(100 / nextSyms.length));
          return normalizeToHundred(nextSyms, { ...prev, [mapping.usSymbol]: addedWeight });
        });
      }
    },
    [selectedEtfs, eqtOverrides]
  );

  const handleLoadSamplePortfolio = useCallback((sampleAlloc: Record<string, number>) => {
    setPreset('custom');
    const syms = Object.keys(sampleAlloc);
    setSelectedEtfs(syms);
    setAllocations({ ...sampleAlloc });
    setActiveTab('compare');
  }, []);

  const handleImportMappings = useCallback(
    (nextMappings: UsToEqtMapping[], filename: string) => {
      const meta: CustomMapMeta = {
        filename,
        importedAt: new Date().toISOString(),
      };
      setMappings(nextMappings);
      setCustomMapMeta(meta);
      try {
        window.localStorage.setItem(
          CUSTOM_MAP_STORAGE_KEY,
          JSON.stringify({ ...meta, mappings: nextMappings })
        );
      } catch {
        // Ignore storage quota errors
      }

      const availableUs = new Set(nextMappings.map((m) => m.usSymbol));
      const surviving = selectedEtfs.filter((sym) => availableUs.has(sym));
      const nextSelected =
        surviving.length > 0 ? surviving : Array.from(availableUs).slice(0, 3);

      // Preserve EQT overrides only if the exact US -> EQT pair still exists
      setEqtOverrides((prev) => {
        const cleaned: Record<string, string> = {};
        for (const [usSym, eqtSym] of Object.entries(prev)) {
          if (nextMappings.some((m) => m.usSymbol === usSym && m.eqtSymbol === eqtSym)) {
            cleaned[usSym] = eqtSym;
          }
        }
        return cleaned;
      });

      if (
        surviving.length !== selectedEtfs.length ||
        nextSelected.join(',') !== selectedEtfs.join(',')
      ) {
        setPreset('custom');
        setSelectedEtfs(nextSelected);
        setAllocations((prev) => normalizeToHundred(nextSelected, prev));
      }
    },
    [selectedEtfs]
  );

  const handleResetMappings = useCallback(() => {
    setMappings(US_TO_EQT_MAPPINGS);
    setCustomMapMeta(null);
    try {
      window.localStorage.removeItem(CUSTOM_MAP_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }

    const defaultUs = new Set(US_TO_EQT_MAPPINGS.map((m) => m.usSymbol));
    const surviving = selectedEtfs.filter((sym) => defaultUs.has(sym));
    setEqtOverrides({});
    if (surviving.length !== selectedEtfs.length) {
      setPreset(DEFAULT_PRESET);
      setSelectedEtfs(DEFAULT_ETFS);
      setAllocations({ ...DEFAULT_ALLOCATIONS });
    }
  }, [selectedEtfs]);

  const handleAllocationChange = useCallback((symbol: string, value: number) => {
    setAllocations((prev) => ({
      ...prev,
      [symbol]: Math.max(0, Math.min(100, Math.round(value))),
    }));
  }, []);

  const handleEqtOverrideChange = useCallback((usSymbol: string, eqtSymbol: string) => {
    setEqtOverrides((prev) => ({ ...prev, [usSymbol]: eqtSymbol }));
  }, []);

  const handleEqualWeight = useCallback(() => {
    if (selectedEtfs.length === 0) return;
    setAllocations(normalizeToHundred(selectedEtfs, {}));
  }, [selectedEtfs]);

  const handleNormalizeWeights = useCallback(() => {
    setAllocations((prev) => normalizeToHundred(selectedEtfs, prev));
  }, [selectedEtfs]);

  const handleToggleChange = useCallback((key: keyof PlotToggles, value: boolean) => {
    setToggles((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'indicator' && !value) {
        next.signals = false;
      }
      return next;
    });
  }, []);

  const handleResetDefaults = useCallback(() => {
    setStartDate(DEFAULT_START_DATE);
    setEndDate(getTodayIso());
    setFrequency('daily');
    setPreset(DEFAULT_PRESET);
    const available = new Set(mappings.map((m) => m.usSymbol));
    const defaultValid = DEFAULT_ETFS.every((s) => available.has(s));
    if (defaultValid) {
      setSelectedEtfs(DEFAULT_ETFS);
      setAllocations({ ...DEFAULT_ALLOCATIONS });
    } else {
      const syms = Array.from(available).slice(0, 3);
      setSelectedEtfs(syms);
      setAllocations(normalizeToHundred(syms, {}));
    }
    setEqtOverrides({});
    setBenchmark('SPY');
    setIndicator('RSI');
    setIndicatorWindow(14);
    setRebalanceThreshold(2.0);
    setRebalancePeriodMonths(6);
    setRollingWindowMonths(6);
    setToggles({
      individualEtfs: false,
      benchmark: true,
      indicator: false,
      signals: false,
      drawdown: true,
      rolling: false,
    });
  }, [mappings]);

  const allocationSum = useMemo(
    () => selectedEtfs.reduce((sum, sym) => sum + (allocations[sym] ?? 0), 0),
    [selectedEtfs, allocations]
  );
  const isAllocationValid = Math.abs(allocationSum - 100) < 0.01 && selectedEtfs.length >= 1;

  // Run dual US vs EQT analytics synchronously whenever data or parameters change
  const computedComparison = useMemo(() => {
    if (!isAllocationValid) return null;
    const activeAllocations: Record<string, number> = {};
    for (const sym of selectedEtfs) {
      activeAllocations[sym] = allocations[sym] ?? 0;
    }
    const res = runUsVsEqtComparison({
      series: seriesBySymbol,
      meta: metaBySymbol,
      usAllocations: activeAllocations,
      eqtOverrides,
      benchmarkSymbol: benchmark,
      frequency,
      indicator,
      indicatorWindow,
      rebalanceThresholdPct: rebalanceThreshold,
      rebalancePeriodMonths,
      rollingWindowMonths,
      mappings,
    });
    if (res) {
      lastValidComparisonRef.current = res;
    }
    return res;
  }, [
    isAllocationValid,
    selectedEtfs,
    allocations,
    eqtOverrides,
    seriesBySymbol,
    metaBySymbol,
    benchmark,
    frequency,
    indicator,
    indicatorWindow,
    rebalanceThreshold,
    rebalancePeriodMonths,
    rollingWindowMonths,
    mappings,
  ]);

  const displayedComparison = computedComparison ?? lastValidComparisonRef.current;

  const activeLabResult = displayedComparison
    ? labSide === 'us'
      ? displayedComparison.usResult
      : displayedComparison.eqtResult
    : null;

  const activeLabSymbols = useMemo(() => {
    if (!displayedComparison) return [];
    const list =
      labSide === 'us'
        ? displayedComparison.usResult.holdings.map((h) => h.symbol)
        : displayedComparison.eqtResult.holdings.map((h) => h.symbol);
    return list;
  }, [displayedComparison, labSide]);

  const handlePrimaryExport = () => {
    if (activeTab === 'code') {
      const json = generateColabNotebookJson({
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
        toggles,
        labSide,
        includeFull72Map: true,
        mappings,
      });
      downloadTextFile(
        json,
        `quantfolio_us_vs_eqt_${new Date().toISOString().slice(0, 10)}.ipynb`,
        'application/x-ipynb+json;charset=utf-8;'
      );
      return;
    }
    if (!displayedComparison) return;
    if (activeTab === 'lab' && activeLabResult) {
      exportPortfolioCsv(activeLabResult, activeLabSymbols, benchmark);
    } else {
      exportComparisonCsv(displayedComparison, benchmark);
    }
  };

  const navItems: ReadonlyArray<{ id: ViewTab; label: string }> = [
    { id: 'compare', label: 'US vs EQT' },
    { id: 'lab', label: 'Portfolio Lab' },
    { id: 'risk', label: 'Risk Report' },
    { id: 'mapping', label: `${mappings.length} ETF Map` },
    { id: 'code', label: 'Python / Colab' },
  ];

  const pairSummaryText = useMemo(() => {
    return selectedEtfs
      .map((s) => {
        const m = resolveMappingForUs(s, eqtOverrides, mappings);
        return `${s}→${m?.eqtSymbol ?? '?'} ${allocations[s] ?? 0}%`;
      })
      .join(' / ');
  }, [selectedEtfs, allocations, eqtOverrides, mappings]);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Top Bar: strict 1-row, 3-zone contract */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 bg-white/95 backdrop-blur-xs border-b border-slate-200 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open portfolio parameters"
            className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('compare');
            }}
            className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            QuantFolio
          </a>
        </div>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="Workspace sections"
          className="hidden sm:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((nav) => {
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-blue-700 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {nav.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={activeTab !== 'code' && !displayedComparison}
            onClick={handlePrimaryExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {activeTab === 'code' ? 'Export .ipynb' : 'Export CSV'}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Desktop Parameter Sidebar */}
        <div className="hidden lg:flex">
          <ControlSidebar
            mappings={mappings}
            startDate={startDate}
            endDate={endDate}
            frequency={frequency}
            preset={preset}
            selectedEtfs={selectedEtfs}
            allocations={allocations}
            eqtOverrides={eqtOverrides}
            benchmark={benchmark}
            indicator={indicator}
            indicatorWindow={indicatorWindow}
            rebalanceThreshold={rebalanceThreshold}
            rebalancePeriodMonths={rebalancePeriodMonths}
            rollingWindowMonths={rollingWindowMonths}
            onStartDateChange={setStartDate}
            onEndDateChange={setEndDate}
            onQuickRange={handleQuickRange}
            onFrequencyChange={setFrequency}
            onPresetChange={handlePresetChange}
            onToggleEtf={handleToggleEtf}
            onAllocationChange={handleAllocationChange}
            onEqtOverrideChange={handleEqtOverrideChange}
            onEqualWeight={handleEqualWeight}
            onNormalizeWeights={handleNormalizeWeights}
            onBenchmarkChange={setBenchmark}
            onIndicatorChange={setIndicator}
            onIndicatorWindowChange={setIndicatorWindow}
            onRebalanceThresholdChange={setRebalanceThreshold}
            onRebalancePeriodChange={setRebalancePeriodMonths}
            onRollingWindowChange={setRollingWindowMonths}
            onResetDefaults={handleResetDefaults}
          />
        </div>

        {/* Mobile Parameter Drawer */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/35"
              onClick={() => setMobileSidebarOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-50 w-[340px] max-w-[90vw] bg-white h-full overflow-y-auto shadow-xl flex flex-col">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
                <span className="font-display text-sm font-semibold text-slate-900">
                  Portfolio Parameters
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close parameters"
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ControlSidebar
                mappings={mappings}
                startDate={startDate}
                endDate={endDate}
                frequency={frequency}
                preset={preset}
                selectedEtfs={selectedEtfs}
                allocations={allocations}
                eqtOverrides={eqtOverrides}
                benchmark={benchmark}
                indicator={indicator}
                indicatorWindow={indicatorWindow}
                rebalanceThreshold={rebalanceThreshold}
                rebalancePeriodMonths={rebalancePeriodMonths}
                rollingWindowMonths={rollingWindowMonths}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                onQuickRange={handleQuickRange}
                onFrequencyChange={setFrequency}
                onPresetChange={handlePresetChange}
                onToggleEtf={handleToggleEtf}
                onAllocationChange={handleAllocationChange}
                onEqtOverrideChange={handleEqtOverrideChange}
                onEqualWeight={handleEqualWeight}
                onNormalizeWeights={handleNormalizeWeights}
                onBenchmarkChange={setBenchmark}
                onIndicatorChange={setIndicator}
                onIndicatorWindowChange={setIndicatorWindow}
                onRebalanceThresholdChange={setRebalanceThreshold}
                onRebalancePeriodChange={setRebalancePeriodMonths}
                onRollingWindowChange={setRollingWindowMonths}
                onResetDefaults={handleResetDefaults}
              />
            </div>
          </div>
        )}

        {/* Right Analytical Viewport */}
        <main id="top" className="flex-1 min-w-0 bg-white px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Context Title Line */}
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                {activeTab === 'compare'
                  ? 'US vs EQT Portfolio Comparison'
                  : activeTab === 'lab'
                    ? `${labSide === 'us' ? 'US' : 'EQT (UCITS)'} Portfolio Technical Lab`
                    : activeTab === 'risk'
                      ? 'US vs EQT Risk & Tracking Report'
                      : activeTab === 'mapping'
                        ? `${mappings.length} US-to-EQT ETF Mapping Catalog`
                        : 'Python / Google Colab Code'}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span>Preset: {PRESETS[preset].label}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{pairSummaryText}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{frequency} bars</span>
                <span aria-hidden="true">·</span>
                <span>
                  Rebalance {rebalancePeriodMonths}m or ±{rebalanceThreshold.toFixed(2)}% drift
                </span>
              </div>
            </div>

            {loading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Syncing US & EQT market data...
              </span>
            )}
          </div>

          {/* Mobile View Tabs */}
          <div className="flex sm:hidden items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {navItems.map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === nav.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </div>

          {/* Paused Notice when Custom Allocation != 100% */}
          {!isAllocationValid && (
            <div
              role="status"
              className="px-4 py-3 bg-red-50 border border-red-200 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs text-red-800"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold">Calculations paused:</strong> Portfolio allocations currently sum to{' '}
                  <span className="font-mono font-semibold">{allocationSum.toFixed(0)}%</span>. Adjust sliders to 100% to recalculate.
                </span>
              </div>
              <button
                type="button"
                onClick={handleNormalizeWeights}
                className="px-3 py-1.5 text-xs font-medium bg-red-700 text-white hover:bg-red-800 rounded-md whitespace-nowrap cursor-pointer"
              >
                Normalize to 100%
              </button>
            </div>
          )}

          {/* Market Data Fetch Error State */}
          {errorMessage && (
            <div
              role="alert"
              className="px-4 py-3.5 bg-red-50 border border-red-200 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs text-red-800"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                <div>
                  <span className="font-semibold block">Market data unavailable</span>
                  <span>{errorMessage}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFetchTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-red-300 text-red-700 hover:bg-red-100 rounded-md whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {/* Partial Symbol Warning */}
          {!errorMessage && missingWarnings.length > 0 && (
            <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
              <span>
                No price observations returned for{' '}
                <span className="font-mono font-semibold">{missingWarnings.join(', ')}</span> in the chosen date range (check ETF inception date or widen start date).
              </span>
            </div>
          )}

          {/* Tab 4: Complete ETF Mapping Directory & Tab 5: Python / Colab Code */}
          {activeTab === 'mapping' ? (
            <MappingDirectory
              mappings={mappings}
              customMapMeta={customMapMeta}
              selectedUsEtfs={selectedEtfs}
              eqtOverrides={eqtOverrides}
              onAddOrTogglePair={handleAddOrToggleFromDirectory}
              onLoadSamplePortfolio={handleLoadSamplePortfolio}
              onImportMappings={handleImportMappings}
              onResetMappings={handleResetMappings}
            />
          ) : activeTab === 'code' ? (
            <PythonCodeTab
              params={{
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
                toggles,
                labSide,
                mappings,
              }}
            />
          ) : loading && !displayedComparison ? (
            <div className="space-y-5 animate-pulse" aria-label="Loading market data">
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 border border-slate-200 rounded-lg divide-x divide-slate-200">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="p-4 space-y-2">
                    <div className="h-3 w-20 bg-slate-200 rounded" />
                    <div className="h-6 w-24 bg-slate-200 rounded" />
                    <div className="h-2.5 w-28 bg-slate-100 rounded" />
                  </div>
                ))}
              </div>
              <div className="border border-slate-200 rounded-lg p-5 h-[430px] flex flex-col justify-between">
                <div className="h-4 w-44 bg-slate-200 rounded" />
                <div className="flex-1 my-4 bg-slate-50 rounded" />
                <div className="h-6 w-full bg-slate-100 rounded" />
              </div>
            </div>
          ) : displayedComparison ? (
            <>
              {/* Tab 1: US vs EQT Head-to-Head Comparison */}
              {activeTab === 'compare' && (
                <>
                  <ComparisonKpiStrip comparison={displayedComparison} />
                  <ComparisonCharts
                    comparison={displayedComparison}
                    benchmarkSymbol={benchmark}
                    rollingWindowMonths={rollingWindowMonths}
                  />
                  <PairedHoldingsTable comparison={displayedComparison} />
                </>
              )}

              {/* Tab 2: Portfolio Technical Lab (switchable between US & EQT) */}
              {activeTab === 'lab' && activeLabResult && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setLabSide('us')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          labSide === 'us'
                            ? 'bg-white text-blue-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        US Portfolio
                      </button>
                      <button
                        type="button"
                        onClick={() => setLabSide('eqt')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          labSide === 'eqt'
                            ? 'bg-white text-teal-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        EQT Portfolio (UCITS)
                      </button>
                    </div>
                    <span className="text-xs text-slate-500">
                      Run technical indicators, buy/sell signals, and rolling risk overlays on either portfolio
                    </span>
                  </div>

                  <KpiStrip result={activeLabResult} benchmarkSymbol={benchmark} />
                  <PortfolioCharts
                    result={activeLabResult}
                    activeSymbols={activeLabSymbols}
                    benchmarkSymbol={benchmark}
                    indicatorKey={indicator}
                    indicatorWindow={indicatorWindow}
                    rollingWindowMonths={rollingWindowMonths}
                    toggles={toggles}
                    onToggleChange={handleToggleChange}
                  />
                  <AnalyticsTables
                    result={activeLabResult}
                    benchmarkSymbol={benchmark}
                    activeSection="holdings"
                  />
                </>
              )}

              {/* Tab 3: Institutional Risk & Tracking Report */}
              {activeTab === 'risk' && (
                <>
                  <ComparisonKpiStrip comparison={displayedComparison} />
                  <ComparisonRiskMatrix
                    comparison={displayedComparison}
                    benchmarkSymbol={benchmark}
                  />
                  <PairedHoldingsTable comparison={displayedComparison} />
                </>
              )}
            </>
          ) : (
            <div className="border border-slate-200 rounded-lg p-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800">
                No overlapping US & EQT market data for the current selection
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Verify your start and end dates fall after the inception date of all selected US and EQT ETFs (e.g., newer ETFs like BTC or NATP launched after 2023) and that allocations total 100%.
              </p>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-4 py-2 text-xs font-medium bg-blue-700 text-white hover:bg-blue-800 rounded-md cursor-pointer"
              >
                Restore Default Portfolio
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
