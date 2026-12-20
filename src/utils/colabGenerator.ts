import { PRESETS } from '../data/etfCatalog.ts';
import {
  resolveMappingForUs,
  US_TO_EQT_MAPPINGS,
} from '../data/usToEqtMap.ts';
import type {
  Frequency,
  IndicatorKey,
  PortfolioSide,
  PresetKey,
  UsToEqtMapping,
} from '../types/portfolio.ts';
import type { PlotToggles } from '../components/PortfolioCharts.tsx';

export interface ColabCodeParams {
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
  toggles: PlotToggles;
  labSide: PortfolioSide;
  includeFull72Map: boolean;
  mappings?: UsToEqtMapping[];
}

export interface NotebookCell {
  id: string;
  title: string;
  cellType: 'markdown' | 'code';
  source: string;
}

function pyStr(val: string): string {
  return JSON.stringify(val);
}

function pyBool(val: boolean): string {
  return val ? 'True' : 'False';
}

export function buildColabCells(params: ColabCodeParams): NotebookCell[] {
  const {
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
    includeFull72Map,
    mappings = US_TO_EQT_MAPPINGS,
  } = params;

  const activeRows = selectedEtfs.map((usSym) => {
    const m = resolveMappingForUs(usSym, eqtOverrides, mappings);
    return {
      usSymbol: usSym,
      usYahoo: m?.usYahooSymbol ?? usSym,
      eqtSymbol: m?.eqtSymbol ?? usSym,
      eqtYahoo: m?.eqtYahooSymbol ?? `${usSym}.L`,
      weightPct: allocations[usSym] ?? 0,
      isin: m?.isin ?? '',
      ocfPct: m?.ocfPct ?? 0,
      assetClass: m?.assetClass ?? 'ETF',
      name: m?.name ?? usSym,
    };
  });

  const allocationsBlock = activeRows
    .map((r) => `    ${pyStr(r.usSymbol)}: ${r.weightPct},`)
    .join('\n');

  const activePairsBlock = activeRows
    .map(
      (r) =>
        `    ${pyStr(r.usSymbol)}: {"us_yahoo": ${pyStr(r.usYahoo)}, "eqt": ${pyStr(
          r.eqtSymbol
        )}, "eqt_yahoo": ${pyStr(r.eqtYahoo)}, "isin": ${pyStr(
          r.isin
        )}, "ocf_pct": ${r.ocfPct.toFixed(2)}, "asset_class": ${pyStr(r.assetClass)}},`
    )
    .join('\n');

  const fullMapBlock = includeFull72Map
    ? `\n# Complete ${mappings.length}-row US-to-EQT (UCITS) mapping catalog\nMAP_US_TO_EQT = [\n${mappings.map(
        (m) =>
          `    {"no": ${m.no}, "us": ${pyStr(m.usSymbol)}, "eqt": ${pyStr(
            m.eqtSymbol
          )}, "us_yahoo": ${pyStr(m.usYahooSymbol)}, "eqt_yahoo": ${pyStr(
            m.eqtYahooSymbol
          )}, "isin": ${pyStr(m.isin)}, "ocf_pct": ${m.ocfPct.toFixed(
            2
          )}, "asset_class": ${pyStr(m.assetClass)}},`
      ).join('\n')}\n]\n`
    : '';

  const pairSummary = activeRows
    .map((r) => `${r.usSymbol}→${r.eqtSymbol} (${r.weightPct}%)`)
    .join(', ');

  const cells: NotebookCell[] = [
    {
      id: 'intro',
      title: 'Overview',
      cellType: 'markdown',
      source: [
        '# QuantFolio — US vs EQT (UCITS) Portfolio Comparison',
        '',
        `Generated from QuantFolio with all active dashboard parameters synchronized:`,
        `- **Preset**: ${PRESETS[preset].label} | **Pairs**: ${pairSummary}`,
        `- **Date Range**: ${startDate} to ${endDate} (${frequency} bars)`,
        `- **Rebalancing**: Every ${rebalancePeriodMonths} months or ±${rebalanceThreshold.toFixed(2)}% weight drift`,
        `- **Benchmark**: ${benchmark} | **Indicator**: ${indicator}(${indicatorWindow}) | **Rolling Window**: ${rollingWindowMonths} months`,
      ].join('\n'),
    },
    {
      id: 'setup',
      title: '1. Install & Import Libraries',
      cellType: 'code',
      source: [
        '# Run in Google Colab (uncomment if running in a fresh runtime):',
        '# !pip install -q yfinance pandas numpy matplotlib',
        '',
        'import warnings',
        'warnings.filterwarnings("ignore")',
        '',
        'import numpy as np',
        'import pandas as pd',
        'import yfinance as yf',
        'import matplotlib.pyplot as plt',
        'import matplotlib.dates as mdates',
        'try:',
        '    from IPython.display import display',
        'except ImportError:',
        '    display = print',
        '',
        'pd.set_option("display.max_columns", 20)',
        'pd.set_option("display.width", 140)',
      ].join('\n'),
    },
    {
      id: 'params',
      title: '2. Portfolio & Analysis Parameters',
      cellType: 'code',
      source: [
        '# @title Portfolio & Analysis Parameters { run: "auto" }',
        `START_DATE = ${pyStr(startDate)}  # @param {type:"date"}`,
        `END_DATE = ${pyStr(endDate)}  # @param {type:"date"}`,
        `FREQUENCY = ${pyStr(frequency)}  # @param ["daily", "weekly", "monthly"]`,
        `PRESET = ${pyStr(preset)}  # @param ["aggressive", "moderate", "conservative", "custom"]`,
        `BENCHMARK_SYMBOL = ${pyStr(benchmark)}  # @param {type:"string"}`,
        '',
        '# Portfolio capital & risk-free assumptions',
        'INITIAL_CAPITAL = 10000.0',
        'RISK_FREE_RATE_ANNUAL = 0.04',
        '',
        '# Rebalancing & rolling window parameters',
        `REBALANCE_THRESHOLD_PCT = ${rebalanceThreshold.toFixed(2)}  # @param {type:"slider", min:0.01, max:5.0, step:0.01}`,
        `REBALANCE_PERIOD_MONTHS = ${rebalancePeriodMonths}  # @param {type:"slider", min:2, max:12, step:1}`,
        `ROLLING_WINDOW_MONTHS = ${rollingWindowMonths}  # @param {type:"slider", min:2, max:12, step:1}`,
        '',
        '# Technical indicator parameters (Portfolio Lab)',
        `INDICATOR = ${pyStr(indicator)}  # @param ["SMA", "EMA", "ADX", "MACD", "RSI", "ROC", "PPO", "TRIX", "AROON", "Chandelier", "STOCH"]`,
        `INDICATOR_WINDOW = ${indicatorWindow}  # @param {type:"slider", min:2, max:200, step:1}`,
        `PRIMARY_LAB_SIDE = ${pyStr(labSide)}  # @param ["us", "eqt"]`,
        '',
        '# Plot toggles',
        'PLOT_TOGGLES = {',
        `    "individual_etfs": ${pyBool(toggles.individualEtfs)},`,
        `    "benchmark": ${pyBool(toggles.benchmark)},`,
        `    "indicator": ${pyBool(toggles.indicator)},`,
        `    "signals": ${pyBool(toggles.signals)},`,
        `    "drawdown": ${pyBool(toggles.drawdown)},`,
        `    "rolling": ${pyBool(toggles.rolling)},`,
        '}',
        '',
        '# Target US portfolio allocations (must sum to 100)',
        'US_ALLOCATIONS = {',
        allocationsBlock,
        '}',
        '',
        '# Active US -> EQT (UCITS) pairs with verified Yahoo Finance tickers, ISIN, and OCF%',
        'ACTIVE_US_TO_EQT_PAIRS = {',
        activePairsBlock,
        '}',
        fullMapBlock.trimEnd(),
      ]
        .filter((line, idx, arr) => !(line === '' && idx === arr.length - 1))
        .join('\n'),
    },
    {
      id: 'market_data',
      title: '3. Fetch Live Yahoo Finance Data & USD FX Normalization',
      cellType: 'code',
      source: [
        'FREQ_TO_INTERVAL = {"daily": "1d", "weekly": "1wk", "monthly": "1mo"}',
        'INTERVAL = FREQ_TO_INTERVAL[FREQUENCY]',
        '',
        'def fetch_ohlc_usd(symbol: str, start: str, end: str, interval: str, fx_cache: dict) -> tuple[pd.DataFrame, dict]:',
        '    """Download adjusted OHLC bars from Yahoo Finance and convert GBP/GBp/EUR quotes to USD."""',
        '    ticker = yf.Ticker(symbol)',
        '    df = ticker.history(start=start, end=end, interval=interval, auto_adjust=True)',
        '    if df.empty:',
        '        raise ValueError(f"No historical price bars returned for {symbol}")',
        '    df = df[["Open", "High", "Low", "Close", "Volume"]].copy()',
        '    df.index = pd.to_datetime(df.index).tz_localize(None).normalize()',
        '    df = df[~df.index.duplicated(keep="last")].sort_index()',
        '',
        '    currency = "USD"',
        '    try:',
        '        currency = ticker.fast_info.get("currency") or ticker.info.get("currency") or "USD"',
        '    except Exception:',
        '        pass',
        '',
        '    fx_converted = False',
        '    if currency in ("GBP", "GBp", "EUR"):',
        '        fx_pair = "GBPUSD=X" if currency in ("GBP", "GBp") else "EURUSD=X"',
        '        if fx_pair not in fx_cache:',
        '            fx_df = yf.Ticker(fx_pair).history(start=start, end=end, interval=interval, auto_adjust=True)',
        '            fx_df.index = pd.to_datetime(fx_df.index).tz_localize(None).normalize()',
        '            fx_cache[fx_pair] = fx_df["Close"].dropna()',
        '        fx_series = fx_cache[fx_pair].reindex(df.index, method="ffill").bfill()',
        '        scale = 0.01 if currency == "GBp" else 1.0',
        '        for col in ["Open", "High", "Low", "Close"]:',
        '            df[col] = df[col] * scale * fx_series',
        '        fx_converted = True',
        '',
        '    meta = {"original_currency": currency, "currency": "USD" if fx_converted else currency, "fx_converted": fx_converted}',
        '    return df.dropna(subset=["Close"]), meta',
        '',
        '# Collect all US, EQT, and Benchmark Yahoo Finance tickers',
        'symbols_needed = {BENCHMARK_SYMBOL}',
        'for us_sym, weight in US_ALLOCATIONS.items():',
        '    if weight > 0:',
        '        pair = ACTIVE_US_TO_EQT_PAIRS[us_sym]',
        '        symbols_needed.add(pair["us_yahoo"])',
        '        symbols_needed.add(pair["eqt_yahoo"])',
        '',
        'fx_cache = {}',
        'series_by_symbol = {}',
        'meta_by_symbol = {}',
        'for sym in sorted(symbols_needed):',
        '    try:',
        '        series_by_symbol[sym], meta_by_symbol[sym] = fetch_ohlc_usd(sym, START_DATE, END_DATE, INTERVAL, fx_cache)',
        '        print(f"Loaded {sym:10s} | {len(series_by_symbol[sym]):4d} bars | {meta_by_symbol[sym]}")',
        '    except Exception as exc:',
        '        print(f"WARNING: Could not fetch {sym}: {exc}")',
      ].join('\n'),
    },
    {
      id: 'engine',
      title: '4. Rebalancing Backtest, Technical Indicators & Risk Engine',
      cellType: 'code',
      source: [
        'def periods_per_year(freq: str) -> int:',
        '    return 252 if freq == "daily" else (52 if freq == "weekly" else 12)',
        '',
        'def months_to_periods(months: int, freq: str) -> int:',
        '    if freq == "daily": return max(2, round(months * 21))',
        '    if freq == "weekly": return max(2, round(months * 52 / 12))',
        '    return max(2, round(months))',
        '',
        'def backtest_portfolio(series_map: dict, yahoo_weights: dict, common_dates: pd.DatetimeIndex,',
        '                       rebal_thresh_pct: float, rebal_period_months: int) -> dict:',
        '    """Simulate buy-and-hold with drift-threshold and scheduled-period rebalancing."""',
        '    active = [s for s, w in yahoo_weights.items() if w > 0 and s in series_map]',
        '    total_w = sum(yahoo_weights[s] for s in active)',
        '    target_w = {s: yahoo_weights[s] / total_w for s in active}',
        '',
        '    shares = {s: (INITIAL_CAPITAL * target_w[s]) / series_map[s].loc[common_dates[0], "Close"] for s in active}',
        '    nav, highs, lows, rebal_dates = [], [], [], []',
        '    last_rebal = common_dates[0]',
        '    thresh_frac = rebal_thresh_pct / 100.0',
        '',
        '    for i, dt in enumerate(common_dates):',
        '        vals = {s: shares[s] * series_map[s].loc[dt, "Close"] for s in active}',
        '        total_nav = sum(vals.values())',
        '        total_high = sum(shares[s] * series_map[s].loc[dt, "High"] for s in active)',
        '        total_low = sum(shares[s] * series_map[s].loc[dt, "Low"] for s in active)',
        '        nav.append(total_nav)',
        '        highs.append(max(total_high, total_nav))',
        '        lows.append(min(total_low, total_nav))',
        '',
        '        if i > 0 and len(active) > 1 and total_nav > 0:',
        '            max_drift = max(abs((vals[s] / total_nav) - target_w[s]) for s in active)',
        '            elapsed_months = (dt - last_rebal).days / 30.4375',
        '            if elapsed_months >= rebal_period_months or max_drift >= thresh_frac:',
        '                for s in active:',
        '                    shares[s] = (total_nav * target_w[s]) / series_map[s].loc[dt, "Close"]',
        '                last_rebal = dt',
        '                rebal_dates.append(dt)',
        '',
        '    df = pd.DataFrame({"value": nav, "high": highs, "low": lows}, index=common_dates)',
        '    df["pct"] = (df["value"] / INITIAL_CAPITAL - 1.0) * 100.0',
        '    df["ret"] = df["value"].pct_change()',
        '    df["drawdown_pct"] = (df["value"] / df["value"].cummax() - 1.0) * 100.0',
        '    return {"df": df, "rebal_dates": rebal_dates}',
        '',
        'def compute_indicator(df: pd.DataFrame, name: str, window: int) -> pd.DataFrame:',
        '    """Compute selected technical indicator and Buy/Sell crossover signals."""',
        '    close = df["value"]',
        '    high = df["high"]',
        '    low = df["low"]',
        '    pct = df["pct"]',
        '    out = pd.DataFrame(index=df.index)',
        '    out["indicator"] = np.nan',
        '    out["signal_line"] = np.nan',
        '    out["signal"] = None',
        '',
        '    if name == "SMA":',
        '        out["indicator"] = pct.rolling(window).mean()',
        '        cross_up = (pct > out["indicator"]) & (pct.shift(1) <= out["indicator"].shift(1))',
        '        cross_dn = (pct < out["indicator"]) & (pct.shift(1) >= out["indicator"].shift(1))',
        '    elif name == "EMA":',
        '        out["indicator"] = pct.ewm(span=window, adjust=False).mean()',
        '        cross_up = (pct > out["indicator"]) & (pct.shift(1) <= out["indicator"].shift(1))',
        '        cross_dn = (pct < out["indicator"]) & (pct.shift(1) >= out["indicator"].shift(1))',
        '    elif name == "RSI":',
        '        delta = close.diff()',
        '        gain = delta.clip(lower=0).ewm(alpha=1 / window, adjust=False).mean()',
        '        loss = (-delta.clip(upper=0)).ewm(alpha=1 / window, adjust=False).mean()',
        '        rs = gain / loss.replace(0, np.nan)',
        '        out["indicator"] = 100 - (100 / (1 + rs))',
        '        cross_up = (out["indicator"] > 30) & (out["indicator"].shift(1) <= 30)',
        '        cross_dn = (out["indicator"] < 70) & (out["indicator"].shift(1) >= 70)',
        '    elif name == "MACD":',
        '        fast = max(2, round(window * 12 / 14))',
        '        slow = max(fast + 2, round(window * 26 / 14))',
        '        macd = close.ewm(span=fast, adjust=False).mean() - close.ewm(span=slow, adjust=False).mean()',
        '        sig = macd.ewm(span=9, adjust=False).mean()',
        '        out["indicator"], out["signal_line"] = macd, sig',
        '        cross_up = (macd > sig) & (macd.shift(1) <= sig.shift(1))',
        '        cross_dn = (macd < sig) & (macd.shift(1) >= sig.shift(1))',
        '    elif name == "PPO":',
        '        fast = max(2, round(window * 12 / 14))',
        '        slow = max(fast + 2, round(window * 26 / 14))',
        '        ema_s = close.ewm(span=slow, adjust=False).mean()',
        '        ppo = ((close.ewm(span=fast, adjust=False).mean() - ema_s) / ema_s) * 100.0',
        '        sig = ppo.ewm(span=9, adjust=False).mean()',
        '        out["indicator"], out["signal_line"] = ppo, sig',
        '        cross_up = (ppo > sig) & (ppo.shift(1) <= sig.shift(1))',
        '        cross_dn = (ppo < sig) & (ppo.shift(1) >= sig.shift(1))',
        '    elif name == "ROC":',
        '        out["indicator"] = close.pct_change(window) * 100.0',
        '        cross_up = (out["indicator"] > 0) & (out["indicator"].shift(1) <= 0)',
        '        cross_dn = (out["indicator"] < 0) & (out["indicator"].shift(1) >= 0)',
        '    elif name == "TRIX":',
        '        e1 = close.ewm(span=window, adjust=False).mean()',
        '        e2 = e1.ewm(span=window, adjust=False).mean()',
        '        e3 = e2.ewm(span=window, adjust=False).mean()',
        '        out["indicator"] = e3.pct_change() * 100.0',
        '        cross_up = (out["indicator"] > 0) & (out["indicator"].shift(1) <= 0)',
        '        cross_dn = (out["indicator"] < 0) & (out["indicator"].shift(1) >= 0)',
        '    elif name == "STOCH":',
        '        low_n = low.rolling(window).min()',
        '        high_n = high.rolling(window).max()',
        '        k = ((close - low_n) / (high_n - low_n).replace(0, np.nan)) * 100.0',
        '        out["indicator"] = k',
        '        out["signal_line"] = k.rolling(3).mean()',
        '        cross_up = (k > 20) & (k.shift(1) <= 20)',
        '        cross_dn = (k < 80) & (k.shift(1) >= 80)',
        '    elif name == "AROON":',
        '        up = high.rolling(window + 1).apply(lambda x: 100.0 * np.argmax(x) / window, raw=True)',
        '        dn = low.rolling(window + 1).apply(lambda x: 100.0 * np.argmin(x) / window, raw=True)',
        '        out["indicator"] = up - dn',
        '        cross_up = (out["indicator"] > 50) & (out["indicator"].shift(1) <= 50)',
        '        cross_dn = (out["indicator"] < -50) & (out["indicator"].shift(1) >= -50)',
        '    elif name == "ADX":',
        '        tr = pd.concat([high - low, (high - close.shift(1)).abs(), (low - close.shift(1)).abs()], axis=1).max(axis=1)',
        '        up_move = high.diff()',
        '        dn_move = -low.diff()',
        '        plus_dm = np.where((up_move > dn_move) & (up_move > 0), up_move, 0.0)',
        '        minus_dm = np.where((dn_move > up_move) & (dn_move > 0), dn_move, 0.0)',
        '        atr = tr.ewm(alpha=1 / window, adjust=False).mean()',
        '        pdi = 100 * pd.Series(plus_dm, index=df.index).ewm(alpha=1 / window, adjust=False).mean() / atr',
        '        mdi = 100 * pd.Series(minus_dm, index=df.index).ewm(alpha=1 / window, adjust=False).mean() / atr',
        '        dx = (100 * (pdi - mdi).abs() / (pdi + mdi).replace(0, np.nan))',
        '        out["indicator"] = dx.ewm(alpha=1 / window, adjust=False).mean()',
        '        cross_up = (out["indicator"] > 25) & (out["indicator"].shift(1) <= 25) & (close > close.shift(1))',
        '        cross_dn = (out["indicator"] < 25) & (out["indicator"].shift(1) >= 25)',
        '    else:  # Chandelier Exit',
        '        tr = pd.concat([high - low, (high - close.shift(1)).abs(), (low - close.shift(1)).abs()], axis=1).max(axis=1)',
        '        atr = tr.rolling(window).mean()',
        '        ce_val = high.rolling(window).max() - 3.0 * atr',
        '        out["indicator"] = (ce_val / INITIAL_CAPITAL - 1.0) * 100.0',
        '        cross_up = (pct > out["indicator"]) & (pct.shift(1) <= out["indicator"].shift(1))',
        '        cross_dn = (pct < out["indicator"]) & (pct.shift(1) >= out["indicator"].shift(1))',
        '',
        '    out.loc[cross_up.fillna(False), "signal"] = "buy"',
        '    out.loc[cross_dn.fillna(False), "signal"] = "sell"',
        '    return out',
        '',
        'def compute_risk_metrics(values: pd.Series, freq: str, rebal_count: int, bench_rets: pd.Series | None = None) -> dict:',
        '    ppy = periods_per_year(freq)',
        '    rf_per_period = RISK_FREE_RATE_ANNUAL / ppy',
        '    rets = values.pct_change().dropna()',
        '    total_ret_pct = (values.iloc[-1] / values.iloc[0] - 1.0) * 100.0',
        '    years = max(1 / 365.25, (values.index[-1] - values.index[0]).days / 365.25)',
        '    cagr_pct = ((values.iloc[-1] / values.iloc[0]) ** (1.0 / years) - 1.0) * 100.0',
        '    vol_ann_pct = rets.std(ddof=1) * np.sqrt(ppy) * 100.0',
        '    excess = rets - rf_per_period',
        '    sharpe = (excess.mean() / rets.std(ddof=1)) * np.sqrt(ppy) if rets.std(ddof=1) > 0 else 0.0',
        '    downside = np.sqrt(np.mean(np.minimum(rets - rf_per_period, 0.0) ** 2))',
        '    sortino = (excess.mean() / downside) * np.sqrt(ppy) if downside > 0 else 0.0',
        '    var_95 = np.percentile(rets, 5) * 100.0',
        '    cvar_95 = rets[rets <= np.percentile(rets, 5)].mean() * 100.0',
        '    max_dd_pct = ((values / values.cummax() - 1.0).min()) * 100.0',
        '    calmar = cagr_pct / abs(max_dd_pct) if max_dd_pct < 0 else 0.0',
        '    beta, alpha_pct, corr = np.nan, np.nan, np.nan',
        '    if bench_rets is not None and len(bench_rets) == len(rets) and len(rets) >= 3:',
        '        cov = np.cov(rets, bench_rets, ddof=1)[0, 1]',
        '        var_b = np.var(bench_rets, ddof=1)',
        '        if var_b > 0:',
        '            beta = cov / var_b',
        '            alpha_pct = (rets.mean() - rf_per_period - beta * (bench_rets.mean() - rf_per_period)) * ppy * 100.0',
        '        corr = np.corrcoef(rets, bench_rets)[0, 1]',
        '    return {',
        '        "Total Return (%)": round(total_ret_pct, 2),',
        '        "CAGR (%)": round(cagr_pct, 2),',
        '        "Annualized Volatility (%)": round(vol_ann_pct, 2),',
        '        "Sharpe Ratio": round(sharpe, 2),',
        '        "Sortino Ratio": round(sortino, 2),',
        '        "Max Drawdown (%)": round(max_dd_pct, 2),',
        '        "Calmar Ratio": round(calmar, 2),',
        '        "VaR 95% (%)": round(var_95, 2),',
        '        "CVaR 95% (%)": round(cvar_95, 2),',
        '        "Beta vs Benchmark": round(beta, 2) if pd.notna(beta) else None,',
        '        "Annualized Alpha (%)": round(alpha_pct, 2) if pd.notna(alpha_pct) else None,',
        '        "Correlation vs Benchmark": round(corr, 3) if pd.notna(corr) else None,',
        '        "Rebalance Events": rebal_count,',
        '    }',
      ].join('\n'),
    },
    {
      id: 'run_comparison',
      title: '5. Run Aligned US vs EQT Backtest & Summary Tables',
      cellType: 'code',
      source: [
        '# Build US and mirrored EQT weight maps (aggregating weights if two US ETFs map to one EQT)',
        'us_yahoo_weights, eqt_yahoo_weights = {}, {}',
        'active_pairs = []',
        'for us_sym, w in US_ALLOCATIONS.items():',
        '    if w <= 0:',
        '        continue',
        '    pair = ACTIVE_US_TO_EQT_PAIRS[us_sym]',
        '    us_y, eqt_y = pair["us_yahoo"], pair["eqt_yahoo"]',
        '    if us_y in series_by_symbol and eqt_y in series_by_symbol:',
        '        us_yahoo_weights[us_y] = us_yahoo_weights.get(us_y, 0.0) + w',
        '        eqt_yahoo_weights[eqt_y] = eqt_yahoo_weights.get(eqt_y, 0.0) + w',
        '        active_pairs.append({**pair, "us": us_sym, "weight": w})',
        '',
        '# Intersect exact common trading dates across all US and EQT legs',
        'all_legs = list(set(us_yahoo_weights.keys()) | set(eqt_yahoo_weights.keys()))',
        'common_dates = series_by_symbol[all_legs[0]].index',
        'for leg in all_legs[1:]:',
        '    common_dates = common_dates.intersection(series_by_symbol[leg].index)',
        'common_dates = common_dates.sort_values()',
        'print(f"Aligned window: {common_dates[0].date()} to {common_dates[-1].date()} ({len(common_dates)} common sessions)")',
        '',
        '# Run identical rebalancing backtests on US and EQT portfolios',
        'us_bt = backtest_portfolio(series_by_symbol, us_yahoo_weights, common_dates, REBALANCE_THRESHOLD_PCT, REBALANCE_PERIOD_MONTHS)',
        'eqt_bt = backtest_portfolio(series_by_symbol, eqt_yahoo_weights, common_dates, REBALANCE_THRESHOLD_PCT, REBALANCE_PERIOD_MONTHS)',
        'us_df, eqt_df = us_bt["df"], eqt_bt["df"]',
        '',
        '# Align Benchmark onto common_dates',
        'bench_series = None',
        'if BENCHMARK_SYMBOL in series_by_symbol:',
        '    bench_close = series_by_symbol[BENCHMARK_SYMBOL]["Close"].reindex(common_dates, method="ffill").bfill()',
        '    bench_series = (bench_close / bench_close.iloc[0]) * INITIAL_CAPITAL',
        '',
        'bench_rets = bench_series.pct_change().dropna() if bench_series is not None else None',
        'us_risk = compute_risk_metrics(us_df["value"], FREQUENCY, len(us_bt["rebal_dates"]), bench_rets)',
        'eqt_risk = compute_risk_metrics(eqt_df["value"], FREQUENCY, len(eqt_bt["rebal_dates"]), bench_rets)',
        'bench_risk = compute_risk_metrics(bench_series, FREQUENCY, 0, None) if bench_series is not None else {}',
        '',
        '# Head-to-head tracking statistics',
        'ppy = periods_per_year(FREQUENCY)',
        'r_us = us_df["ret"].dropna()',
        'r_eqt = eqt_df["ret"].dropna()',
        'active_diff = r_eqt - r_us',
        'tracking_error_pct = active_diff.std(ddof=1) * np.sqrt(ppy) * 100.0',
        'corr_us_eqt = np.corrcoef(r_us, r_eqt)[0, 1]',
        'cum_spread_pct = eqt_risk["Total Return (%)"] - us_risk["Total Return (%)"]',
        'ann_track_diff = eqt_risk["CAGR (%)"] - us_risk["CAGR (%)"]',
        'weighted_eqt_ocf = sum(p["weight"] * p["ocf_pct"] for p in active_pairs) / sum(p["weight"] for p in active_pairs)',
        '',
        'comparison_matrix = pd.DataFrame({"US Portfolio": us_risk, "EQT Portfolio": eqt_risk, f"Benchmark ({BENCHMARK_SYMBOL})": bench_risk})',
        'comparison_matrix["Delta (EQT - US)"] = comparison_matrix["EQT Portfolio"] - comparison_matrix["US Portfolio"]',
        'print("\\n=== US vs EQT Risk & Performance Matrix ===")',
        'display(comparison_matrix)',
        'print(f"\\nCumulative Spread (EQT - US): {cum_spread_pct:+.2f}% | Tracking Error: {tracking_error_pct:.2f}% | Corr: {corr_us_eqt:.3f} (R²={corr_us_eqt**2*100:.1f}%) | Weighted EQT OCF: {weighted_eqt_ocf:.2f}%")',
        '',
        '# Per-pair breakdown table',
        'pair_rows = []',
        'for p in active_pairs:',
        '    u_px = series_by_symbol[p["us_yahoo"]].loc[common_dates, "Close"]',
        '    e_px = series_by_symbol[p["eqt_yahoo"]].loc[common_dates, "Close"]',
        '    u_r, e_r = u_px.pct_change().dropna(), e_px.pct_change().dropna()',
        '    u_ret = (u_px.iloc[-1] / u_px.iloc[0] - 1.0) * 100.0',
        '    e_ret = (e_px.iloc[-1] / e_px.iloc[0] - 1.0) * 100.0',
        '    pair_rows.append({',
        '        "US": p["us"], "EQT": p["eqt"], "ISIN": p["isin"], "Weight (%)": p["weight"],',
        '        "EQT OCF (%)": p["ocf_pct"], "US Ret (%)": round(u_ret, 2), "EQT Ret (%)": round(e_ret, 2),',
        '        "Spread (%)": round(e_ret - u_ret, 2),',
        '        "Track Err (%)": round((e_r - u_r).std(ddof=1) * np.sqrt(ppy) * 100.0, 2),',
        '        "Corr (r)": round(np.corrcoef(u_r, e_r)[0, 1], 3),',
        '    })',
        'pair_summary_df = pd.DataFrame(pair_rows)',
        'print("\\n=== Mapped Pair Breakdown ===")',
        'display(pair_summary_df)',
      ].join('\n'),
    },
    {
      id: 'charts',
      title: '6. Synchronized US vs EQT Charts & Technical Overlay',
      cellType: 'code',
      source: [
        'roll_n = min(max(2, months_to_periods(ROLLING_WINDOW_MONTHS, FREQUENCY)), max(2, len(common_dates) - 1))',
        'spread_pct = eqt_df["pct"] - us_df["pct"]',
        'rolling_te = (eqt_df["ret"] - us_df["ret"]).rolling(roll_n).std(ddof=1) * np.sqrt(ppy) * 100.0',
        'lab_df = us_df if PRIMARY_LAB_SIDE == "us" else eqt_df',
        'ind_df = compute_indicator(lab_df, INDICATOR, INDICATOR_WINDOW)',
        '',
        'fig, axes = plt.subplots(3, 1, figsize=(13, 11), sharex=True, gridspec_kw={"height_ratios": [2.2, 1.1, 1.0]})',
        'plt.subplots_adjust(hspace=0.18)',
        '',
        '# Panel 1: US vs EQT Performance (+ optional Benchmark, Indicator & Signals)',
        'ax1 = axes[0]',
        'ax1.plot(common_dates, us_df["pct"], label="US Portfolio", color="#1d4ed8", linewidth=2.0)',
        'ax1.plot(common_dates, eqt_df["pct"], label="EQT Portfolio (UCITS)", color="#0f766e", linewidth=2.0)',
        'if PLOT_TOGGLES["benchmark"] and bench_series is not None:',
        '    bench_pct = (bench_series / INITIAL_CAPITAL - 1.0) * 100.0',
        '    ax1.plot(common_dates, bench_pct, label=f"Benchmark ({BENCHMARK_SYMBOL})", color="#64748b", linestyle="--", linewidth=1.4)',
        'if PLOT_TOGGLES["indicator"]:',
        '    ax1_r = ax1.twinx()',
        '    ax1_r.plot(common_dates, ind_df["indicator"], label=f"{INDICATOR}({INDICATOR_WINDOW})", color="#d97706", linewidth=1.3, alpha=0.85)',
        '    ax1_r.set_ylabel(f"{INDICATOR}({INDICATOR_WINDOW})", color="#b45309")',
        '    if PLOT_TOGGLES["signals"]:',
        '        for dt, sig in ind_df["signal"].dropna().items():',
        '            ax1.axvline(dt, color="#059669" if sig == "buy" else "#dc2626", linestyle=":", alpha=0.5, linewidth=1.0)',
        'ax1.axhline(0, color="#94a3b8", linestyle=":", linewidth=0.9)',
        'ax1.set_title(f"US vs EQT Cumulative Performance ({common_dates[0].date()} to {common_dates[-1].date()})", fontsize=12, fontweight="bold")',
        'ax1.set_ylabel("Cumulative Return (%)")',
        'ax1.grid(axis="y", linestyle="--", alpha=0.35)',
        'ax1.legend(loc="upper left", frameon=True)',
        '',
        '# Panel 2: Cumulative Spread (EQT - US) & Underwater Drawdowns',
        'ax2 = axes[1]',
        'ax2.fill_between(common_dates, spread_pct, 0, color="#0f766e", alpha=0.16, label="Spread (EQT - US %)")',
        'ax2.plot(common_dates, spread_pct, color="#0f766e", linewidth=1.5)',
        'ax2.axhline(0, color="#94a3b8", linestyle=":", linewidth=0.9)',
        'ax2.set_ylabel("Spread (%)")',
        'ax2.grid(axis="y", linestyle="--", alpha=0.35)',
        'ax2.legend(loc="upper left", frameon=True)',
        '',
        '# Panel 3: Dual Underwater Drawdown & Rolling Tracking Error',
        'ax3 = axes[2]',
        'ax3.fill_between(common_dates, us_df["drawdown_pct"], 0, color="#1d4ed8", alpha=0.12, label="US Drawdown (%)")',
        'ax3.plot(common_dates, us_df["drawdown_pct"], color="#1d4ed8", linewidth=1.3)',
        'ax3.plot(common_dates, eqt_df["drawdown_pct"], color="#0f766e", linewidth=1.4, label="EQT Drawdown (%)")',
        'ax3_r = ax3.twinx()',
        'ax3_r.plot(common_dates, rolling_te, color="#d97706", linestyle="--", linewidth=1.25, label=f"Rolling TE ({ROLLING_WINDOW_MONTHS}m)")',
        'ax3.set_ylabel("Drawdown (%)")',
        'ax3_r.set_ylabel("Tracking Error (%)", color="#b45309")',
        'ax3.grid(axis="y", linestyle="--", alpha=0.35)',
        'ax3.legend(loc="lower left", frameon=True)',
        'ax3.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))',
        'plt.tight_layout()',
        'plt.show()',
      ].join('\n'),
    },
    {
      id: 'export_csv',
      title: '7. Export Backtest Time Series to CSV',
      cellType: 'code',
      source: [
        'export_df = pd.DataFrame({',
        '    "Date": common_dates.strftime("%Y-%m-%d"),',
        '    "US_Return_Pct": us_df["pct"].round(2).values,',
        '    "EQT_Return_Pct": eqt_df["pct"].round(2).values,',
        '    "Spread_EQT_minus_US_Pct": spread_pct.round(2).values,',
        '    "US_Value_USD": us_df["value"].round(2).values,',
        '    "EQT_Value_USD": eqt_df["value"].round(2).values,',
        '    "US_Drawdown_Pct": us_df["drawdown_pct"].round(2).values,',
        '    "EQT_Drawdown_Pct": eqt_df["drawdown_pct"].round(2).values,',
        '    "Rolling_Tracking_Error_Pct": rolling_te.round(2).values,',
        '    f"{INDICATOR}_{INDICATOR_WINDOW}": ind_df["indicator"].round(4).values,',
        '    "Signal": ind_df["signal"].fillna("").values,',
        '})',
        'if bench_series is not None:',
        '    export_df[f"Benchmark_{BENCHMARK_SYMBOL}_Pct"] = ((bench_series / INITIAL_CAPITAL - 1.0) * 100.0).round(2).values',
        '',
        'out_file = "quantfolio_us_vs_eqt_backtest.csv"',
        'export_df.to_csv(out_file, index=False)',
        'print(f"Saved {len(export_df)} rows to {out_file}")',
        'export_df.tail()',
      ].join('\n'),
    },
  ];

  return cells;
}

