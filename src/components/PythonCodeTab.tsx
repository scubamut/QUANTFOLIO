import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import {
  buildColabCells,
  downloadTextFile,
  generateColabNotebookJson,
  generatePythonScript,
  type ColabCodeParams,
} from '../utils/colabGenerator.ts';

interface PythonCodeTabProps {
  params: Omit<ColabCodeParams, 'includeFull72Map'>;
}

type CodeViewMode = 'cells' | 'script';

export const PythonCodeTab: React.FC<PythonCodeTabProps> = ({ params }) => {
  const [viewMode, setViewMode] = useState<CodeViewMode>('cells');
  const [includeFull72Map, setIncludeFull72Map] = useState<boolean>(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fullParams: ColabCodeParams = useMemo(
    () => ({ ...params, includeFull72Map }),
    [params, includeFull72Map]
  );

  const cells = useMemo(() => buildColabCells(fullParams), [fullParams]);
  const pythonScript = useMemo(() => generatePythonScript(fullParams), [fullParams]);
  const notebookJson = useMemo(() => generateColabNotebookJson(fullParams), [fullParams]);

  const scriptLines = useMemo(() => pythonScript.split('\n'), [pythonScript]);
  const dateStamp = new Date().toISOString().slice(0, 10);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    }
  };

  const handleDownloadPy = () => {
    downloadTextFile(
      pythonScript,
      `quantfolio_us_vs_eqt_${dateStamp}.py`,
      'text/x-python;charset=utf-8;'
    );
  };

  const handleDownloadIpynb = () => {
    downloadTextFile(
      notebookJson,
      `quantfolio_us_vs_eqt_${dateStamp}.ipynb`,
      'application/x-ipynb+json;charset=utf-8;'
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Export Toolbar */}
      <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Complete Python / Google Colab Notebook
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Live-synced to your sidebar parameters
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{scriptLines.length} lines</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{cells.length} Colab cells</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Pure yfinance, pandas, numpy &amp; matplotlib
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(pythonScript, 'all')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedId === 'all' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy All
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadPy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
              Export .py
            </button>

            <button
              type="button"
              onClick={handleDownloadIpynb}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export Colab (.ipynb)
            </button>
          </div>
        </div>

        {/* Synchronized Parameters Readout */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-2 text-xs">
          <div>
            <span className="block text-[11px] text-slate-500">Date Window</span>
            <span className="font-mono tabular-nums text-slate-900">
              {params.startDate} → {params.endDate}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500">Frequency / Bench</span>
            <span className="font-mono tabular-nums text-slate-900 capitalize">
              {params.frequency} · {params.benchmark}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500">Rebalance Rule</span>
            <span className="font-mono tabular-nums text-slate-900">
              {params.rebalancePeriodMonths}m / ±{params.rebalanceThreshold.toFixed(2)}%
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500">Rolling Window</span>
            <span className="font-mono tabular-nums text-slate-900">
              {params.rollingWindowMonths} months
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500">Technical Indicator</span>
            <span className="font-mono tabular-nums text-slate-900">
              {params.indicator}({params.indicatorWindow})
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500">Active Pairs</span>
            <span className="font-mono tabular-nums text-slate-900">
              {params.selectedEtfs.length} US ↔ EQT legs
            </span>
          </div>
        </div>
      </div>

      {/* View Mode & Options Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('cells')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'cells'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Colab Cells ({cells.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('script')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'script'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Full Python Script (.py)
          </button>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer select-none whitespace-nowrap">
          <input
            type="checkbox"
            checked={includeFull72Map}
            onChange={(e) => setIncludeFull72Map(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 accent-blue-700 cursor-pointer"
          />
          <span>
            Embed complete {params.mappings?.length ?? 72}-ETF mapping dictionary in code
          </span>
        </label>
      </div>

      {/* Code Display */}
      {viewMode === 'cells' ? (
        <div className="space-y-4">
          {cells.map((cell, idx) => (
            <section
              key={cell.id}
              className="border border-slate-200 rounded-lg bg-white overflow-hidden"
            >
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs min-w-0">
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    [{idx + 1}]
                  </span>
                  <span className="font-semibold text-slate-800 truncate">{cell.title}</span>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    · {cell.cellType === 'markdown' ? 'Markdown' : 'Python'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(cell.source, cell.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedId === cell.id ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      Copy Cell
                    </>
                  )}
                </button>
              </div>
              <div className="overflow-x-auto bg-slate-950 text-slate-100">
                <pre className="p-4 text-xs leading-relaxed font-mono tabular-nums">
                  <code>{cell.source}</code>
                </pre>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <section className="border border-slate-200 rounded-lg bg-slate-950 text-slate-100 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-900 flex items-center justify-between gap-3 text-xs">
            <span className="font-mono text-slate-300">
              quantfolio_us_vs_eqt_{dateStamp}.py
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {scriptLines.length} lines
            </span>
          </div>
          <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
            <table className="w-full border-collapse font-mono text-xs leading-relaxed tabular-nums">
              <tbody>
                {scriptLines.map((line, i) => (
                  <tr key={i} className="hover:bg-slate-900/70">
                    <td className="select-none text-right pr-4 pl-4 py-0 text-slate-500 w-12 align-top">
                      {i + 1}
                    </td>
                    <td className="pr-4 py-0 whitespace-pre text-slate-100">{line || ' '}</td>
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
