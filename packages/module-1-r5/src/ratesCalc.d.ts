// Type declarations for ratesCalc.js (plain JS, no modules — see that file).
// Kept in sync with the runtime exports by hand; the tests in
// ratesCalc.test.ts cover the behaviour.

export interface RatesTid {
  tid: string | null;
  source: string;
  status: string;
}

export interface RatesPrefill {
  dopt: string | null;
  stabilityPeriod: string;
  lookbackPeriod: number;
  planAnnivMMDD: string | null;
  termType: string | null;
  noitDate: string | null;
  nodDate: string | null;
  authDate: string | null;
  ungb: number | null;
}

export interface RatesPrefillDescription {
  canDownload: boolean;
  blockers: string[];
  prefill: RatesPrefill;
  lookupDate: string | null;
  tid: RatesTid;
  prefilled: Array<{ label: string; value: string }>;
  toType: Array<{ label: string; hint: string }>;
}

export interface RatesSegment {
  period: string;
  rate: number;
}

export interface RatesProvenanceEntry {
  function: 'PPALSRATE' | 'RATETIER' | 'SPARR';
  inputs: string;
  appliesTo: 'lumpSumSegments' | 'annuity' | 'sparr';
}

export interface RatesParsed {
  source: 'file' | 'paste';
  segments: RatesSegment[];
  annuity: RatesSegment[];
  sparr: number | null;
  tid: string | null;
  tidSource: string | null;
  tidStatus: string | null;
  lookupDate: string | null;
  ungb: number | null;
  planAnniv: string | null;
  stabilityPeriod: string;
  lookbackPeriod: string;
  provenance: RatesProvenanceEntry[];
}

export interface RatesParseResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  result: RatesParsed | null;
}

export interface RatesZipDeps {
  readZip: (bytes: Uint8Array) => Record<string, Uint8Array>;
}

export const RATES_CALC_VERSION: string;
export const RATES_CALC_XLSX_SHA256: string;

export function isIsoDate(s: unknown): boolean;
export function dateToExcelSerial(iso: string): number;
export function excelSerialToISODate(serial: unknown): string | null;
export function firstDayOfMonthAfter(iso: string): string | null;
export function parsePlanAnniversaryToMMDD(value: unknown): string | null;
export function deriveTid(termType: string | null, noitDate: string | null, nodDate: string | null, authDate: string | null): RatesTid;
export function describePrefill(data: unknown, termType: string | null): RatesPrefillDescription;
export function setSheetCell(sheetXml: string, ref: string, value: string | number, asText: boolean): string | null;
export function buildStoredZip(files: Array<{ name: string; data: Uint8Array | string }>): Uint8Array;
export function buildPrefilledXlsx(templateBytes: Uint8Array, prefill: RatesPrefill, deps?: RatesZipDeps): { bytes: Uint8Array; applied: string[]; notes: string[] };
export function parseSheetCells(sheetXml: string): Record<string, { formula: string | null; value: string | null; type: string | null }>;
export function findSheetFiles(entries: Record<string, Uint8Array>): { Inputs: string; Outputs: string };
export function parsePercentFor(text: string | null): { rate: number; period: string } | null;
export function parseOutputStrings(out: Record<string, string | null>): { segments: RatesSegment[]; annuity: RatesSegment[]; errors: string[] };
export function parseRatesXlsx(bytes: Uint8Array, expected: { dopt: string | null }, deps?: RatesZipDeps): RatesParseResult;
export function parsePastedOutputs(text: string, context: {
  dopt: string | null; planAnnivMMDD?: string | null; stabilityPeriod?: string; lookbackPeriod?: string;
  tid?: string | null; tidSource?: string | null; tidStatus?: string | null;
  ungb?: number | string | null; confirmed: boolean;
}): RatesParseResult;
export function applyRatesToData(data: unknown, parsed: RatesParsed): { data: unknown; applied: { segments: number; annuity: number; sparr: boolean; provenance: number }; warnings: string[] };
export function ratesStatusText(data: unknown): string;
export function decodeBase64ToBytes(b64: string): Uint8Array;
