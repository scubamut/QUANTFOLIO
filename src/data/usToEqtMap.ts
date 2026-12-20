import type { UsToEqtMapping } from '../types/portfolio.ts';
import {
  buildMappingSourceCsv as buildMappingSourceCsvFromList,
  classifyAssetGroup,
  indexMappingsByUs,
  resolveMappingInList,
} from '../utils/mappingCsv.ts';

interface RawMapRow {
  no: number;
  us: string;
  eqt: string;
  name: string;
  isin: string;
  ocf: string;
  assetClass: string;
  eqtYahoo?: string;
  usYahoo?: string;
}

// Complete 72-row default mapping sourced from /public/assets/aistudio/MAP_US_TO_EQT_ETF_a8ffd0c2.csv
const RAW_72_ROWS: RawMapRow[] = [
  { no: 52, us: 'BNDX', eqt: 'AGGU', name: 'Vanguard Total International Bond ETF', isin: 'IE00BZ043R46', ocf: '0.10%', assetClass: 'Intl (ex-US) Total Bonds' },
  { no: 1, us: 'BTC', eqt: 'BCHN', name: 'Grayscale Bitcoin Mini Trust ETF', isin: 'IE00BGBN6P67', ocf: '0.07%', assetClass: 'Bitcoin' },
  { no: 62, us: 'IEF', eqt: 'CBU0', name: 'iShares 7-10 Year Treasury Bond ETF', isin: 'IE00B3VWN518', ocf: '0.07%', assetClass: 'US Treasury 7-10 Year' },
  { no: 61, us: 'IEI', eqt: 'CBU7', name: 'iShares 3-7 Year Treasury Bond ETF', isin: 'IE00B3VWN393', ocf: '0.07%', assetClass: 'US Treasury 3-7 Year' },
  { no: 5, us: 'AAXJ', eqt: 'CEMA', name: 'iShares MSCI All Country Asia ex Japan ETF', isin: 'IE00B5L8K969', ocf: '0.20%', assetClass: 'Asia ex-Japan' },
  { no: 19, us: 'QQQ', eqt: 'CNDX', name: 'Invesco QQQ Trust, Series 1', isin: 'IE00B53SZB19', ocf: '0.30%', assetClass: 'US Nasdaq' },
  { no: 21, us: 'QQQ', eqt: 'CNDX', name: 'iShares Russell 1000 Growth UCITS ETF USD (Acc)', isin: 'IE00B53SZB19', ocf: '0.30%', assetClass: 'US Growth' },
  { no: 47, us: 'CPER', eqt: 'COPX', name: 'United States Copper Index Fund', isin: 'IE0003Z9E2Y3', ocf: '0.55%', assetClass: 'Copper' },
  { no: 57, us: 'LQD', eqt: 'CRPA', name: 'iShares iBoxx $ Inv Grade Corporate Bond ETF', isin: 'IE00BFM6TB42', ocf: '0.20%', assetClass: 'US Corporate Bond' },
  { no: 58, us: 'SPLB', eqt: 'CRPA', name: 'State Street SPDR Portfolio Long Term Corp Bd ETF', isin: 'IE00BFM6TB42', ocf: '0.20%', assetClass: 'US Long Term Corporate Bonds' },
  { no: 16, us: 'OEF', eqt: 'CSPX', name: 'iShares S&P 100 ETF', isin: 'IE00B5BMR087', ocf: '0.07%', assetClass: 'S&P 100' },
  { no: 14, us: 'SPY', eqt: 'CSPX', name: 'State Street SPDR S&P 500 ETF Trust', isin: 'IE00B5BMR087', ocf: '0.07%', assetClass: 'US Large Cap Blend (S&P 500)' },
  { no: 32, us: 'REET', eqt: 'DPYA', name: 'iShares Global REIT ETF', isin: 'IE00BFM6T921', ocf: '0.59%', assetClass: 'Global REITs' },
  { no: 34, us: 'VNQ', eqt: 'DPYA', name: 'Vanguard Real Estate ETF', isin: 'IE00BFM6T921', ocf: '0.59%', assetClass: 'US REITs' },
  { no: 31, us: 'XLRE', eqt: 'DPYA', name: 'Invesco Real Estate S&P US Sel Sctr UCITS ETF Acc', isin: 'IE00BFM6T921', ocf: '0.59%', assetClass: 'US REIT' },
  { no: 63, us: 'TLT', eqt: 'DTLA', name: 'iShares 20+ Year Treasury Bond ETF', isin: 'IE00BFM6TC58', ocf: '0.07%', assetClass: 'US Treasury 20+Year' },
  { no: 64, us: 'UST', eqt: 'DTLA', name: 'ProShares Ultra 7-10 Year Treasury', isin: 'IE00BFM6TC58', ocf: '0.07%', assetClass: 'US Treasury 7-10 Year - 2x Lev.' },
  { no: 8, us: 'EEM', eqt: 'EIMI', name: 'iShares MSCI Emerging Markets ETF', isin: 'IE00BKM4GZ66', ocf: '0.18%', assetClass: 'Emerging Markets' },
  { no: 42, us: 'EEMV', eqt: 'EMMV', name: 'iShares MSCI Emerging Markets Min Vol Factor ETF', isin: 'IE00B8KGV557', ocf: '0.40%', assetClass: 'EM Minimum Volatility' },
  { no: 40, us: 'EVLU', eqt: 'EMVL', name: 'iShares MSCI Emerging Markets Value Factor ETF', isin: 'IE00BG0SKF03', ocf: '0.40%', assetClass: 'EM Value' },
  { no: 69, us: 'EWY', eqt: 'FLRK', name: 'Franklin FTSE Korea UCITS ETF', isin: 'IE00BHZRR030', ocf: '0.09%', assetClass: 'Korea' },
  { no: 56, us: 'HYG', eqt: 'HYLA', name: 'iShares iBoxx $ High Yield Corporate Bond ETF', isin: 'IE00BYWZ0440', ocf: '0.50%', assetClass: 'US High Yield Corporate Bonds' },
  { no: 44, us: 'GLD', eqt: 'IAUP', name: 'SPDR Gold Trust', isin: 'IE00B6R52036', ocf: '0.55%', assetClass: 'Gold' },
  { no: 54, us: 'BSV', eqt: 'IBTA', name: 'Vanguard Short-Term Bond ETF', isin: 'IE00BYXPSP02', ocf: '0.07%', assetClass: 'US Short Term Total Bonds' },
  { no: 60, us: 'SHY', eqt: 'IBTA', name: 'iShares 1-3 Year Treasury Bond ETF', isin: 'IE00BYXPSP02', ocf: '0.07%', assetClass: 'US Treasury 1-3 Year' },
  { no: 68, us: 'EPP', eqt: 'ICGA', name: 'iShares MSCI China UCITS ETF USD (Acc)', isin: 'IE00BJ5JPG56', ocf: '0.28%', assetClass: 'China', eqtYahoo: 'ICGA.DE' },
  { no: 48, us: 'DBC', eqt: 'ICOM', name: 'Invesco DB Commodity Index Tracking Fund', isin: 'IE00BDFL4P12', ocf: '0.19%', assetClass: 'Broad Commodities' },
  { no: 66, us: 'TIP', eqt: 'IDTP', name: 'iShares TIPS Bond ETF', isin: 'IE00B1FZSC47', ocf: '0.10%', assetClass: 'US Inflation Linked Bonds' },
  { no: 65, us: 'WIP', eqt: 'IGIL', name: 'State Street SPDR FTSE Intl Govt IP Bd ETF', isin: 'IE00B3B8PX14', ocf: '0.20%', assetClass: 'Intl (ex-US) Infl. Linked Bonds' },
  { no: 67, us: 'HEWJ', eqt: 'IJPD', name: 'iShares MSCI Japan USD Hedged UCITS ETF', isin: 'IE00BCLWRG39', ocf: '0.64%', assetClass: 'Japan' },
  { no: 33, us: 'MBB', eqt: 'IMBA', name: 'iShares US Mortgage Backed Securities', isin: 'IE00BYXYYN70', ocf: '0.28%', assetClass: 'US Inv. Grade Mortgage Backed' },
  { no: 72, us: 'ISPY', eqt: 'ISPY', name: 'L&G Cyber Security UCITS ETF', isin: 'IE00BYPLS672', ocf: '0.69%', assetClass: 'Cybersecurity' },
  { no: 53, us: 'BND', eqt: 'IUAA', name: 'Vanguard Total Bond Market ETF', isin: 'IE00BYXYYM63', ocf: '0.25%', assetClass: 'US Total Bonds' },
  { no: 24, us: 'XLY', eqt: 'IUCD', name: 'State Street Consumer Disc Sel Sect SPDR ETF', isin: 'IE00B4MCHD36', ocf: '0.15%', assetClass: 'US Consumer Discretionary' },
  { no: 23, us: 'XLC', eqt: 'IUCM', name: 'State Street Com Svc Sel Sec SPDR ETF', isin: 'IE00BDDRF478', ocf: '0.15%', assetClass: 'US Communication Services' },
  { no: 25, us: 'XLP', eqt: 'IUCS', name: 'State Street Consumer Staples Sel Sect SPDR ETF', isin: 'IE00B40B8R38', ocf: '0.15%', assetClass: 'US Consumer Staples' },
  { no: 26, us: 'XLE', eqt: 'IUES', name: 'State Street Energy Select Sector SPDR ETF', isin: 'IE00B42NKQ00', ocf: '0.15%', assetClass: 'US Energy' },
  { no: 27, us: 'XLF', eqt: 'IUFS', name: 'State Street Financial Sel Sec SPDR ETF', isin: 'IE00B4JNQZ49', ocf: '0.15%', assetClass: 'US Financials' },
  { no: 28, us: 'XLV', eqt: 'IUHC', name: 'State Street Health Care Select Sector SPDR ETF', isin: 'IE00B43HR379', ocf: '0.15%', assetClass: 'US Healthcare' },
  { no: 29, us: 'XLI', eqt: 'IUIS', name: 'State Street Industrial Select Sector SPDR ETF', isin: 'IE00B4LN9N13', ocf: '0.15%', assetClass: 'US Industrials' },
  { no: 22, us: 'XLK', eqt: 'IUIT', name: 'State Street Technology Select Sector SPDR ETF', isin: 'IE00B3WJKG14', ocf: '0.15%', assetClass: 'US Technology' },
  { no: 37, us: 'MTUM', eqt: 'IUMO', name: 'Betashares Australian Momentum ETF', isin: 'IE00BD1F4N50', ocf: '0.20%', assetClass: 'World Momentum Factor' },
  { no: 43, us: 'QUAL', eqt: 'IUQA', name: 'VanEck MSCI International Quality ETF', isin: 'IE00BD1F4L37', ocf: '0.20%', assetClass: 'US Quality Factor' },
  { no: 30, us: 'XLU', eqt: 'IUUS', name: 'State Street Utilities Select Sector SPDR ETF', isin: 'IE00B4KBBD01', ocf: '0.15%', assetClass: 'US Utilities' },
  { no: 39, us: 'IUSV', eqt: 'IUVL', name: 'iShares Core S&P US Value ETF', isin: 'IE00BD1F4M44', ocf: '0.20%', assetClass: 'US Value' },
  { no: 4, us: 'URTH', eqt: 'IWDA', name: 'iShares MSCI World ETF', isin: 'IE00B4L5Y983', ocf: '0.20%', assetClass: 'World Developed Countries' },
  { no: 36, us: 'IMTM', eqt: 'IWMO', name: 'iShares MSCI Intl Momentum Factor ETF', isin: 'IE00BP3QZ825', ocf: '0.25%', assetClass: 'Intl (ex US-CA) Momentum Factor' },
  { no: 35, us: 'MTUM', eqt: 'IWMO', name: 'Betashares Australian Momentum ETF', isin: 'IE00BP3QZ825', ocf: '0.25%', assetClass: 'World Momentum Factor' },
  { no: 38, us: 'VEU', eqt: 'IWVL', name: 'Vanguard FTSE All-World ex US ETF', isin: 'IE00BP3QZB59', ocf: '0.25%', assetClass: 'World Value Factor' },
  { no: 17, us: 'VTV', eqt: 'IWVL', name: 'Vanguard Morningstar Value ETF', isin: 'IE00BP3QZB59', ocf: '0.25%', assetClass: 'US Large Cap Value' },
  { no: 9, us: 'EMB', eqt: 'JPEA', name: 'iShares JPMorgan USD Emerging Markets Bond ETF', isin: 'IE00BYXYYK40', ocf: '0.45%', assetClass: 'Emerging Markets Gov. Bonds' },
  { no: 71, us: 'NATP', eqt: 'NATP', name: 'Future of Defence UCITS ETF', isin: 'IE000OJ5TQP4', ocf: '0.49%', assetClass: 'Defence', usYahoo: 'NATP.L' },
  { no: 2, us: 'PFF', eqt: 'PRFD', name: 'Invesco Preferred Shares UCITS ETF', isin: 'IE00BDVJF675', ocf: '0.50%', assetClass: 'US Preferred Stocks' },
  { no: 45, us: 'XLB', eqt: 'WMAT', name: 'State Street SPDR MSCI Wrld Matrls (Acc) UCITS ETF', isin: 'IE00BYTRRF33', ocf: '0.30%', assetClass: 'World Materials' },
  { no: 70, us: 'RBOT', eqt: 'RBTX', name: 'iShares Automation & Robotics USD (Acc) UCITS ETF', isin: 'IE00BYZK4552', ocf: '0.40%', assetClass: 'Robotics' },
  { no: 46, us: 'SLV', eqt: 'SILV', name: 'iShares Silver Trust', isin: 'IE000UL6CLP7', ocf: '0.65%', assetClass: 'Silver' },
  { no: 41, us: 'USMV', eqt: 'SPMV', name: 'iShares MSCI USA Min Vol Factor ETF', isin: 'IE00B6SPMN59', ocf: '0.20%', assetClass: 'US Minimum Volatility' },
  { no: 51, us: 'DES', eqt: 'USSC', name: 'WisdomTree US SmallCap Dividend Fund', isin: 'IE00BSPLC413', ocf: '0.30%', assetClass: 'US Small Cap High Dividend' },
  { no: 18, us: 'IJS', eqt: 'USSC', name: 'iShares S&P Small-Cap 600 Value ETF', isin: 'IE00BSPLC413', ocf: '0.30%', assetClass: 'US Small Cap Value' },
  { no: 13, us: 'ESGV', eqt: 'V3AA', name: 'Vanguard ESG US Stock ETF', isin: 'IE00BNG8L278', ocf: '0.24%', assetClass: 'US ESG Stocks' },
  { no: 7, us: 'VPL', eqt: 'VAPU', name: 'Vanguard FTSE Pacific ETF', isin: 'IE00BK5BQZ41', ocf: '0.15%', assetClass: 'Pacific' },
  { no: 59, us: 'BIL', eqt: 'VDST', name: 'Vanguard US Treasury 0-1 Year Bond UCITS ETF', isin: 'IE00BLRPPV00', ocf: '0.05%', assetClass: 'US T-Bill 1-3 Months' },
  { no: 55, us: 'GOVT', eqt: 'VDTA', name: 'Vanguard USD Treasury Bond UCITS ETF', isin: 'IE00BGYWFS63', ocf: '0.05%', assetClass: 'US Government Bonds' },
  { no: 50, us: 'DWX', eqt: 'VHYA', name: 'State Street SPDR S&P International Dividend ETF', isin: 'IE00BK5BR626', ocf: '0.29%', assetClass: 'Intl (ex-US) High Dividend' },
  { no: 15, us: 'VOO', eqt: 'VUAA', name: 'Vanguard S&P 500 ETF', isin: 'IE00BFMXXD54', ocf: '0.07%', assetClass: 'US Total Stock Market' },
  { no: 6, us: 'VGK', eqt: 'VWCG', name: 'Vanguard FTSE Europe ETF', isin: 'IE00BK5BQX27', ocf: '0.10%', assetClass: 'Europe' },
  { no: 3, us: 'VT', eqt: 'VWRA', name: 'Vanguard Total World Stock ETF', isin: 'IE00BK5BQT80', ocf: '0.14%', assetClass: 'World All Countries' },
  { no: 49, us: 'GSG', eqt: 'WCOA', name: 'WisdomTree Enhanced Commodity Acc UCITS ETF', isin: 'IE00BYMLZY74', ocf: '0.23%', assetClass: 'Broad Commodities' },
  { no: 11, us: 'DLS', eqt: 'WSML', name: 'WisdomTree International SmallCap Dividend Fund', isin: 'IE00BF4RFH31', ocf: '0.35%', assetClass: 'Intl (ex-US-CA) Small Cap Divd.' },
  { no: 12, us: 'IJR', eqt: 'WSML', name: 'iShares Core S&P Small-Cap ETF', isin: 'IE00BF4RFH31', ocf: '0.35%', assetClass: 'US Small Cap Blend' },
  { no: 10, us: 'SCZ', eqt: 'WSML', name: 'iShares MSCI EAFE Small Cap ETF', isin: 'IE00BF4RFH31', ocf: '0.35%', assetClass: 'EAFE Small Cap' },
  { no: 20, us: 'RSP', eqt: 'XDEW', name: 'Invesco S&P 500 Equal Weight ETF', isin: 'IE00BLNMYC90', ocf: '0.15%', assetClass: 'US Equal Weight' },
];

