import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import type {
  Frequency,
  MarketDataResponse,
  OhlcBar,
  SymbolMarketMeta,
} from './src/types/portfolio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SAFE_YAHOO_SYMBOL_RE = /^[A-Z0-9^][A-Z0-9.=^-]{0,19}$/;
const FREQUENCY_TO_YAHOO: Record<Frequency, string> = {
  daily: '1d',
  weekly: '1wk',
  monthly: '1mo',
};
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface RawSymbolFetch {
  bars: OhlcBar[];
  currency: string;
  exchange: string;
}

interface CacheEntry {
  data: RawSymbolFetch;
  expiresAt: number;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 600;
const marketCache = new Map<string, CacheEntry>();

function setCache(key: string, data: RawSymbolFetch) {
  if (marketCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = marketCache.keys().next().value;
    if (oldestKey) {
      marketCache.delete(oldestKey);
    }
  }
  marketCache.set(key, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function getCache(key: string): RawSymbolFetch | null {
  const entry = marketCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    marketCache.delete(key);
    return null;
  }
  return entry.data;
}

interface YahooChartPayload {
  chart?: {
    result?: Array<{
      meta?: {
        currency?: string;
        exchangeName?: string;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
        adjclose?: Array<{
          adjclose?: Array<number | null>;
        }>;
      };
    }> | null;
    error?: { code?: string; description?: string } | null;
  };
}

async function fetchYahooSymbolRaw(
  symbol: string,
  period1: number,
  period2: number,
  interval: string
): Promise<RawSymbolFetch> {
  if (!SAFE_YAHOO_SYMBOL_RE.test(symbol)) {
    throw new Error(`Invalid ticker symbol format: ${symbol}`);
  }

  const cacheKey = `${symbol}:${period1}:${period2}:${interval}`;
  const cached = getCache(cacheKey);
  if (cached) {
    return cached;
  }

  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let lastError: Error | null = null;

  for (const host of hosts) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
        symbol
      )}?period1=${period1}&period2=${period2}&interval=${encodeURIComponent(
        interval
      )}&includeAdjustedClose=true&events=div%2Csplits`;

      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Yahoo Finance returned HTTP ${response.status}`);
      }

      const json = (await response.json()) as YahooChartPayload;
      const result = json.chart?.result?.[0];
      if (!result || !Array.isArray(result.timestamp) || result.timestamp.length === 0) {
        const desc = json.chart?.error?.description || 'No historical bars returned';
        throw new Error(desc);
      }

      const timestamps = result.timestamp;
      const quote = result.indicators?.quote?.[0];
      const adjCloseArr = result.indicators?.adjclose?.[0]?.adjclose;
      const currency = result.meta?.currency || 'USD';
      const exchange = result.meta?.exchangeName || '';

      if (!quote || !Array.isArray(quote.close)) {
        throw new Error('Missing quote series in Yahoo Finance response');
      }

      const barByDate = new Map<string, OhlcBar>();
      for (let i = 0; i < timestamps.length; i++) {
        const ts = timestamps[i];
        const rawClose = quote.close[i];
        if (
          typeof ts !== 'number' ||
          typeof rawClose !== 'number' ||
          !Number.isFinite(rawClose) ||
          rawClose <= 0
        ) {
          continue;
        }
        const adj =
          Array.isArray(adjCloseArr) &&
          typeof adjCloseArr[i] === 'number' &&
          Number.isFinite(adjCloseArr[i]) &&
          (adjCloseArr[i] as number) > 0
            ? (adjCloseArr[i] as number)
            : rawClose;

        const ratio = adj / rawClose;
        const rawOpen = quote.open?.[i];
        const rawHigh = quote.high?.[i];
        const rawLow = quote.low?.[i];
        const rawVol = quote.volume?.[i];

        const open =
          typeof rawOpen === 'number' && Number.isFinite(rawOpen) && rawOpen > 0
            ? rawOpen * ratio
            : adj;
        const high =
          typeof rawHigh === 'number' && Number.isFinite(rawHigh) && rawHigh > 0
            ? rawHigh * ratio
            : Math.max(open, adj);
        const low =
          typeof rawLow === 'number' && Number.isFinite(rawLow) && rawLow > 0
            ? rawLow * ratio
            : Math.min(open, adj);
        const volume = typeof rawVol === 'number' && Number.isFinite(rawVol) ? rawVol : 0;

        const date = new Date(ts * 1000).toISOString().slice(0, 10);
        barByDate.set(date, {
          date,
          open: Number(open.toFixed(4)),
          high: Number(Math.max(high, open, adj).toFixed(4)),
          low: Number(Math.min(low, open, adj).toFixed(4)),
          close: Number(adj.toFixed(4)),
          volume,
        });
      }

      const bars = Array.from(barByDate.values()).sort((a, b) => a.date.localeCompare(b.date));
      if (bars.length === 0) {
        throw new Error('No valid price observations in selected date window');
      }

      const payload: RawSymbolFetch = { bars, currency, exchange };
      setCache(cacheKey, payload);
      return payload;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    } finally {
      clearTimeout(timeout);
    }
  }

  throw lastError ?? new Error(`Failed to retrieve market data for ${symbol}`);
}