export function generatePythonScript(params: ColabCodeParams): string {
  const cells = buildColabCells(params);
  return cells
    .map((cell) => {
      if (cell.cellType === 'markdown') {
        const commented = cell.source
          .split('\n')
          .map((line) => (line ? `# ${line}` : '#'))
          .join('\n');
        return `# %% [markdown]\n${commented}`;
      }
      return `# %% ${cell.title}\n${cell.source}`;
    })
    .join('\n\n');
}

export function generateColabNotebookJson(params: ColabCodeParams): string {
  const cells = buildColabCells(params);
  const nb = {
    nbformat: 4,
    nbformat_minor: 0,
    metadata: {
      colab: {
        provenance: [],
        toc_visible: true,
        name: `quantfolio_us_vs_eqt_${params.startDate}_to_${params.endDate}.ipynb`,
      },
      kernelspec: {
        name: 'python3',
        display_name: 'Python 3',
      },
      language_info: {
        name: 'python',
      },
    },
    cells: cells.map((cell) => {
      const lines = cell.source.split('\n').map((line, i, arr) =>
        i < arr.length - 1 ? `${line}\n` : line
      );
      if (cell.cellType === 'markdown') {
        return {
          cell_type: 'markdown',
          metadata: { id: cell.id },
          source: lines,
        };
      }
      return {
        cell_type: 'code',
        execution_count: null,
        metadata: { id: cell.id },
        outputs: [],
        source: lines,
      };
    }),
  };
  return JSON.stringify(nb, null, 2);
}

export function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
