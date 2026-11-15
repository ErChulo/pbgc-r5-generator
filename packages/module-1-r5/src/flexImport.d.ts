// Type declarations for flexImport.js (plain JS, no modules — see that file).
// Kept in sync with the runtime exports by hand; the tests in
// flexImport.test.ts cover the behaviour.
import type { R5Json } from './types';

export interface FlexMappedEntry {
  path: string;
  target: string;
  value: unknown;
}
export interface FlexUnmappedEntry {
  path: string;
  value: unknown;
  reason: string;
}
export interface FlexConflict {
  target: string;
  values: unknown[];
  paths: string[];
  note: string;
}
export interface FlexImportOptions {
  sourceType?: string;
  sourceLabel?: string;
  savedMappings?: Record<string, string>;
  documentColumns?: R5Json['documentColumns'];
}
export interface FlexImportResult {
  kind: 'flex' | 'r5';
  data: R5Json | null;
  mapped: FlexMappedEntry[];
  unmapped: FlexUnmappedEntry[];
  conflicts: FlexConflict[];
  warnings: string[];
  errors: string[];
}
export interface PartialMergeFilled {
  field: string;
  docIndex: number;
  value: unknown;
}
export interface PartialMergeIgnored {
  field: string;
  docIndex: number;
  reason: string;
  value: unknown;
}
export interface PartialMergeColumnUpdate {
  field: string;
  docIndex: number;
  value: unknown;
  note: string;
}
export interface PartialMergeResult {
  ok: boolean;
  data: R5Json | null;
  filled: PartialMergeFilled[];
  ignored: PartialMergeIgnored[];
  /** Filled answers whose citation page is unknown (v1.4.0, defect B):
   * verification required before final approval. */
  verificationNeeded: Array<{ field: string; docIndex: number; reason: string }>;
  columnUpdates: PartialMergeColumnUpdate[];
  errors: string[];
  report: string[];
}
export declare function importFlexJson(payload: unknown, opts?: FlexImportOptions): FlexImportResult;
export declare function flexIsPartialR5Json(d: unknown): boolean;
export declare function validatePartialAnswer(ans: unknown, where: string): string[];
export declare function mergePartialR5Json(current: R5Json, payload: unknown): PartialMergeResult;
export declare function flattenJson(value: unknown, prefix: string, out?: Array<{ path: string; value: unknown }>): Array<{ path: string; value: unknown }>;
export declare function flexNormalizeDate(v: unknown): string | null;
export declare function flexNormalizeNumber(v: unknown): number | null;
export declare function flexResolveTarget(normKey: string, lastSegment: string, savedMappings?: Record<string, string>): string | null;
export declare function flexIsR5Json(d: unknown): boolean;
export declare function loadSavedMappings(storage: { getItem(k: string): string | null } | null): Record<string, string>;
export declare function saveMapping(
  storage: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null,
  normKey: string,
  target: string,
): Record<string, string>;
export declare const FLEX_SOURCE_TYPES: string[];
export declare const FLEX_SYNONYMS: Record<string, string>;
export declare const FLEX_PROVISION_FIELDS: string[];
export declare const FLEX_HEADER_TARGETS: Record<string, { section: string; kind: string; values?: string[]; fn?: string }>;
export declare const FLEX_PREFERRED_SOURCE_FIELDS: string[];
