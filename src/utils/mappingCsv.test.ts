import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { US_TO_EQT_MAPPINGS, buildMappingSourceCsv, resolveMappingForUs } from '../data/usToEqtMap.ts';
import {
  parseCsvRows,
  parseMappingCsv,
  SOURCE_CSV_HEADERS,
} from './mappingCsv.ts';

test('buildMappingSourceCsv excludes JustETF and Notes columns and outputs exact 7 headers', () => {
  const csv = buildMappingSourceCsv(US_TO_EQT_MAPPINGS);
  const rows = parseCsvRows(csv);

  assert.equal(rows.length, 73, 'Expected 1 header row + 72 data rows');
  assert.deepEqual(rows[0], [...SOURCE_CSV_HEADERS]);
  assert.equal(rows[0].length, 7);
  assert.equal(rows[0].some((h) => /justetf|note/i.test(h)), false);

  // Every data row must have exactly 7 columns
  for (let i = 1; i < rows.length; i++) {
    assert.equal(rows[i].length, 7, `Row ${i + 1} should have 7 columns`);
  }
});

test('public source CSV asset has 72 rows and no JustETF or Notes columns', () => {
  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/MAP_US_TO_EQT_ETF_a8ffd0c2.csv'
  );
  const text = fs.readFileSync(csvPath, 'utf-8');
  const rows = parseCsvRows(text);

  assert.equal(rows.length, 73);
  assert.deepEqual(rows[0], [...SOURCE_CSV_HEADERS]);
  assert.equal(text.includes('JustETF'), false);
  assert.equal(text.includes('DISTRIBUTING'), false);

  const parsed = parseMappingCsv(text);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.mappings.length, 72);
    assert.equal(parsed.warnings.length, 0);
  }
});

test('parseMappingCsv round-trips exported source CSV accurately', () => {
  const exported = buildMappingSourceCsv(US_TO_EQT_MAPPINGS);
  const parsed = parseMappingCsv(exported);

  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.mappings.length, 72);
    const spy = parsed.mappings.find((m) => m.usSymbol === 'SPY');
    assert.ok(spy);
    assert.equal(spy.eqtSymbol, 'CSPX');
    assert.equal(spy.eqtYahooSymbol, 'CSPX.L');
    assert.equal(spy.isin, 'IE00B5BMR087');
    assert.equal(spy.ocfPct, 0.07);
    assert.equal(spy.ocfLabel, '0.07%');

    // Verify special Yahoo suffix overrides preserved
    const epp = parsed.mappings.find((m) => m.usSymbol === 'EPP');
    assert.ok(epp);
    assert.equal(epp.eqtYahooSymbol, 'ICGA.DE');

    const natp = parsed.mappings.find((m) => m.usSymbol === 'NATP');
    assert.ok(natp);
    assert.equal(natp.usYahooSymbol, 'NATP.L');
  }
});

test('parseMappingCsv parses custom replacement CSV with quoted names, explicit exchange suffixes, and legacy columns ignored', () => {
  const customCsv = [
    'No,US ETF,EQT ETF,NAME,ISIN,OCF%,ASSET CLASS,JustETF,Notes',
    '1,VTI,VWCE.DE,"Vanguard Total Stock, Custom",IE00BK5BQT80,0.22%,Global Equity,VTI,Legacy note',
    '2,AGG,AGGU,iShares Core US Aggregate Bond,IE00BZ043R46,0.10,US Aggregate Bonds,,',
    '3,QQQ,EQQQ,"Invesco Nasdaq 100",IE0032077012,0.30%,US Nasdaq,,',
  ].join('\n');

  const parsed = parseMappingCsv(customCsv);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.mappings.length, 3);
    assert.equal(parsed.mappings[0].usSymbol, 'VTI');
    assert.equal(parsed.mappings[0].eqtSymbol, 'VWCE');
    assert.equal(parsed.mappings[0].eqtYahooSymbol, 'VWCE.DE');
    assert.equal(parsed.mappings[0].name, 'Vanguard Total Stock, Custom');
    assert.equal(parsed.mappings[0].assetGroup, 'International Equities');

    assert.equal(parsed.mappings[1].usSymbol, 'AGG');
    assert.equal(parsed.mappings[1].eqtYahooSymbol, 'AGGU.L');
    assert.equal(parsed.mappings[1].ocfLabel, '0.10%');
    assert.equal(parsed.mappings[1].assetGroup, 'Fixed Income');

    const resolved = resolveMappingForUs('QQQ', undefined, parsed.mappings);
    assert.ok(resolved);
    assert.equal(resolved.eqtSymbol, 'EQQQ');
    assert.equal(resolved.eqtYahooSymbol, 'EQQQ.L');
  }
});

test('parseMappingCsv rejects empty files and CSVs missing required columns', () => {
  const emptyRes = parseMappingCsv('   \n  ');
  assert.equal(emptyRes.ok, false);

  const missingHeaders = parseMappingCsv('Ticker,Name,Fee\nSPY,S&P 500,0.09%');
  assert.equal(missingHeaders.ok, false);
  if (!missingHeaders.ok) {
    assert.match(missingHeaders.error, /US ETF/i);
    assert.match(missingHeaders.error, /EQT ETF/i);
  }
});

test('parseMappingCsv skips malformed rows with warnings while keeping valid rows', () => {
  const csv = [
    'US ETF,EQT ETF,NAME,OCF%,ASSET CLASS',
    'SPY,CSPX,S&P 500 ETF,0.07%,US Equities',
    ',IWDA,Missing US ticker,0.20%,World',
    'BAD/TICKER,CSPX,Invalid slash,0.10%,US Equities',
  ].join('\n');

  const parsed = parseMappingCsv(csv);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.mappings.length, 1);
    assert.equal(parsed.mappings[0].usSymbol, 'SPY');
    assert.equal(parsed.warnings.length, 2);
  }
});
