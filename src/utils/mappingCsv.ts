import type { UsToEqtMapping } from '../types/portfolio.ts';

export const SOURCE_CSV_HEADERS = [
  'No',
  'US ETF',
  'EQT ETF',
  'NAME',
  'ISIN',
  'OCF%',
  'ASSET CLASS',
] as const;

const SAFE_TICKER_RE = /^[A-Z0-9^][A-Z0-9.=^-]{0,19}$/;

const KNOWN_EQT_YAHOO_OVERRIDES: Record<string, string> = {
  ICGA: 'ICGA.DE',
};

const KNOWN_US_YAHOO_OVERRIDES: Record<string, string> = {
  NATP: 'NATP.L',
};

export function classifyAssetGroup(
  assetClass: string
): UsToEqtMapping['assetGroup'] {
  const c = assetClass.toLowerCase();
  if (
    c.includes('bond') ||
    c.includes('treasury') ||
    c.includes('t-bill') ||
    c.includes('mortgage') ||
    c.includes('fixed income') ||
    c.includes('credit')
  ) {
    return 'Fixed Income';
  }
  if (
    c.includes('reit') ||
    c.includes('real estate') ||
    c.includes('gold') ||
    c.includes('silver') ||
    c.includes('copper') ||
    c.includes('commodit') ||
    c.includes('bitcoin') ||
    c.includes('crypto')
  ) {
    return 'Real Estate & Alts';
  }
  if (
    c.includes('momentum') ||
    c.includes('quality') ||
    c.includes('min vol') ||
    c.includes('minimum volatility') ||
    c.includes('value') ||
    c.includes('dividend') ||
    c.includes('equal weight') ||
    c.includes('esg') ||
    c.includes('cybersecurity') ||
    c.includes('defence') ||
    c.includes('defense') ||
    c.includes('robotics') ||
    c.includes('preferred') ||
    c.includes('factor') ||
    c.includes('thematic')
  ) {
    return 'Factors & Thematic';
  }
  if (
    c.includes('world') ||
    c.includes('global') ||
    c.includes('emerging') ||
    c.includes('asia') ||
    c.includes('europe') ||
    c.includes('pacific') ||
    c.includes('japan') ||
    c.includes('china') ||
    c.includes('korea') ||
    c.includes('eafe') ||
    c.includes('intl') ||
    c.includes('international')
  ) {
    return 'International Equities';
  }
  return 'US Equities';
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildMappingSourceCsv(mappings: UsToEqtMapping[]): string {
  const lines = [
    SOURCE_CSV_HEADERS.join(','),
    ...mappings.map((row) =>
      [
        row.no,
        row.usSymbol,
        row.eqtSymbol,
        row.name,
        row.isin,
        row.ocfLabel,
        row.assetClass,
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];
  return lines.join('\r\n') + '\r\n';
}

/**
 * RFC 4180-compliant CSV parser supporting quoted fields, escaped quotes,
 * embedded commas/newlines inside quotes, CRLF/LF endings, and UTF-8 BOM.
 */
export function parseCsvRows(csvText: string): string[][] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];

    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (cleanText[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
}

function findColumnIndex(headers: string[], aliases: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const idx = normalized.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

function cleanTicker(raw: string): string {
  return raw.replace(/[\r\n\s]+/g, '').toUpperCase();
}

function parseOcf(raw: string): { ocfPct: number; ocfLabel: string } {
  const cleaned = raw.trim().replace(/%$/, '').replace(/,/g, '.');
  if (!cleaned) {
    return { ocfPct: 0, ocfLabel: '0.00%' };
  }
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    return { ocfPct: 0, ocfLabel: '0.00%' };
  }
  return {
    ocfPct: Number(num.toFixed(4)),
    ocfLabel: `${num.toFixed(2)}%`,
  };
}

export interface CsvMappingParseSuccess {
  ok: true;
  mappings: UsToEqtMapping[];
  warnings: string[];
}

export interface CsvMappingParseFailure {
  ok: false;
  error: string;
}

export type CsvMappingParseResult =
  | CsvMappingParseSuccess
  | CsvMappingParseFailure;

export function parseMappingCsv(csvText: string): CsvMappingParseResult {
  if (!csvText || !csvText.trim()) {
    return { ok: false, error: 'The uploaded CSV file is empty.' };
  }

  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      ok: false,
      error:
        'CSV must contain a header row and at least one ETF mapping row.',
    };
  }

  const headers = rows[0];
  const noIdx = findColumnIndex(headers, ['no', '#', 'id', 'index', 'row']);
  const usIdx = findColumnIndex(headers, [
    'us etf',
    'us',
    'us symbol',
    'us ticker',
    'us_etf',
  ]);
  const eqtIdx = findColumnIndex(headers, [
    'eqt etf',
    'eqt',
    'eqt symbol',
    'eqt ticker',
    'ucits etf',
    'ucits',
    'eqt_etf',
  ]);
  const nameIdx = findColumnIndex(headers, [
    'name',
    'fund name',
    'etf name',
    'description',
  ]);
  const isinIdx = findColumnIndex(headers, ['isin', 'eqt isin']);
  const ocfIdx = findColumnIndex(headers, [
    'ocf%',
    'ocf',
    'ter%',
    'ter',
    'expense ratio',
    'fee',
  ]);
  const assetClassIdx = findColumnIndex(headers, [
    'asset class',
    'asset_class',
    'category',
    'class',
  ]);
  const usYahooIdx = findColumnIndex(headers, ['us yahoo', 'us yahoo symbol']);
  const eqtYahooIdx = findColumnIndex(headers, [
    'eqt yahoo',
    'eqt yahoo symbol',
  ]);

  if (usIdx === -1 || eqtIdx === -1) {
    return {
      ok: false,
      error:
        'Missing required CSV columns. Expected headers including "US ETF" and "EQT ETF" (standard format: No, US ETF, EQT ETF, NAME, ISIN, OCF%, ASSET CLASS).',
    };
  }

  const mappings: UsToEqtMapping[] = [];
  const warnings: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const lineNum = r + 1;

    const rawUs = cleanTicker(cols[usIdx] ?? '');
    const rawEqt = cleanTicker(cols[eqtIdx] ?? '');

    if (!rawUs || !rawEqt) {
      warnings.push(`Skipped row ${lineNum}: missing US ETF or EQT ETF ticker.`);
      continue;
    }

    if (!SAFE_TICKER_RE.test(rawUs) || !SAFE_TICKER_RE.test(rawEqt)) {
      warnings.push(
        `Skipped row ${lineNum}: invalid ticker format (${rawUs} → ${rawEqt}).`
      );
      continue;
    }

    const explicitUsYahoo =
      usYahooIdx !== -1 ? cleanTicker(cols[usYahooIdx] ?? '') : '';
    const explicitEqtYahoo =
      eqtYahooIdx !== -1 ? cleanTicker(cols[eqtYahooIdx] ?? '') : '';

    const usSymbol = rawUs.includes('.') ? rawUs.split('.')[0] : rawUs;
    const eqtSymbol = rawEqt.includes('.') ? rawEqt.split('.')[0] : rawEqt;

    const usYahooSymbol =
      explicitUsYahoo && SAFE_TICKER_RE.test(explicitUsYahoo)
        ? explicitUsYahoo
        : rawUs.includes('.')
          ? rawUs
          : KNOWN_US_YAHOO_OVERRIDES[usSymbol] ?? usSymbol;

    const eqtYahooSymbol =
      explicitEqtYahoo && SAFE_TICKER_RE.test(explicitEqtYahoo)
        ? explicitEqtYahoo
        : rawEqt.includes('.')
          ? rawEqt
          : KNOWN_EQT_YAHOO_OVERRIDES[eqtSymbol] ?? `${eqtSymbol}.L`;

    const rawNo = noIdx !== -1 ? Number.parseInt((cols[noIdx] ?? '').trim(), 10) : NaN;
    const no = Number.isFinite(rawNo) && rawNo > 0 ? rawNo : mappings.length + 1;

    const rawName = (nameIdx !== -1 ? cols[nameIdx] ?? '' : '')
      .replace(/[\r\n]+/g, ' ')
      .trim();
    const name = rawName || `${usSymbol} → ${eqtSymbol} ETF`;

    const isin = (isinIdx !== -1 ? cols[isinIdx] ?? '' : '')
      .replace(/[\r\n\s]+/g, '')
      .toUpperCase();

    const { ocfPct, ocfLabel } = parseOcf(ocfIdx !== -1 ? cols[ocfIdx] ?? '' : '');

    const rawAssetClass = (assetClassIdx !== -1 ? cols[assetClassIdx] ?? '' : '')
      .replace(/[\r\n]+/g, ' ')
      .trim();
    const assetClass = rawAssetClass || 'Uncategorized';

    mappings.push({
      no,
      usSymbol,
      eqtSymbol,
      usYahooSymbol,
      eqtYahooSymbol,
      name,
      isin,
      ocfPct,
      ocfLabel,
      assetClass,
      assetGroup: classifyAssetGroup(assetClass),
    });
  }

  if (mappings.length === 0) {
    return {
      ok: false,
      error:
        'No valid US → EQT mapping rows were found in the CSV file. Verify ticker columns and try again.',
    };
  }

  mappings.sort((a, b) => a.no - b.no);

  return { ok: true, mappings, warnings };
}

