import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  buildMappingSourceCsv,
  US_TO_EQT_MAPPINGS,
} from '../data/usToEqtMap.ts';
import type { UsToEqtMapping } from '../types/portfolio.ts';
import { downloadTextFile } from '../utils/colabGenerator.ts';
import { parseMappingCsv } from '../utils/mappingCsv.ts';

export interface CustomMapMeta {
  filename: string;
  importedAt: string;
}

interface MappingDirectoryProps {
  mappings: UsToEqtMapping[];
  customMapMeta: CustomMapMeta | null;
  selectedUsEtfs: string[];
  eqtOverrides: Record<string, string>;
  onAddOrTogglePair: (mapping: UsToEqtMapping) => void;
  onLoadSamplePortfolio: (allocations: Record<string, number>) => void;
  onImportMappings: (mappings: UsToEqtMapping[], filename: string) => void;
  onResetMappings: () => void;
}

type AssetGroupFilter = 'All' | UsToEqtMapping['assetGroup'];
type SortField = 'no' | 'usSymbol' | 'eqtSymbol' | 'ocfPct' | 'assetClass';

const ASSET_GROUPS: AssetGroupFilter[] = [
  'All',
  'US Equities',
  'International Equities',
  'Fixed Income',
  'Real Estate & Alts',
  'Factors & Thematic',
];

const STANDARD_SAMPLES: Array<{ label: string; alloc: Record<string, number> }> = [
  {
    label: 'US 60/40 (SPY/BND)',
    alloc: { SPY: 60, BND: 40 },
  },
  {
    label: 'Global Equity (VT/EEM/VGK)',
    alloc: { VT: 60, EEM: 20, VGK: 20 },
  },
  {
    label: 'All-Weather (VOO/TLT/IEF/GLD/DBC)',
    alloc: { VOO: 30, TLT: 40, IEF: 15, GLD: 8, DBC: 7 },
  },
  {
    label: 'US Sectors (XLK/XLV/XLF/XLE)',
    alloc: { XLK: 35, XLV: 25, XLF: 20, XLE: 20 },
  },
  {
    label: 'Factor Tilt (QUAL/MTUM/USMV/VTV)',
    alloc: { QUAL: 30, MTUM: 25, USMV: 25, VTV: 20 },
  },
];

interface ImportFeedback {
  type: 'success' | 'error';
  message: string;
  warnings?: string[];
}

