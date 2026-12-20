import type { IndicatorKey, SignalEvent } from '../types/portfolio.ts';

export interface IndicatorSeriesBar {
  date: string;
  high: number;
  low: number;
  close: number;
  portfolioPct: number;
}

export interface IndicatorOutput {
  values: Array<number | null>;
  signalLine: Array<number | null>;
  signals: SignalEvent[];
}

function calcSma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (period < 1 || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) {
      sum -= values[i - period];
    }
    if (i >= period - 1) {
      out[i] = sum / period;
    }
  }
  return out;
}

function calcEma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (period < 1 || values.length < period) return out;
  const k = 2 / (period + 1);
  let seed = 0;
  for (let i = 0; i < period; i++) {
    seed += values[i];
  }
  let ema = seed / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function calcEmaNullable(values: Array<number | null>, period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  const firstValid = values.findIndex((v) => v !== null && Number.isFinite(v));
  if (firstValid === -1) return out;
  const validSlice: number[] = [];
  for (let i = firstValid; i < values.length; i++) {
    const v = values[i];
    validSlice.push(v !== null && Number.isFinite(v) ? v : validSlice[validSlice.length - 1] ?? 0);
  }
  const emaSlice = calcEma(validSlice, period);
  for (let i = 0; i < emaSlice.length; i++) {
    out[firstValid + i] = emaSlice[i];
  }
  return out;
}

function calcRsi(closes: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(closes.length).fill(null);
  if (closes.length <= period || period < 2) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += -diff;
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function calcAdx(
  highs: number[],
  lows: number[],
  closes: number[],
  period: number
): { adx: Array<number | null>; plusDi: Array<number | null>; minusDi: Array<number | null> } {
  const n = closes.length;
  const adx: Array<number | null> = new Array(n).fill(null);
  const plusDi: Array<number | null> = new Array(n).fill(null);
  const minusDi: Array<number | null> = new Array(n).fill(null);

  if (n < period * 2 + 1 || period < 2) {
    return { adx, plusDi, minusDi };
  }

  const tr: number[] = new Array(n).fill(0);
  const plusDm: number[] = new Array(n).fill(0);
  const minusDm: number[] = new Array(n).fill(0);

  for (let i = 1; i < n; i++) {
    const upMove = highs[i] - highs[i - 1];
    const downMove = lows[i - 1] - lows[i];
    plusDm[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDm[i] = downMove > upMove && downMove > 0 ? downMove : 0;
    tr[i] = Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i - 1]),
      Math.abs(lows[i] - closes[i - 1])
    );
  }

  let smTr = 0;
  let smPlusDm = 0;
  let smMinusDm = 0;
  for (let i = 1; i <= period; i++) {
    smTr += tr[i];
    smPlusDm += plusDm[i];
    smMinusDm += minusDm[i];
  }

  const dx: number[] = new Array(n).fill(0);
  for (let i = period; i < n; i++) {
    if (i > period) {
      smTr = smTr - smTr / period + tr[i];
      smPlusDm = smPlusDm - smPlusDm / period + plusDm[i];
      smMinusDm = smMinusDm - smMinusDm / period + minusDm[i];
    }
    const pDi = smTr > 0 ? (100 * smPlusDm) / smTr : 0;
    const mDi = smTr > 0 ? (100 * smMinusDm) / smTr : 0;
    plusDi[i] = pDi;
    minusDi[i] = mDi;
    const denom = pDi + mDi;
    dx[i] = denom > 0 ? (100 * Math.abs(pDi - mDi)) / denom : 0;
  }

  let dxSum = 0;
  for (let i = period; i < period * 2; i++) {
    dxSum += dx[i];
  }
  let prevAdx = dxSum / period;
  adx[period * 2 - 1] = prevAdx;

  for (let i = period * 2; i < n; i++) {
    prevAdx = (prevAdx * (period - 1) + dx[i]) / period;
    adx[i] = prevAdx;
  }

  return { adx, plusDi, minusDi };
}

