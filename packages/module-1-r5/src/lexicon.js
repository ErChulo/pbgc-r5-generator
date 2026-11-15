// PBGC lexicon / "world objects" for compromise.js.
//
// Register with compromise via `nlp.addWords(PBGC_WORDS)` (compromise
// 14.14.4). The same list is used by the regex fallback in scrape.js, so
// the scraper works with or without compromise loaded.
//
// Terms come from the real verbiage sources in docs/SCRAPER_PATTERNS.md:
// the two sample plan documents (St. Rose 1985, Blond 2006) and the
// Defined Benefit Answer Book. No real plan identity is in this file.

var PBGC_WORDS = {
  // service & eligibility
  vesting: 'Noun',
  'vesting service': 'Noun',
  'benefit service': 'Noun',
  'credited service': 'Noun',
  'eligibility service': 'Noun',
  'hours of service': 'Noun',
  'break in service': 'Noun',
  'one-year break in service': 'Noun',
  'year of service': 'Noun',
  // retirement
  'normal retirement': 'Noun',
  'early retirement': 'Noun',
  'late retirement': 'Noun',
  'postponed retirement': 'Noun',
  'deferred vested': 'Adjective',
  'normal retirement age': 'Noun',
  'normal retirement date': 'Noun',
  'early retirement date': 'Noun', // v0.8.0
  'annuity starting date': 'Noun',
  // benefit
  'accrued benefit': 'Noun',
  'accrual factor': 'Noun',
  'short service factor': 'Noun', // v0.8.0: not the accrual factor
  'average compensation': 'Noun',
  'average monthly compensation': 'Noun',
  'covered compensation': 'Noun',
  'primary insurance amount': 'Noun',
  'unit benefit': 'Noun',
  'vested accrued benefit': 'Noun',
  'vested percentage': 'Noun',
  // forms & payment
  'single life annuity': 'Noun',
  'qualified joint and survivor annuity': 'Noun',
  'qualified pre-retirement survivor annuity': 'Noun',
  qpsa: 'Noun', // v0.8.0
  'lump sum death benefit': 'Noun', // v0.8.0: a death benefit, not a QPSA election
  'subsidized early retirement': 'Noun', // v0.8.0
  unreduced: 'Adjective', // v0.8.0
  'actuarial equivalent': 'Noun',
  'actuarial equivalence': 'Noun',
  'lump sum': 'Noun',
  'cash-out': 'Noun',
  // cash balance
  'cash balance': 'Noun',
  'hypothetical account': 'Noun',
  'pay credit': 'Noun',
  'benefit credit': 'Noun',
  'interest credit': 'Noun',
  'annuity conversion factor': 'Noun',
  // other provisions
  'top-heavy': 'Adjective',
  'super top-heavy': 'Adjective',
  'key employee': 'Noun',
  'majority owner': 'Noun',
  'alternate payee': 'Noun',
  'qualified domestic relations order': 'Noun',
  'qualified social security supplement': 'Noun',
  'mandatory employee contribution': 'Noun',
  'mandatory participant contribution': 'Noun', // v0.8.0: same provision, plan name
  'voluntary employee contribution': 'Noun',
  'voluntary participant contribution': 'Noun', // v0.9.0: same provision, plan name
  'voluntary contribution': 'Noun', // v0.8.0
  'after-tax contribution': 'Noun', // v0.9.0: a participant contribution by another name — related term, never read as N/A
  'after-tax contributions': 'Noun', // v0.9.0
  'employer contribution': 'Noun', // v0.8.0: never an employee contribution
  'employee contribution': 'Noun',
  // dates & status
  dopt: 'Noun',
  'date of plan termination': 'Noun',
  'date of termination': 'Noun',
  'plan termination': 'Noun',
  'plan freeze': 'Noun',
  'hard freeze': 'Noun',
  sparr: 'Noun',
  // mortality / rates (actuarial equivalence bases)
  'mortality table': 'Noun',
};

// Plain list for the regex fallback (no compromise loaded).
var PBGC_TERMS = Object.keys(PBGC_WORDS);

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { PBGC_WORDS: PBGC_WORDS, PBGC_TERMS: PBGC_TERMS };
}
if (typeof globalThis !== 'undefined') {
  globalThis.PBGC_LEXICON = { PBGC_WORDS: PBGC_WORDS, PBGC_TERMS: PBGC_TERMS };
}