export const US_TO_EQT_MAPPINGS: UsToEqtMapping[] = RAW_72_ROWS.map((r) => ({
  no: r.no,
  usSymbol: r.us,
  eqtSymbol: r.eqt,
  usYahooSymbol: r.usYahoo ?? r.us,
  eqtYahooSymbol: r.eqtYahoo ?? `${r.eqt}.L`,
  name: r.name,
  isin: r.isin,
  ocfPct: parseFloat(r.ocf.replace('%', '')),
  ocfLabel: r.ocf,
  assetClass: r.assetClass,
  assetGroup: classifyAssetGroup(r.assetClass),
})).sort((a, b) => a.no - b.no);

const defaultIndex = indexMappingsByUs(US_TO_EQT_MAPPINGS);
export const PRIMARY_MAPPING_BY_US = defaultIndex.primaryByUs;
export const ALL_MAPPINGS_BY_US = defaultIndex.allByUs;
export const MAPPING_BY_EQT_YAHOO = defaultIndex.byEqtYahoo;

export const ALL_CSV_US_YAHOO_SYMBOLS: string[] = Array.from(
  new Set(US_TO_EQT_MAPPINGS.map((m) => m.usYahooSymbol))
);

export const ALL_CSV_EQT_YAHOO_SYMBOLS: string[] = Array.from(
  new Set(US_TO_EQT_MAPPINGS.map((m) => m.eqtYahooSymbol))
);

export const MAPPING_CSV_DOWNLOAD_URL = '/assets/aistudio/MAP_US_TO_EQT_ETF_a8ffd0c2.csv';

export function buildMappingSourceCsv(
  mappings: UsToEqtMapping[] = US_TO_EQT_MAPPINGS
): string {
  return buildMappingSourceCsvFromList(mappings);
}

export function resolveMappingForUs(
  usSymbol: string,
  eqtOverrides?: Record<string, string>,
  mappings: UsToEqtMapping[] = US_TO_EQT_MAPPINGS
): UsToEqtMapping | undefined {
  return resolveMappingInList(mappings, usSymbol, eqtOverrides);
}