export const MappingDirectory: React.FC<MappingDirectoryProps> = ({
  mappings,
  customMapMeta,
  selectedUsEtfs,
  eqtOverrides,
  onAddOrTogglePair,
  onLoadSamplePortfolio,
  onImportMappings,
  onResetMappings,
}) => {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<AssetGroupFilter>('All');
  const [sortField, setSortField] = useState<SortField>('no');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [importFeedback, setImportFeedback] = useState<ImportFeedback | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((a) => !a);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same file again re-triggers onChange
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseMappingCsv(text);
      if (!parsed.ok) {
        setImportFeedback({
          type: 'error',
          message: parsed.error,
        });
        return;
      }

      onImportMappings(parsed.mappings, file.name);
      setSearch('');
      setGroupFilter('All');
      setImportFeedback({
        type: 'success',
        message: `Loaded ${parsed.mappings.length} ETF mapping${
          parsed.mappings.length === 1 ? '' : 's'
        } from "${file.name}".`,
        warnings: parsed.warnings.length > 0 ? parsed.warnings : undefined,
      });
    } catch {
      setImportFeedback({
        type: 'error',
        message: 'Unable to read the selected CSV file. Please check file permissions and try again.',
      });
    }
  };

  const handleResetClick = () => {
    onResetMappings();
    setSearch('');
    setGroupFilter('All');
    setImportFeedback({
      type: 'success',
      message: `Restored the default ${US_TO_EQT_MAPPINGS.length}-row US-to-EQT ETF mapping catalog.`,
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = mappings.filter((row) => {
      if (groupFilter !== 'All' && row.assetGroup !== groupFilter) return false;
      if (!q) return true;
      return (
        row.usSymbol.toLowerCase().includes(q) ||
        row.eqtSymbol.toLowerCase().includes(q) ||
        row.name.toLowerCase().includes(q) ||
        row.isin.toLowerCase().includes(q) ||
        row.assetClass.toLowerCase().includes(q) ||
        String(row.no) === q
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'no') cmp = a.no - b.no;
      else if (sortField === 'ocfPct') cmp = a.ocfPct - b.ocfPct;
      else cmp = a[sortField].localeCompare(b[sortField]);
      return sortAsc ? cmp : -cmp;
    });
  }, [mappings, search, groupFilter, sortField, sortAsc]);

  const stats = useMemo(() => {
    const uniqueUs = new Set(mappings.map((m) => m.usSymbol)).size;
    const uniqueEqt = new Set(mappings.map((m) => m.eqtSymbol)).size;
    const avgOcf =
      mappings.length > 0
        ? mappings.reduce((acc, m) => acc + m.ocfPct, 0) / mappings.length
        : 0;
    return { total: mappings.length, uniqueUs, uniqueEqt, avgOcf };
  }, [mappings]);

  const quickCompareSamples = useMemo(() => {
    const availableUs = new Set(mappings.map((m) => m.usSymbol));
    const matching = STANDARD_SAMPLES.filter((sample) =>
      Object.keys(sample.alloc).every((sym) => availableUs.has(sym))
    );
    if (matching.length > 0) return matching;

    // Build an equal-weight quick compare sample from the first 1-3 unique imported pairs
    const topUnique = Array.from(availableUs).slice(0, 3);
    if (topUnique.length === 0) return [];
    const base = Math.floor(100 / topUnique.length);
    const rem = 100 - base * topUnique.length;
    const alloc: Record<string, number> = {};
    topUnique.forEach((sym, i) => {
      alloc[sym] = base + (i < rem ? 1 : 0);
    });
    return [
      {
        label: `Imported Core (${topUnique.join('/')})`,
        alloc,
      },
    ];
  }, [mappings]);

  return (
    <div className="space-y-5">
      {/* Summary Header, CSV Import/Export & Quick Portfolios */}
      <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {stats.total} US-to-EQT (UCITS) ETF Mapping Directory
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {stats.total} mapped {stats.total === 1 ? 'row' : 'rows'}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {stats.uniqueUs} unique US {stats.uniqueUs === 1 ? 'ETF' : 'ETFs'}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {stats.uniqueEqt} unique EQT UCITS {stats.uniqueEqt === 1 ? 'ETF' : 'ETFs'}
              <span className="mx-1.5" aria-hidden="true">·</span>
              Mean EQT OCF {stats.avgOcf.toFixed(2)}%
              {customMapMeta && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="font-medium text-blue-700">
                    Custom CSV: {customMapMeta.filename}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              aria-label="Import ETF mapping CSV file"
              onChange={handleFileChange}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Import CSV
            </button>

            {customMapMeta && (
              <button
                type="button"
                onClick={handleResetClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset to Default ({US_TO_EQT_MAPPINGS.length})
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  buildMappingSourceCsv(mappings),
                  'MAP_US_TO_EQT_ETF.csv',
                  'text/csv;charset=utf-8;'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Source CSV ({stats.total} {stats.total === 1 ? 'row' : 'rows'})
            </button>
          </div>
        </div>

        {/* CSV Import Feedback Banner */}
        {importFeedback && (
          <div
            role={importFeedback.type === 'error' ? 'alert' : 'status'}
            className={`px-3.5 py-2.5 rounded-md border flex items-start justify-between gap-3 text-xs ${
              importFeedback.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              {importFeedback.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="space-y-1 min-w-0">
                <p className="font-medium">{importFeedback.message}</p>
                {importFeedback.warnings && importFeedback.warnings.length > 0 && (
                  <p className="text-[11px] text-amber-800">
                    {importFeedback.warnings.length} row
                    {importFeedback.warnings.length === 1 ? '' : 's'} skipped:{' '}
                    {importFeedback.warnings.slice(0, 2).join(' ')}
                    {importFeedback.warnings.length > 2
                      ? ` (+${importFeedback.warnings.length - 2} more)`
                      : ''}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setImportFeedback(null)}
              aria-label="Dismiss CSV import message"
              className="text-current opacity-60 hover:opacity-100 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* One-click Mapped Comparison Portfolios */}
        {quickCompareSamples.length > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium mr-1">Quick Compare Portfolios:</span>
            {quickCompareSamples.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => onLoadSamplePortfolio(sample.alloc)}
                className="px-2.5 py-1.5 text-xs font-medium text-blue-800 bg-blue-50/70 hover:bg-blue-100/80 border border-blue-200/70 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {ASSET_GROUPS.map((group) => {
            const active = groupFilter === group;
            return (
              <button
                key={group}
                type="button"
                onClick={() => setGroupFilter(group)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {group}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by ticker, ISIN, name, class..."
            aria-label="Filter ETF mappings"
            className="w-full h-9 pl-8 pr-8 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mapping Data Grid */}
      <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3 w-12">
                  <button
                    type="button"
                    onClick={() => toggleSort('no')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    No
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('usSymbol')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    US ETF
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('eqtSymbol')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    EQT ETF
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Fund Name</th>
                <th className="py-2.5 px-3">ISIN</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('ocfPct')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    OCF%
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('assetClass')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Asset Class
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">Compare</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((row) => {
                const isSelected = selectedUsEtfs.includes(row.usSymbol);
                const overrideMatches =
                  !eqtOverrides[row.usSymbol] ||
                  eqtOverrides[row.usSymbol] === row.eqtSymbol;
                const activeExact = isSelected && overrideMatches;
                const atLimit = !isSelected && selectedUsEtfs.length >= 6;

                return (
                  <tr
                    key={`${row.no}-${row.usSymbol}-${row.eqtSymbol}-${row.isin}`}
                    className={`transition-colors ${
                      activeExact ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400">
                      {row.no}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-blue-800 whitespace-nowrap">
                      {row.usSymbol}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-teal-800 whitespace-nowrap">
                      {row.eqtSymbol}
                      <span className="ml-1 text-[10px] font-normal text-slate-400">
                        ({row.eqtYahooSymbol})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-800 max-w-[260px] truncate" title={row.name}>
                      {row.name}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {row.isin || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {row.ocfLabel}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {row.assetClass}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={atLimit}
                        onClick={() => onAddOrTogglePair(row)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                          activeExact
                            ? 'bg-blue-700 text-white border-blue-700 hover:bg-blue-800 cursor-pointer'
                            : atLimit
                              ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-blue-600 hover:text-blue-700 cursor-pointer'
                        }`}
                      >
                        {activeExact ? (
                          <>
                            <Check className="w-3 h-3" aria-hidden="true" />
                            In Portfolio
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            {isSelected ? `Use ${row.eqtSymbol}` : 'Add Pair'}
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                    No US → EQT ETF mappings match &ldquo;{search}&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
