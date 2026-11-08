import Ajv, { type ErrorObject } from 'ajv';
import addFormats from 'ajv-formats';
import schema from '../../../schema/r5.schema.json';
import { normalizeR5Json } from './types';

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/** Validate a parsed JSON value against schema/r5.schema.json. */
export function validateR5Json(data: unknown): ValidationResult {
  const valid = validate(data) as boolean;
  if (valid) return { valid: true, errors: [] };
  const errors = (validate.errors ?? []).map((e: ErrorObject) => {
    const path = e.instancePath || '(root)';
    return `${path}: ${e.message ?? 'invalid'}${e.params ? ` (${JSON.stringify(e.params)})` : ''}`;
  });
  return { valid: false, errors };
}

/** Parse JSON text and validate it. Returns the data only when valid.
 * Valid data is normalized to the v1.1.0 shape: a legacy v1.0.0
 * single-answer entry becomes the D1 answer (later documents missing). */
export function parseAndValidateR5Json(
  text: string,
): { data: unknown; errors: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { data: null, errors: [`Not valid JSON: ${(err as Error).message}`] };
  }
  const result = validateR5Json(data);
  if (!result.valid) return { data: null, errors: result.errors };
  return { data: normalizeR5Json(data), errors: [] };
}