function convertBarsToUsd(
  bars: OhlcBar[],
  fxBars: OhlcBar[],
  scaleFactor: number
): OhlcBar[] {
  if (fxBars.length === 0) {
    return bars;
  }

  const fxMap = new Map<string, number>();
  for (const fx of fxBars) {
    fxMap.set(fx.date, fx.close);
  }
  const fxDates = fxBars.map((f) => f.date);

  let lastRate = fxBars[0].close;
  let fxIdx = 0;

  return bars.map((bar) => {
    const exact = fxMap.get(bar.date);
    if (exact !== undefined) {
      lastRate = exact;
    } else {
      while (fxIdx + 1 < fxDates.length && fxDates[fxIdx + 1] <= bar.date) {
        fxIdx++;
        lastRate = fxBars[fxIdx].close;
      }
    }
    const mult = scaleFactor * lastRate;
    return {
      ...bar,
      open: Number((bar.open * mult).toFixed(4)),
      high: Number((bar.high * mult).toFixed(4)),
      low: Number((bar.low * mult).toFixed(4)),
      close: Number((bar.close * mult).toFixed(4)),
    };
  });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/market-data', async (req, res) => {
    try {
      const symbolsParam = typeof req.query.symbols === 'string' ? req.query.symbols : '';
      const startParam = typeof req.query.start === 'string' ? req.query.start : '';
      const endParam = typeof req.query.end === 'string' ? req.query.end : '';
      const frequencyParam =
        typeof req.query.frequency === 'string' ? req.query.frequency : 'daily';

      if (!Object.prototype.hasOwnProperty.call(FREQUENCY_TO_YAHOO, frequencyParam)) {
        res.status(400).json({ error: 'Invalid frequency. Expected daily, weekly, or monthly.' });
        return;
      }
      const frequency = frequencyParam as Frequency;

      if (!ISO_DATE_RE.test(startParam) || !ISO_DATE_RE.test(endParam)) {
        res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD.' });
        return;
      }

      const startMs = Date.parse(`${startParam}T00:00:00Z`);
      const endMs = Date.parse(`${endParam}T23:59:59Z`);
      const minMs = Date.parse('2000-01-01T00:00:00Z');
      const maxMs = Math.max(Date.now() + 86400 * 1000 * 7, Date.parse('2030-01-01T00:00:00Z'));

      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < minMs || endMs > maxMs) {
        res.status(400).json({ error: 'Date range out of bounds (must be between 2000-01-01 and current date).' });
        return;
      }

      if (startMs >= endMs) {
        res.status(400).json({ error: 'Start date must be strictly earlier than end date.' });
        return;
      }

      const rawSymbols = symbolsParam
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

      const uniqueSymbols = Array.from(new Set(rawSymbols));
      if (uniqueSymbols.length === 0 || uniqueSymbols.length > 25) {
        res.status(400).json({ error: 'Provide between 1 and 25 supported ticker symbols.' });
        return;
      }

      const invalidSymbols = uniqueSymbols.filter((s) => !SAFE_YAHOO_SYMBOL_RE.test(s));
      if (invalidSymbols.length > 0) {
        res.status(400).json({ error: `Invalid ticker symbol format: ${invalidSymbols.join(', ')}` });
        return;
      }

      const period1 = Math.floor(startMs / 1000);
      const period2 = Math.floor(endMs / 1000);
      const interval = FREQUENCY_TO_YAHOO[frequency];

      const rawResults = new Map<string, RawSymbolFetch>();
      const missingSymbols: string[] = [];
      const errors: Record<string, string> = {};

      await Promise.all(
        uniqueSymbols.map(async (symbol) => {
          try {
            const fetched = await fetchYahooSymbolRaw(symbol, period1, period2, interval);
            const bounded = fetched.bars.filter((b) => b.date >= startParam && b.date <= endParam);
            if (bounded.length > 0) {
              rawResults.set(symbol, { ...fetched, bars: bounded });
            } else {
              missingSymbols.push(symbol);
              errors[symbol] = 'No trading sessions within the chosen date range.';
            }
          } catch (err) {
            missingSymbols.push(symbol);
            errors[symbol] = err instanceof Error ? err.message : 'Unable to download symbol data';
          }
        })
      );

      // Automatically fetch FX series if any returned symbol is quoted in GBP/GBp/EUR
      const neededFx = new Set<string>();
      for (const fetched of rawResults.values()) {
        if (fetched.currency === 'GBP' || fetched.currency === 'GBp') {
          neededFx.add('GBPUSD=X');
        } else if (fetched.currency === 'EUR') {
          neededFx.add('EURUSD=X');
        }
      }

      const fxSeriesMap = new Map<string, OhlcBar[]>();
      if (neededFx.size > 0) {
        await Promise.all(
          Array.from(neededFx).map(async (fxPair) => {
            try {
              const fxFetched = await fetchYahooSymbolRaw(fxPair, period1, period2, interval);
              fxSeriesMap.set(fxPair, fxFetched.bars);
            } catch {
              // Fall back to local currency if FX series unavailable
            }
          })
        );
      }

      const series: Record<string, OhlcBar[]> = {};
      const meta: Record<string, SymbolMarketMeta> = {};

      for (const [symbol, fetched] of rawResults.entries()) {
        let finalBars = fetched.bars;
        let fxConverted = false;
        let finalCurrency = fetched.currency;

        if (fetched.currency === 'GBP' || fetched.currency === 'GBp') {
          const fxBars = fxSeriesMap.get('GBPUSD=X');
          if (fxBars && fxBars.length > 0) {
            const scale = fetched.currency === 'GBp' ? 0.01 : 1;
            finalBars = convertBarsToUsd(fetched.bars, fxBars, scale);
            fxConverted = true;
            finalCurrency = 'USD';
          }
        } else if (fetched.currency === 'EUR') {
          const fxBars = fxSeriesMap.get('EURUSD=X');
          if (fxBars && fxBars.length > 0) {
            finalBars = convertBarsToUsd(fetched.bars, fxBars, 1);
            fxConverted = true;
            finalCurrency = 'USD';
          }
        }

        series[symbol] = finalBars;
        meta[symbol] = {
          currency: finalCurrency,
          originalCurrency: fetched.currency,
          exchange: fetched.exchange,
          fxConverted,
        };
      }

      if (Object.keys(series).length === 0) {
        res.status(502).json({
          error: 'Unable to fetch market data from Yahoo Finance for the requested symbols.',
          details: errors,
        });
        return;
      }

      const payload: MarketDataResponse = {
        series,
        meta,
        fetchedAt: new Date().toISOString(),
        frequency,
        missingSymbols,
        errors: Object.keys(errors).length > 0 ? errors : undefined,
      };

      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QuantFolio server listening on http://localhost:${PORT}`);
  });
}

startServer();