export function indexMappingsByUs(
  mappings: UsToEqtMapping[]
): {
  primaryByUs: Record<string, UsToEqtMapping>;
  allByUs: Record<string, UsToEqtMapping[]>;
  byEqtYahoo: Record<string, UsToEqtMapping>;
} {
  const primaryByUs: Record<string, UsToEqtMapping> = {};
  const allByUs: Record<string, UsToEqtMapping[]> = {};
  const byEqtYahoo: Record<string, UsToEqtMapping> = {};

  for (const row of mappings) {
    if (!allByUs[row.usSymbol]) {
      allByUs[row.usSymbol] = [];
    }
    allByUs[row.usSymbol].push(row);
    if (!primaryByUs[row.usSymbol]) {
      primaryByUs[row.usSymbol] = row;
    }
    if (!byEqtYahoo[row.eqtYahooSymbol]) {
      byEqtYahoo[row.eqtYahooSymbol] = row;
    }
  }

  return { primaryByUs, allByUs, byEqtYahoo };
}

export function resolveMappingInList(
  mappings: UsToEqtMapping[],
  usSymbol: string,
  eqtOverrides?: Record<string, string>
): UsToEqtMapping | undefined {
  const candidates = mappings.filter((m) => m.usSymbol === usSymbol);
  if (candidates.length === 0) return undefined;
  const overrideEqt = eqtOverrides?.[usSymbol];
  if (overrideEqt) {
    const match = candidates.find((c) => c.eqtSymbol === overrideEqt);
    if (match) return match;
  }
  return candidates[0];
}