function calcAtr(highs: number[], lows: number[], closes: number[], period: number): Array<number | null> {
  const n = closes.length;
  const atr: Array<number | null> = new Array(n).fill(null);
  if (n <= period || period < 1) return atr;

  const tr: number[] = new Array(n).fill(0);
  tr[0] = highs[0] - lows[0];
  for (let i = 1; i < n; i++) {
    tr[i] = Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i - 1]),
      Math.abs(lows[i] - closes[i - 1])
    );
  }

  let sum = 0;
  for (let i = 1; i <= period; i++) {
    sum += tr[i];
  }
  let curr = sum / period;
  atr[period] = curr;
  for (let i = period + 1; i < n; i++) {
    curr = (curr * (period - 1) + tr[i]) / period;
    atr[i] = curr;
  }
  return atr;
}

export function computeTechnicalIndicator(
  bars: IndicatorSeriesBar[],
  indicator: IndicatorKey,
  rawWindow: number
): IndicatorOutput {
  const n = bars.length;
  const window = Math.max(2, Math.min(200, Math.round(rawWindow)));
  const closes = bars.map((b) => b.close);
  const highs = bars.map((b) => b.high);
  const lows = bars.map((b) => b.low);
  const pcts = bars.map((b) => b.portfolioPct);

  let values: Array<number | null> = new Array(n).fill(null);
  let signalLine: Array<number | null> = new Array(n).fill(null);
  const signals: SignalEvent[] = [];

  if (n < 3) {
    return { values, signalLine, signals };
  }

  const pushSignal = (index: number, type: 'buy' | 'sell', reason: string, val: number) => {
    signals.push({
      date: bars[index].date,
      type,
      reason,
      indicatorValue: Number(val.toFixed(2)),
      portfolioPct: bars[index].portfolioPct,
    });
  };

  switch (indicator) {
    case 'SMA': {
      // Compute on cumulative % return so overlay aligns with primary return scale
      values = calcSma(pcts, window);
      for (let i = 1; i < n; i++) {
        const prevVal = values[i - 1];
        const currVal = values[i];
        if (prevVal === null || currVal === null) continue;
        if (pcts[i - 1] <= prevVal && pcts[i] > currVal) {
          pushSignal(i, 'buy', `Portfolio crossed above SMA(${window})`, currVal);
        } else if (pcts[i - 1] >= prevVal && pcts[i] < currVal) {
          pushSignal(i, 'sell', `Portfolio crossed below SMA(${window})`, currVal);
        }
      }
      break;
    }

    case 'EMA': {
      values = calcEma(pcts, window);
      for (let i = 1; i < n; i++) {
        const prevVal = values[i - 1];
        const currVal = values[i];
        if (prevVal === null || currVal === null) continue;
        if (pcts[i - 1] <= prevVal && pcts[i] > currVal) {
          pushSignal(i, 'buy', `Portfolio crossed above EMA(${window})`, currVal);
        } else if (pcts[i - 1] >= prevVal && pcts[i] < currVal) {
          pushSignal(i, 'sell', `Portfolio crossed below EMA(${window})`, currVal);
        }
      }
      break;
    }

    case 'ADX': {
      const { adx, plusDi, minusDi } = calcAdx(highs, lows, closes, window);
      values = adx;
      for (let i = 1; i < n; i++) {
        const prev = adx[i - 1];
        const curr = adx[i];
        const pDi = plusDi[i];
        const mDi = minusDi[i];
        if (prev === null || curr === null || pDi === null || mDi === null) continue;
        if (prev <= 25 && curr > 25) {
          if (pDi >= mDi) {
            pushSignal(i, 'buy', `ADX(${window}) broke above 25 (+DI dominant)`, curr);
          } else {
            pushSignal(i, 'sell', `ADX(${window}) broke above 25 (-DI dominant)`, curr);
          }
        }
      }
      break;
    }

    case 'MACD': {
      const fastPeriod = Math.max(2, Math.round(window * 0.85));
      const slowPeriod = Math.max(fastPeriod + 4, Math.round(window * 1.85));
      const fastEma = calcEma(closes, Math.min(12, fastPeriod) === 12 ? 12 : fastPeriod);
      const slowEma = calcEma(closes, slowPeriod === 26 ? 26 : slowPeriod);
      // Use standard TA-Lib 12/26/9 when window == 14, else scale proportionally
      const f = window === 14 ? 12 : fastPeriod;
      const s = window === 14 ? 26 : slowPeriod;
      const eFast = calcEma(closes, f);
      const eSlow = calcEma(closes, s);
      // Avoid unused var warning
      void fastEma;
      void slowEma;

      values = eFast.map((v, i) => (v !== null && eSlow[i] !== null ? v - (eSlow[i] as number) : null));
      signalLine = calcEmaNullable(values, 9);

      for (let i = 1; i < n; i++) {
        const pM = values[i - 1];
        const cM = values[i];
        const pS = signalLine[i - 1];
        const cS = signalLine[i];
        if (pM === null || cM === null || pS === null || cS === null) continue;
        if (pM <= pS && cM > cS) {
          pushSignal(i, 'buy', `MACD bullish crossover above Signal (${f}/${s}/9)`, cM);
        } else if (pM >= pS && cM < cS) {
          pushSignal(i, 'sell', `MACD bearish crossover below Signal (${f}/${s}/9)`, cM);
        }
      }
      break;
    }

    case 'RSI': {
      values = calcRsi(closes, window);
      for (let i = 1; i < n; i++) {
        const prev = values[i - 1];
        const curr = values[i];
        if (prev === null || curr === null) continue;
        if (prev <= 30 && curr > 30) {
          pushSignal(i, 'buy', `RSI(${window}) exited oversold (> 30)`, curr);
        } else if (prev >= 70 && curr < 70) {
          pushSignal(i, 'sell', `RSI(${window}) exited overbought (< 70)`, curr);
        }
      }
      break;
    }

    case 'ROC': {
      for (let i = window; i < n; i++) {
        const prevClose = closes[i - window];
        if (prevClose > 0) {
          values[i] = ((closes[i] - prevClose) / prevClose) * 100;
        }
      }
      for (let i = 1; i < n; i++) {
        const prev = values[i - 1];
        const curr = values[i];
        if (prev === null || curr === null) continue;
        if (prev <= 0 && curr > 0) {
          pushSignal(i, 'buy', `ROC(${window}) crossed above 0%`, curr);
        } else if (prev >= 0 && curr < 0) {
          pushSignal(i, 'sell', `ROC(${window}) crossed below 0%`, curr);
        }
      }
      break;
    }

    case 'PPO': {
      const f = window === 14 ? 12 : Math.max(2, Math.round(window * 0.85));
      const s = window === 14 ? 26 : Math.max(f + 4, Math.round(window * 1.85));
      const eFast = calcEma(closes, f);
      const eSlow = calcEma(closes, s);
      values = eFast.map((v, i) => {
        const slow = eSlow[i];
        if (v === null || slow === null || slow === 0) return null;
        return ((v - slow) / slow) * 100;
      });
      signalLine = calcEmaNullable(values, 9);
      for (let i = 1; i < n; i++) {
        const pM = values[i - 1];
        const cM = values[i];
        const pS = signalLine[i - 1];
        const cS = signalLine[i];
        if (pM === null || cM === null || pS === null || cS === null) continue;
        if (pM <= pS && cM > cS) {
          pushSignal(i, 'buy', `PPO(${f}/${s}) crossed above Signal`, cM);
        } else if (pM >= pS && cM < cS) {
          pushSignal(i, 'sell', `PPO(${f}/${s}) crossed below Signal`, cM);
        }
      }
      break;
    }

    case 'TRIX': {
      const ema1 = calcEma(closes, window);
      const ema2 = calcEmaNullable(ema1, window);
      const ema3 = calcEmaNullable(ema2, window);
      for (let i = 1; i < n; i++) {
        const prev = ema3[i - 1];
        const curr = ema3[i];
        if (prev !== null && curr !== null && prev !== 0) {
          values[i] = ((curr - prev) / prev) * 100;
        }
      }
      for (let i = 1; i < n; i++) {
        const prev = values[i - 1];
        const curr = values[i];
        if (prev === null || curr === null) continue;
        if (prev <= 0 && curr > 0) {
          pushSignal(i, 'buy', `TRIX(${window}) crossed above 0%`, curr);
        } else if (prev >= 0 && curr < 0) {
          pushSignal(i, 'sell', `TRIX(${window}) crossed below 0%`, curr);
        }
      }
      break;
    }

    case 'AROON': {
      for (let i = window; i < n; i++) {
        let maxVal = -Infinity;
        let maxIdx = i;
        let minVal = Infinity;
        let minIdx = i;
        for (let j = i - window; j <= i; j++) {
          if (highs[j] >= maxVal) {
            maxVal = highs[j];
            maxIdx = j;
          }
          if (lows[j] <= minVal) {
            minVal = lows[j];
            minIdx = j;
          }
        }
        const aroonUp = ((window - (i - maxIdx)) / window) * 100;
        const aroonDown = ((window - (i - minIdx)) / window) * 100;
        values[i] = aroonUp - aroonDown;
      }
      for (let i = 1; i < n; i++) {
        const prev = values[i - 1];
        const curr = values[i];
        if (prev === null || curr === null) continue;
        if (prev <= 50 && curr > 50) {
          pushSignal(i, 'buy', `Aroon Oscillator(${window}) crossed above +50`, curr);
        } else if (prev >= -50 && curr < -50) {
          pushSignal(i, 'sell', `Aroon Oscillator(${window}) crossed below -50`, curr);
        }
      }
      break;
    }

    case 'Chandelier': {
      // Chandelier Exit Long = Highest High(window) - 3 * ATR(window), expressed in cumulative % return space
      const atr = calcAtr(highs, lows, closes, window);
      const baseClose = closes[0] || 1;
      for (let i = window; i < n; i++) {
        const currAtr = atr[i];
        if (currAtr === null) continue;
        let highestHigh = -Infinity;
        for (let j = i - window + 1; j <= i; j++) {
          if (highs[j] > highestHigh) highestHigh = highs[j];
        }
        const exitPrice = highestHigh - 3 * currAtr;
        values[i] = ((exitPrice - baseClose) / baseClose) * 100;
      }
      for (let i = 1; i < n; i++) {
        const prev = values[i - 1];
        const curr = values[i];
        if (prev === null || curr === null) continue;
        if (pcts[i - 1] <= prev && pcts[i] > curr) {
          pushSignal(i, 'buy', `Portfolio reclaimed Chandelier Exit(${window})`, curr);
        } else if (pcts[i - 1] >= prev && pcts[i] < curr) {
          pushSignal(i, 'sell', `Portfolio broke below Chandelier Exit(${window})`, curr);
        }
      }
      break;
    }

    case 'STOCH': {
      const fastKPeriod = Math.max(3, Math.min(window, 30));
      const fastK: Array<number | null> = new Array(n).fill(null);
      for (let i = fastKPeriod - 1; i < n; i++) {
        let highest = -Infinity;
        let lowest = Infinity;
        for (let j = i - fastKPeriod + 1; j <= i; j++) {
          if (highs[j] > highest) highest = highs[j];
          if (lows[j] < lowest) lowest = lows[j];
        }
        const range = highest - lowest;
        fastK[i] = range > 0 ? ((closes[i] - lowest) / range) * 100 : 50;
      }
      // Slow %K = 3-period SMA of Fast %K; Slow %D = 3-period SMA of Slow %K
      const slowK: Array<number | null> = new Array(n).fill(null);
      for (let i = 2; i < n; i++) {
        const a = fastK[i - 2];
        const b = fastK[i - 1];
        const c = fastK[i];
        if (a !== null && b !== null && c !== null) {
          slowK[i] = (a + b + c) / 3;
        }
      }
      const slowD: Array<number | null> = new Array(n).fill(null);
      for (let i = 2; i < n; i++) {
        const a = slowK[i - 2];
        const b = slowK[i - 1];
        const c = slowK[i];
        if (a !== null && b !== null && c !== null) {
          slowD[i] = (a + b + c) / 3;
        }
      }
      values = slowK;
      signalLine = slowD;

      for (let i = 1; i < n; i++) {
        const prev = slowK[i - 1];
        const curr = slowK[i];
        if (prev === null || curr === null) continue;
        if (prev <= 20 && curr > 20) {
          pushSignal(i, 'buy', `Stochastic %K(${fastKPeriod}) exited oversold (> 20)`, curr);
        } else if (prev >= 80 && curr < 80) {
          pushSignal(i, 'sell', `Stochastic %K(${fastKPeriod}) exited overbought (< 80)`, curr);
        }
      }
      break;
    }
  }

  return {
    values: values.map((v) => (v !== null && Number.isFinite(v) ? Number(v.toFixed(3)) : null)),
    signalLine: signalLine.map((v) => (v !== null && Number.isFinite(v) ? Number(v.toFixed(3)) : null)),
    signals,
  };
}
