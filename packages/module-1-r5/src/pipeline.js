// R5 structured extraction pipeline (v0.8.0).
//
// Source text → provision identification → condition extraction → value
// normalization → cross-document reconciliation input → citation
// verification → human review → R5 output.
//
// The pipeline adds structure on top of scrapePlanText (scrape.js); it
// never re-reads a plan provision from raw text, and it never invents a
// value. A missing factor blocks with the factor named ("factor missing:
// discontinuedDate") — it is never filled silently (see the
// pbgc_calculation_defaults rule: a missing factor blocks and names the
// factor). Per-document extraction does NOT assign
// unchanged/amended/superseded/carry-forward: that is the reconciliation
// layer's job, and this pipeline hands it the comparison input — see
// reconciliationKey / buildReconciliationInput.
//
// No fetch, no dependencies, no modules: plain JS, `module.exports` in
// Node and `globalThis.R5Pipeline` in the single-file app, like scrape.js.
(function () {
  'use strict';

  function getScrape() {
    if (typeof globalThis !== 'undefined' && globalThis.R5Scrape) return globalThis.R5Scrape;
    if (typeof require === 'function') {
      try { return require('./scrape.js'); } catch (e) { return null; }
    }
    return null;
  }

  // Deterministic JSON: object keys sorted, arrays in order, so the
  // same normalized rule always stringifies to the same key.
  function stableStringify(v) {
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'number' || typeof v === 'boolean') return JSON.stringify(v);
    if (typeof v === 'string') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    if (typeof v === 'object') {
      var keys = Object.keys(v).sort();
      return '{' + keys.map(function (k) { return JSON.stringify(k) + ':' + stableStringify(v[k]); }).join(',') + '}';
    }
    return JSON.stringify(String(v));
  }

  function sortedUnique(list) {
    var out = [];
    (list || []).forEach(function (x) { if (x && out.indexOf(x) < 0) out.push(x); });
    return out.sort();
  }

  // Stage 1 — provision identification: scrapePlanText reads the plan.
  function identifyProvisions(text, opts) {
    var scrape = getScrape();
    if (!scrape || !scrape.scrapePlanText) throw new Error('scraper unavailable (R5Scrape.scrapePlanText)');
    return scrape.scrapePlanText(text, opts || {});
  }

  // Stage 2 — condition extraction: the verbatim condition clauses on
  // the operative text, plus any conditions the scraper already
  // recorded on the structured reading. Deduped, sorted for stability.
  function extractConditions(provision) {
    var scrape = getScrape();
    var out = [];
    if (provision && provision.normalized && provision.normalized.conditions) {
      out = out.concat(provision.normalized.conditions);
    }
    if (provision && provision.operativeText && scrape && scrape.conditionPhrases) {
      out = out.concat(scrape.conditionPhrases(provision.operativeText));
    }
    return sortedUnique(out);
  }

  // Stage 3 — value normalization. Numbers as numbers, dates as ISO,
  // percentages as numbers, fractions as {numerator, denominator}.
  // The contract shape per field (the validation builder consumes this):
  //   NRA:    {basis, alternatives, conditions}
  //   NRD/ERD:{wordingClass, wording}
  //   formula:{tiers, service, serviceMaxYears, divisor, ssf, accrualFactor, piaOffset}
  //   early:  {adjustments: [{group, factor, period, conditions, subsidized}]}
  //   vesting:{serviceKind, schedule: [{years, percent}], kind, fullVestingYears}
  //   avg comp:{averagingYears, selectionYears, consecutive, divisor,
  //             exclusions, lessThanPeriodRule, partialYearRule}
  //   QPSA:   {percent, percentStated, spouse, lumpSum}
  //   EEC:    {kind, rate, discontinued, discontinuedDate, remainsAtDopt, refund}
  // Any other field passes its structured reading through unchanged.
  function normalizeField(field, provision) {
    var n = (provision && provision.normalized) || null;
    if (!n) return null;
    if (field === 'normalRetirementAgeService') {
      return {
        basis: n.basis || null,
        alternatives: (n.alternatives || []).map(function (a) {
          return { kind: a.kind, value: a.value, age: a.age !== undefined ? a.age : null, years: a.years !== undefined ? a.years : null, basis: a.basis || null };
        }),
        conditions: n.conditions || [],
      };
    }
    if (field === 'normalRetirementStartDate' || field === 'earlyRetirementStartDate') {
      return { wordingClass: n.wordingClass || null, wording: n.wording || null };
    }
    if (field === 'accruedBenefitFormula') {
      return {
        tiers: n.tiers || null, service: n.service || null,
        serviceMaxYears: n.serviceMaxYears !== undefined ? n.serviceMaxYears : null,
        divisor: n.divisor !== undefined ? n.divisor : null,
        ssf: n.ssf || null, accrualFactor: n.accrualFactor || null, piaOffset: n.piaOffset || null,
      };
    }
    if (field === 'earlyRetirementAdjustment') {
      return {
        adjustments: (n.adjustments || []).map(function (s) {
          return { group: s.group || null, factor: s.factor || null, period: s.period || null, conditions: s.conditions || [], subsidized: !!s.subsidized };
        }),
      };
    }
    if (field === 'vestingScheduleDeferred') {
      return {
        serviceKind: 'vesting',
        schedule: n.schedule || null, kind: n.kind || null,
        fullVestingYears: n.fullVestingYears !== undefined ? n.fullVestingYears : null,
      };
    }
    if (field === 'averageCompensation') {
      return {
        averagingYears: n.averagingYears !== undefined ? n.averagingYears : null,
        selectionYears: n.selectionYears !== undefined ? n.selectionYears : null,
        consecutive: !!n.consecutive,
        divisor: n.divisor !== undefined ? n.divisor : null,
        exclusions: n.exclusions || [],
        lessThanPeriodRule: n.lessThanPeriodRule || null,
        partialYearRule: n.partialYearRule || null,
      };
    }
    if (field === 'preRetirementDeathBenefit') {
      return { percent: n.percent !== undefined ? n.percent : null, percentStated: !!n.percentStated, spouse: !!n.spouse, lumpSum: n.lumpSum || null };
    }
    if (field === 'mandatoryEECContributions' || field === 'voluntaryEEC') {
      return {
        kind: n.kind || null, rate: n.rate !== undefined ? n.rate : null,
        discontinued: !!n.discontinued, discontinuedDate: n.discontinuedDate || null,
        remainsAtDopt: !!n.remainsAtDopt, refund: !!n.refund,
      };
    }
    return n;
  }

  // Exceptions: what is missing or inferred, named — never silently
  // filled. A missing factor blocks and names the factor.
  function fieldExceptions(field, provision, normalized) {
    var out = [];
    if (provision && provision.note && /inferred:/i.test(provision.note)) out.push(provision.note);
    if (provision && provision.status === 'present' && !normalized) out.push('factor missing: structured reading');
    if (field === 'accruedBenefitFormula' && normalized && (!normalized.tiers || !normalized.tiers.length)) out.push('factor missing: tiers');
    if (field === 'earlyRetirementAdjustment' && normalized && (!normalized.adjustments || !normalized.adjustments.length)) out.push('factor missing: adjustments');
    if (field === 'preRetirementDeathBenefit' && normalized && !normalized.percentStated) out.push('percent not stated');
    if ((field === 'mandatoryEECContributions' || field === 'voluntaryEEC') && normalized && normalized.discontinued && !normalized.discontinuedDate) out.push('factor missing: discontinuedDate');
    return out;
  }

  function recordGroups(field, provision, normalized) {
    var groups = [];
    if (normalized && normalized.adjustments) {
      normalized.adjustments.forEach(function (s) { if (s.group) groups.push(s.group); });
    }
    var op = (provision && provision.operativeText) || '';
    var gm = op.match(/\b(hourly|salaried|bargaining unit|non-bargaining|union|non-union)\b\s*(?:group|participants|employees)?/gi) || [];
    gm.forEach(function (g) {
      var w = g.trim().replace(/\s+(group|participants|employees)$/i, '');
      w = w.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
      if (groups.indexOf(w) < 0) groups.push(w);
    });
    return sortedUnique(groups);
  }

  function recordDates(provision, normalized, opts) {
    var scrape = getScrape();
    var operativeDate = null;
    if (provision && provision.operativeText && scrape && scrape.parseDate) {
      operativeDate = scrape.parseDate(provision.operativeText);
    }
    return {
      effectiveDate: (opts && opts.effectiveDate) || null,
      operativeDate: operativeDate,
      discontinuedDate: (normalized && normalized.discontinuedDate) || null,
    };
  }

  function recordAlternatives(field, provision, normalized) {
    if (field === 'normalRetirementAgeService' && normalized && normalized.alternatives) {
      return normalized.alternatives.map(function (a) {
        if (a.kind === 'age') return 'age ' + a.value;
        if (a.kind === 'anniversary') return a.value + 'th anniv. ' + (a.basis || 'participation');
        if (a.kind === 'service') return a.value + ' yrs service';
        return String(a.value);
      });
    }
    // An ambiguous provision's rival values, from the scraper's note
    // ("value A vs value B — disagree; ...").
    if (provision && provision.status === 'ambiguous' && provision.note) {
      var head = provision.note.split(' — ')[0];
      if (head.indexOf(' vs ') >= 0) return head.split(' vs ');
    }
    return [];
  }

  // One contract record per provision per document (the output contract
  // the validation builder consumes — keep this shape exactly).
  function buildRecord(field, provision, opts) {
    var normalized = normalizeField(field, provision);
    var conditions = extractConditions(provision);
    return {
      field: field,
      documentIndex: (opts && opts.docIndex) || 0,
      status: provision.status,
      value: provision.value || null,
      normalized: normalized,
      conditions: conditions,
      operativeText: provision.operativeText || null,
      groups: recordGroups(field, provision, normalized),
      dates: recordDates(provision, normalized, opts),
      exceptions: fieldExceptions(field, provision, normalized),
      alternatives: recordAlternatives(field, provision, normalized),
      citation: provision.citation || null,
      sourceText: provision.sourceText || null,
    };
  }

  // Stage 4 — cross-document reconciliation input. The comparison input
  // is the reconciliation KEY: the canonical normalized operative rule
  // plus its sorted conditions. Two documents agree on a provision when
  // their keys are equal; the operative text is carried alongside as the
  // human tie-break (wording can differ while the rule is the same).
  // Canonical means the CLASSIFIED rule, not the verbatim spelling: the
  // NRD wording ("coincident with" vs "coinciding with") is kept
  // verbatim in the record, but the key uses only the wording class —
  // otherwise a spelling variant would read as an amendment. (A
  // reworded less-than-period rule, whose semantics are not structured,
  // stays in the key: a false difference is safer than a missed one.)
  // This layer does NOT assign unchanged/amended/superseded/
  // carry-forward — that is the reconciliation layer's job, using
  // these keys.
  function reconciliationKey(record) {
    var norm = record.normalized;
    if (norm && norm.wordingClass) {
      norm = Object.assign({}, norm);
      delete norm.wording;
    }
    return stableStringify({ normalized: norm, conditions: sortedUnique(record.conditions || []) });
  }

  function buildReconciliationInput(records) {
    return (records || []).map(function (r) {
      return { field: r.field, key: reconciliationKey(r), value: r.value, status: r.status, operativeText: r.operativeText };
    });
  }

  // Stage 5 — citation verification. Every present provision must have
  // a document, a section and a supporting quote. A PDF page must be a
  // real number; a DOCX or pasted text has no pages, so page null is
  // reported, never fabricated. Issues are reported, not fixed here.
  function verifyCitations(records, opts) {
    var kind = (opts && opts.kind) || 'text';
    var issues = [];
    (records || []).forEach(function (r) {
      if (r.status !== 'present') return;
      var found = [];
      var c = r.citation;
      if (!c) found.push('citation missing');
      else {
        if (!c.document) found.push('document missing');
        // An explicit-absence reading ("None", "N/A" with no section)
        // is document-level negative evidence: there is no section or
        // quote to cite, and inventing one would be fabrication. The
        // document check above still applies.
        var absence = (r.value === 'None' || r.value === 'N/A') && !c.section;
        if (!absence) {
          if (!c.section) found.push('section missing');
          if (!c.text) found.push('supporting quote missing');
          if (kind === 'pdf' && (c.page === null || c.page === undefined)) found.push('page missing for PDF');
        }
        if (kind === 'pdf' && c.page !== null && c.page !== undefined && typeof c.page !== 'number') found.push('page is not a number');
      }
      if (found.length) issues.push({ field: r.field, issues: found });
    });
    return { checked: (records || []).filter(function (r) { return r.status === 'present'; }).length, ok: issues.length === 0, issues: issues };
  }

  // Stage 6 — human review queue: ambiguous and missing provisions go
  // to a human; nothing here is auto-resolved.
  function buildReviewQueue(records) {
    var q = { ambiguous: [], missing: [] };
    (records || []).forEach(function (r) {
      if (r.status === 'ambiguous') q.ambiguous.push(r.field);
      if (r.status === 'missing') q.missing.push(r.field);
    });
    return q;
  }

  // Stage 7 — R5 output: run all stages over one document's text.
  // opts: {documentName, docIndex, kind ('pdf'|'docx'|'text'),
  // imageViewerDocumentNumber, effectiveDate, nlp, firstPage}.
  function runPipeline(text, opts) {
    opts = opts || {};
    var found = identifyProvisions(text, opts);
    var records = Object.keys(found.provisions).map(function (field) {
      return buildRecord(field, found.provisions[field], opts);
    });
    var citations = verifyCitations(records, opts);
    return {
      document: opts.documentName || 'Document',
      documentIndex: opts.docIndex || 0,
      records: records,
      reconciliation: buildReconciliationInput(records),
      citations: citations,
      reviewQueue: buildReviewQueue(records),
      stats: found.stats,
    };
  }

  var api = {
    runPipeline: runPipeline,
    identifyProvisions: identifyProvisions,
    extractConditions: extractConditions,
    normalizeField: normalizeField,
    buildRecord: buildRecord,
    buildReconciliationInput: buildReconciliationInput,
    reconciliationKey: reconciliationKey,
    verifyCitations: verifyCitations,
    buildReviewQueue: buildReviewQueue,
    stableStringify: stableStringify,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') globalThis.R5Pipeline = api;
})();
