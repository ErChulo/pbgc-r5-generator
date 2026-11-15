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
// v0.11.0 (P0): PDF page numbers. identifyProvisions applies the
// extractor's PdfPageMetadata once (see Stage 1): a verified page
// reaches the citation, an unverified one stays null. The page number
// is never computed anywhere else in this file.
// v0.9.0 (P0-2): the reconciliation itself is now here too, as a
// plain-JS port of review.ts reconcileProvision (Stage 4b), plus
// reconcileAllProvisions (the whole run), orderDocuments (fallback
// ordering by effective date) and hasDocumentedNaBasis (fallback
// N/A-basis check). Worker 1's orderDocuments / hasDocumentedNaBasis
// take precedence when the app carries them (resolveOrdering /
// resolveNaBasis). See docs/RECONCILIATION.md.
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

  // PDF page metadata (v0.11.0, P0) — the ONE shared shape for page
  // numbers, produced by R5Extract.extractFile (extract.js, v0.10.0)
  // and declared in types.ts as PdfPageMetadata:
  //   { firstTextPage, pageNumbering, pageVerified, pageTexts }
  // firstTextPage is the real page of the first page with text (null
  // when no page is known); pageNumbering is 'object' (page tree),
  // 'scan' (file-order estimate), 'stream-order' (content-stream
  // order) or 'unknown' (no reliable number); pageVerified is true
  // only for 'object'. A page number is trusted ONLY when
  // pageNumbering is 'object' AND pageVerified is true — the two must
  // agree, so a caller cannot mark a scan estimate verified by
  // setting one flag. Never compute a page number here from anything
  // else: the extractor is the single source, bindStep stores it
  // once, runScraper passes it once, and identifyProvisions applies
  // it once. An unknown page stays unknown (null), never a guessed
  // number (pbgc_calculation_defaults: a missing factor blocks and
  // names the factor — it is never filled silently).
  function normalizePdfPageMetadata(meta) {
    if (!meta || typeof meta !== 'object') return null;
    var first = (meta.firstTextPage === null || meta.firstTextPage === undefined) ? null : Number(meta.firstTextPage);
    if (first !== null && (isNaN(first) || first < 1)) first = null;
    else if (first !== null) first = Math.floor(first);
    var numbering = (meta.pageNumbering === 'object' || meta.pageNumbering === 'scan' || meta.pageNumbering === 'stream-order' || meta.pageNumbering === 'unknown') ? meta.pageNumbering : null;
    return {
      firstTextPage: first,
      pageNumbering: numbering,
      pageVerified: meta.pageVerified === true,
      pageTexts: Array.isArray(meta.pageTexts) ? meta.pageTexts : null,
    };
  }

  function pdfPagesVerified(meta) {
    var m = normalizePdfPageMetadata(meta);
    return !!m && m.pageNumbering === 'object' && m.pageVerified === true;
  }

  // Stage 1 — provision identification: scrapePlanText reads the plan.
  // opts carries the document's PdfPageMetadata (pageMetadata) and its
  // kind ('pdf' | 'docx' | 'text'). The scraper counts pages from
  // form feeds starting at opts.firstPage, and a one-page PDF has no
  // form feed at all — so after the scrape this function applies the
  // metadata once: a VERIFIED PDF citation with no page yet gets
  // firstTextPage (the one-page case: page 1, known from the page
  // tree, never invented); an UNVERIFIED PDF citation (scan,
  // stream-order, or unknown numbering, or no metadata at all) gets
  // page null, so no verified-looking citation is ever built on an
  // estimated page — verifyCitations then flags it ('page missing
  // for PDF') and the final gate blocks it until a reviewer verifies
  // the page or an edit supplies it. Non-PDF text has no pages; page
  // stays null. The page number is never computed anywhere else.
  function identifyProvisions(text, opts) {
    var scrape = getScrape();
    if (!scrape || !scrape.scrapePlanText) throw new Error('scraper unavailable (R5Scrape.scrapePlanText)');
    opts = opts || {};
    var kind = opts.kind || 'text';
    var meta = normalizePdfPageMetadata(opts.pageMetadata);
    var verified = kind === 'pdf' && pdfPagesVerified(meta);
    var scrapeOpts = Object.assign({}, opts, { firstPage: verified ? ((meta && meta.firstTextPage) || 1) : null });
    var found = scrape.scrapePlanText(text, scrapeOpts);
    if (kind === 'pdf' && found && found.provisions) {
      Object.keys(found.provisions).forEach(function (field) {
        var p = found.provisions[field];
        if (!p || !p.citation) return;
        if (verified) {
          if ((p.citation.page === null || p.citation.page === undefined) && meta && meta.firstTextPage !== null && meta.firstTextPage !== undefined) p.citation.page = meta.firstTextPage;
        } else {
          p.citation.page = null;
        }
      });
    }
    return found;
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
    // v0.9.0 (P0-2, Worker 1 integration): the N/A basis travels on
    // `naBasis` (Worker 1's contract in scrape.js: {kind: 'explicit' |
    // 'documentSearch', text, section, documentTypeEstablished}).
    // buildRecord carries it through untouched. It does NOT synthesize
    // affirmative evidence from the audit trail: a bare audit line
    // ("D1: no provision") is never a basis, and an unestablished
    // document search must stay visible as unestablished, so the
    // reconciliation layer downgrades it and the final gate blocks it.
    // The scraper itself sets normalized.affirmativeEvidence only when
    // the search is established (or the sentence is explicit).
    var conditions = extractConditions(provision);
    return {
      field: field,
      documentIndex: (opts && opts.docIndex) || 0,
      status: provision.status,
      value: provision.value || null,
      normalized: normalized,
      naBasis: provision.naBasis || null,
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

  // Stage 4b — cross-document reconciliation (v0.9.0, P0-2).
  //
  // The reconciliation itself lives in review.ts (reconcileProvision,
  // the TypeScript source of truth, docs/REVIEW_VALIDATION.md §A).
  // review.ts is NOT inlined into the single-file app, so this plain-JS
  // port runs the same rules inside the HTML. The port is kept in lock
  // step with review.ts and pipeline.test.ts cross-checks the two on
  // identical inputs. Two deliberate differences: an evidenced N/A
  // answer keeps its affirmative-evidence statement in `note`, so the
  // final-publication gate (hasDocumentedNaBasis, below) can check the
  // basis from the answer alone — review.ts leaves note null there;
  // and every answer carries `naBasis` through (review.ts has no
  // naBasis — Worker 1's N/A-basis contract in scrape.js), so the
  // final gate can see whether the search behind an N/A was
  // established.
  // The rules, per plan-summary-rules.txt (2023-08-03):
  //  (1) the governing provision is the one in the oldest applicable
  //      full plan; (2) later amendments apply in effective-date order;
  //  (3) an unchanged provision carries forward; (4) an applicable
  //      amendment that expressly changes a provision replaces it
  //      (earlier answers become superseded, still shown);
  //  (5) prior versions stay visible where they remain relevant to
  //      participant groups or historical periods (superseded answers
  //      are kept, with their own citations); (6) every change records
  //      its source evidence and effective date (the answer's citation
  //      + the document column's effective date); (7) an unresolved
  //      conflict (ambiguous in one document) is reported, never
  //      resolved by choosing a rule automatically.
  // An amendment that says nothing about a provision NEVER creates a
  // false missing or N/A in the effective summary: the governing rule
  // carries forward with a trace to its source document.
  function extractionComparisonKey(ext) {
    var rule = (ext.normalized && ext.normalized.operativeRule !== undefined && ext.normalized.operativeRule !== null)
      ? ext.normalized.operativeRule : (ext.operativeText || null);
    var ruleText = (rule !== null && rule !== undefined && String(rule).trim() !== '') ? String(rule).trim() : null;
    var conditions = (ext.normalized && ext.normalized.conditions) || ext.conditions || [];
    var condText = (conditions || []).map(function (c) { return String(c).trim(); }).filter(function (c) { return c !== ''; }).sort().join(' | ');
    var valueText = (ext.value !== null && ext.value !== undefined) ? String(ext.value).trim() : '';
    if (!ruleText && !condText && !valueText) return null;
    return JSON.stringify([ruleText !== null ? ruleText : valueText, condText]);
  }

  function hasAffirmativeAbsenceEvidence(ext) {
    var ev = ext.normalized && ext.normalized.affirmativeEvidence;
    if (ev !== null && ev !== undefined && String(ev).trim() !== '') return true;
    var texts = [ext.operativeText, ext.sourceText, ext.citation && ext.citation.text];
    for (var i = 0; i < texts.length; i++) {
      if (texts[i] !== null && texts[i] !== undefined && String(texts[i]).trim() !== '') return true;
    }
    return false;
  }

  function citationFromExtraction(ext) {
    var c = ext.citation;
    if (!c) return null;
    return {
      document: c.document !== undefined ? c.document : null,
      page: c.page !== undefined ? c.page : null,
      section: c.section !== undefined ? c.section : null,
      imageViewerDocumentNumber: c.imageViewerDocumentNumber !== undefined ? c.imageViewerDocumentNumber : null,
      text: (c.text !== undefined && c.text !== null) ? c.text : (ext.sourceText || null),
      effectiveDate: c.effectiveDate !== undefined ? c.effectiveDate : null,
    };
  }

  function auditFromExtraction(ext) {
    var c = ext.citation;
    var code = 'D' + (ext.documentIndex + 1);
    if (c && c.section) return [code + ' §' + c.section + ((c.page !== null && c.page !== undefined) ? ' p' + c.page : '')];
    if (c && c.document) return [code + ': ' + c.document];
    return [code + ': reconciled'];
  }

  function reconcileProvision(field, extractions) {
    var docs = (extractions || []).slice().sort(function (a, b) { return a.documentIndex - b.documentIndex; });
    var out = [];
    var governing = null;
    var governingNA = null;
    function markEarlierUnchangedSuperseded() {
      for (var i = 0; i < out.length; i++) {
        if (out[i].lifecycle === 'unchanged' || out[i].lifecycle === 'notApplicable') out[i].lifecycle = 'superseded';
      }
    }
    docs.forEach(function (ext) {
      var docName = (ext.citation && ext.citation.document) || ('D' + (ext.documentIndex + 1));
      var base = {
        status: ext.status,
        value: ext.value,
        citation: citationFromExtraction(ext),
        note: null,
        audit: auditFromExtraction(ext),
        naBasis: ext.naBasis || null,
      };
      if (ext.status === 'present') {
        var key = extractionComparisonKey(ext);
        if (key === null) {
          out.push(Object.assign({}, base, {
            status: 'missing', value: null, lifecycle: 'missing',
            note: 'Extraction gave no usable rule or value — treated as missing, never guessed.',
          }));
          return;
        }
        if (governingNA) {
          markEarlierUnchangedSuperseded();
          governingNA = null;
          governing = { key: key, documentIndex: ext.documentIndex, document: docName, value: ext.value, citation: base.citation };
          out.push(Object.assign({}, base, {
            lifecycle: 'amended',
            note: 'Provision added by this document; earlier documents record no such provision.',
          }));
          return;
        }
        if (!governing) {
          governing = { key: key, documentIndex: ext.documentIndex, document: docName, value: ext.value, citation: base.citation };
          out.push(Object.assign({}, base, { lifecycle: 'unchanged' }));
          return;
        }
        if (key === governing.key) {
          out.push(Object.assign({}, base, { lifecycle: 'unchanged' }));
          return;
        }
        markEarlierUnchangedSuperseded();
        governing = { key: key, documentIndex: ext.documentIndex, document: docName, value: ext.value, citation: base.citation };
        out.push(Object.assign({}, base, { lifecycle: 'amended' }));
        return;
      }
      if (ext.status === 'notApplicable') {
        // An unread document proves nothing about absence either: an
        // N/A claimed for a document that was not read at all is
        // downgraded to missing, like a bare claim with no evidence
        // (v0.10.0, defect 4 — mirrors the notRead guard on the
        // 'missing' branch below and the review.ts port).
        if (ext.notRead) {
          out.push(Object.assign({}, base, {
            status: 'missing', value: null, lifecycle: 'missing',
            note: 'This document was not read (no text extracted) — an N/A claim for an unread document proves nothing; treated as missing.',
          }));
          return;
        }
        if (!hasAffirmativeAbsenceEvidence(ext)) {
          if (governing) {
            out.push({
              status: 'present', value: governing.value, citation: governing.citation,
              note: 'N/A claimed without affirmative evidence — ignored; the rule from D' + (governing.documentIndex + 1) + ' still governs.',
              audit: auditFromExtraction(ext), lifecycle: 'unchanged',
              carriedForward: { fromDocumentIndex: governing.documentIndex, fromDocument: governing.document, value: governing.value },
            });
          } else if (governingNA) {
            out.push({
              status: 'notApplicable', value: 'N/A', citation: governingNA.citation || base.citation,
              note: 'N/A claimed without affirmative evidence — carried forward from the governing document instead.',
              audit: auditFromExtraction(ext), lifecycle: 'notApplicable',
              naBasis: governingNA.naBasis || null,
              carriedForward: { fromDocumentIndex: governingNA.documentIndex, fromDocument: governingNA.document, value: 'N/A' },
            });
          } else {
            out.push(Object.assign({}, base, {
              status: 'missing', value: null, lifecycle: 'missing',
              note: 'N/A claimed without affirmative evidence — treated as missing. Silence does not prove the plan has no such provision.',
            }));
          }
          return;
        }
        // Evidenced N/A: the plan has no such provision. The evidence
        // statement is kept in `note` (the one deliberate difference
        // from review.ts) so the final gate can check the basis from
        // the answer alone.
        var evidence = (ext.normalized && ext.normalized.affirmativeEvidence) || null;
        if (governing) markEarlierUnchangedSuperseded();
        governing = null;
        if (!governingNA) governingNA = { documentIndex: ext.documentIndex, document: docName, citation: base.citation, naBasis: ext.naBasis || null };
        out.push(Object.assign({}, base, {
          value: 'N/A', lifecycle: 'notApplicable',
          note: evidence ? String(evidence) : null,
        }));
        return;
      }
      if (ext.status === 'missing') {
        // A document that was not read at all (no text extracted, so
        // the scraper produced no record for this field) is silent
        // about nothing: its provisions stay missing and nothing is
        // carried forward into it. Carry-forward is only for a document
        // that was read and says nothing about the provision — an
        // unread document (an image-only PDF with no text layer) may
        // change the provision, and claiming otherwise would be a
        // guess. (v0.9.0, E13.)
        if (ext.notRead) {
          out.push(Object.assign({}, base, {
            value: null, lifecycle: 'missing',
            note: 'This document was not read (no text extracted) — the provision is unknown for this document; nothing carried forward.',
          }));
          return;
        }
        if (governing) {
          out.push({
            status: 'present', value: governing.value, citation: governing.citation,
            note: 'Carried forward: this document is silent about the provision; the rule from D' + (governing.documentIndex + 1) + ' still governs.',
            audit: auditFromExtraction(ext), lifecycle: 'unchanged',
            carriedForward: { fromDocumentIndex: governing.documentIndex, fromDocument: governing.document, value: governing.value },
          });
          return;
        }
        if (governingNA) {
          out.push({
            status: 'notApplicable', value: 'N/A', citation: governingNA.citation || base.citation,
            note: 'Carried forward: no such provision in the governing document; this document is silent.',
            audit: auditFromExtraction(ext), lifecycle: 'notApplicable',
            naBasis: governingNA.naBasis || null,
            carriedForward: { fromDocumentIndex: governingNA.documentIndex, fromDocument: governingNA.document, value: 'N/A' },
          });
          return;
        }
        out.push(Object.assign({}, base, { value: null, lifecycle: 'missing' }));
        return;
      }
      // 'ambiguous': keep the ambiguity, contribute no rule, change nothing.
      var altNote = (ext.alternatives && ext.alternatives.length > 0)
        ? 'Ambiguous in this document only — alternatives: ' + ext.alternatives.join('; ') + '. Needs explicit review.'
        : 'Ambiguous in this document only — needs explicit review.';
      out.push(Object.assign({}, base, { lifecycle: 'missing', note: altNote }));
    });
    return out;
  }

  // One pipeline record as a PerDocumentExtraction (the shape
  // reconcileProvision consumes). The comparison input is the
  // record's own reconciliation key — the canonical normalized
  // operative rule plus its conditions — so a rewording that does
  // not change the rule never reads as an amendment.
  function extractionFromRecord(record) {
    var norm = record.normalized || null;
    // The comparison input is the record's own reconciliation key —
    // the canonical normalized operative rule plus its conditions —
    // so a rewording that does not change the rule never reads as an
    // amendment. When the provision has no structured reading (a
    // sentence rule with no normalized form), the key would be empty
    // and every value would read as the same rule: fall back to the
    // operative text, then the value — the same fallback review.ts
    // uses. A false difference from a rewording is safer than a
    // missed amendment.
    var operativeRule = norm ? reconciliationKey(record) : (record.operativeText || record.value || null);
    return {
      field: record.field,
      documentIndex: record.documentIndex || 0,
      status: record.status,
      value: record.value,
      normalized: {
        operativeRule: operativeRule,
        conditions: (record.conditions || []).slice(),
        affirmativeEvidence: (norm && norm.affirmativeEvidence) || null,
      },
      conditions: (record.conditions || []).slice(),
      operativeText: record.operativeText || null,
      naBasis: record.naBasis || null,
      groups: record.groups || [],
      dates: record.dates || null,
      exceptions: record.exceptions || [],
      alternatives: record.alternatives || [],
      citation: record.citation || null,
      sourceText: record.sourceText || null,
    };
  }

  // Document ordering for reconciliation (fallback — Worker 1's
  // ordering.js defines orderDocuments; resolveOrdering below prefers
  // it when present). Columns are ordered by effective date, oldest
  // first (plan-summary-rules.txt: the first column is the oldest
  // full plan document). Returns { ordered, needsConfirmation,
  // reasons, excluded, footnoteDocuments }: `ordered` is the list of
  // input indexes in reconciliation order. Confirmation is required —
  // never a silent sort — when any effective date is missing, when two
  // documents share an effective date (their order is then
  // undetermined), or when the input order is not already
  // effective-date order. Undated documents keep INPUT order (the
  // coordinator's v0.9.0 integration decision, matching Worker 1):
  // sorting them last would be a silent sort of documents whose place
  // is not established. This fallback excludes nothing and footnotes
  // nothing — excluded/footnoteDocuments are always [] here; Worker
  // 1's helper supplies them when present.
  function orderDocuments(columns) {
    var cols = columns || [];
    var indexed = cols.map(function (c, i) { return { index: i, date: (c && c.effectiveDate) || null, name: (c && c.documentName) || ('D' + (i + 1)) }; });
    var reasons = [];
    indexed.forEach(function (it) {
      if (!it.date) reasons.push(it.name + ' has no effective date — its place in the order is not established.');
    });
    var seenDates = {};
    indexed.forEach(function (it) {
      if (!it.date) return;
      if (seenDates[it.date]) reasons.push('Two documents share effective date ' + it.date + ' (' + seenDates[it.date] + ' and ' + it.name + ') — their order is not established.');
      else seenDates[it.date] = it.name;
    });
    var inputOrder = indexed.map(function (it) { return it.index; });
    var anyMissing = indexed.some(function (it) { return !it.date; });
    var ordered;
    if (anyMissing) {
      ordered = inputOrder.slice();
    } else {
      var sorted = indexed.slice().sort(function (a, b) {
        if (a.date < b.date) return -1;
        if (a.date > b.date) return 1;
        return a.index - b.index;
      });
      ordered = sorted.map(function (it) { return it.index; });
      if (ordered.join(',') !== inputOrder.join(',')) {
        reasons.push('The documents are not in effective-date order — reordering puts ' + sorted.map(function (it) { return it.name; }).join(', ') + ' first.');
      }
    }
    return { ordered: ordered, needsConfirmation: reasons.length > 0, reasons: reasons, excluded: [], footnoteDocuments: [] };
  }

  // Prefer Worker 1's orderDocuments when the app carries it
  // (globalThis.R5Ordering.orderDocuments or a bare global), else
  // the fallback above. Never throws: a failing helper falls back
  // to the local order with the failure recorded as a reason.
  // opts is forwarded untouched ({ bpd, dopt, includeNonGoverning }):
  // without it the five-year historical filter in ordering.js can
  // never apply, because BPD/DOPT never reach the ordering call
  // (v0.11.0 integration: the pipeline used to call ordering with
  // no opts at all). The fallback ignores opts — it filters nothing.
  function resolveOrdering(columns, opts) {
    var fn = null;
    if (typeof globalThis !== 'undefined') {
      if (globalThis.R5Ordering && typeof globalThis.R5Ordering.orderDocuments === 'function') fn = globalThis.R5Ordering.orderDocuments;
      else if (typeof globalThis.orderDocuments === 'function') fn = globalThis.orderDocuments;
    }
    if (fn) {
      try {
        var r = fn(columns, opts);
        if (r && Array.isArray(r.ordered)) {
          return { ordered: r.ordered, needsConfirmation: !!r.needsConfirmation, reasons: r.reasons || [], excluded: r.excluded || [], footnoteDocuments: r.footnoteDocuments || [] };
        }
      } catch (e) {
        var fb = orderDocuments(columns);
        fb.reasons.unshift('Document ordering helper failed (' + (e && e.message ? e.message : String(e)) + ') — fell back to effective-date order.');
        fb.needsConfirmation = true;
        return fb;
      }
    }
    return orderDocuments(columns);
  }

  // Does a notApplicable answer carry a documented basis? (Fallback
  // for Worker 1's hasDocumentedNaBasis — resolveNaBasis below prefers
  // it when present, and this fallback mirrors its rules exactly.)
  // Worker 1's contract (scrape.js): naBasis is authoritative — an
  // 'explicit' basis, or a 'documentSearch' whose document type was
  // established, is sufficient; a search whose document type was
  // never established is recorded but NOT sufficient, and a bare audit
  // line ("D1: no provision") is never a basis. Legacy / imported
  // answers without naBasis count a builder affirmative-evidence
  // statement, quoted supporting text, or the reconciled evidence
  // statement in the note (the v1.4.0 contract in review.ts).
  //
  // Completeness (v0.10.0, defect 4): a search claims the WHOLE
  // document was searched, so when the source document column is
  // supplied (`documentColumn`, the third argument) a document-search
  // basis — or a legacy basis with no structured naBasis — counts
  // only when that column records `readComplete: true` (the reviewer
  // confirmed the document was read in full and its type is correct).
  // An explicit quoted sentence stands on its own. Without a column
  // the v0.9.0 basis-only rule applies; the final gate always
  // supplies the column. Mirrors types.ts hasDocumentedNaBasis.
  function hasDocumentedNaBasis(answer, extraction, documentColumn) {
    if (!answer || answer.status !== 'notApplicable') return false;
    var columnSupplied = documentColumn !== null && documentColumn !== undefined;
    var complete = !columnSupplied || documentColumn.readComplete === true;
    var b = answer.naBasis;
    if (b && typeof b.text === 'string' && b.text.trim() !== '') {
      if (b.kind === 'explicit') return true;
      if (b.kind === 'documentSearch' && b.documentTypeEstablished) return complete;
      return false;
    }
    if (extraction && extraction.normalized && extraction.normalized.affirmativeEvidence) return complete;
    if (answer.normalized && typeof answer.normalized.affirmativeEvidence === 'string' && answer.normalized.affirmativeEvidence.trim() !== '') return complete;
    if (typeof answer.sourceText === 'string' && answer.sourceText.trim() !== '') return complete;
    if (typeof answer.operativeText === 'string' && answer.operativeText.trim() !== '') return complete;
    if (answer.citation && typeof answer.citation.text === 'string' && answer.citation.text.trim() !== '') return complete;
    if (typeof answer.note === 'string' && answer.note.trim() !== '') return complete;
    return false;
  }

  function resolveNaBasis(answer) {
    try {
      if (typeof globalThis !== 'undefined') {
        if (globalThis.R5Ordering && typeof globalThis.R5Ordering.hasDocumentedNaBasis === 'function') return !!globalThis.R5Ordering.hasDocumentedNaBasis(answer);
        if (globalThis.R5Review && typeof globalThis.R5Review.hasDocumentedNaBasis === 'function') return !!globalThis.R5Review.hasDocumentedNaBasis(answer);
        if (typeof globalThis.hasDocumentedNaBasis === 'function') return !!globalThis.hasDocumentedNaBasis(answer);
      }
    } catch (e) { /* fall through to the fallback */ }
    return hasDocumentedNaBasis(answer);
  }

  // Reconcile every provision across the run's documents.
  // fields: the provision field names, in order. perDocRecords:
  // perDocRecords[docIndex] is the runPipeline records array for
  // that document (index = position in `columns`). columns: the
  // document columns (documentName, effectiveDate, …). opts:
  // { confirmedOrder, orderingOpts } — when the ordering needs
  // confirmation, the caller passes the confirmed ordered index list
  // instead of re-sorting silently; orderingOpts ({ bpd, dopt,
  // includeNonGoverning }) is forwarded to the ordering helper, so
  // the five-year historical filter applies whenever BPD/DOPT are
  // known (v0.11.0 integration).
  // Returns { provisions, order, conflicts, summary }: provisions is
  // { field: answers[] } in reconciliation (ordered) document order,
  // FOLLOWED by one answer per remaining column in column order —
  // the arrays are full-length (one answer per column), so a caller
  // never pads them. Footnote-only documents (minor amendments) are
  // not in order.ordered, but they were read: their answers come
  // from their OWN extraction records alone (single-document
  // reconciliation — no carry-forward into or out of a footnote, and
  // a governing rule never overwrites what the footnote document
  // itself says), so a footnote document's own stated provision
  // reads as its own value instead of padding as missing. Any other
  // document outside order.ordered (excluded: non-governing,
  // historical) keeps a synthetic missing — it contributes nothing
  // to the R5. order is the resolveOrdering result; conflicts lists
  // every unresolved conflict (ambiguous in one document) with its
  // field, document and note — reported, never auto-resolved;
  // summary counts carried-forward, amended, superseded and missing
  // answers. A document with no record for a field was not read (no
  // text extracted): its answer is a synthetic missing marked
  // `notRead`, and reconcileProvision never carries a governing rule
  // forward into it.
  function reconcileAllProvisions(fields, perDocRecords, columns, opts) {
    opts = opts || {};
    var order = opts.confirmedOrder
      ? { ordered: opts.confirmedOrder.slice(), needsConfirmation: false, reasons: [], excluded: opts.excluded || [], footnoteDocuments: opts.footnoteDocuments || [] }
      : resolveOrdering(columns, opts.orderingOpts);
    var cols = columns || [];
    // Footnote documents, by column position. Matched by document
    // name first (stable across the reordering runScraper applies
    // before reconciling); the entry's index is the fallback for
    // callers that never reordered.
    var footnoteByPos = {};
    (order.footnoteDocuments || []).forEach(function (f) {
      if (!f) return;
      var pos = -1;
      for (var i = 0; i < cols.length; i++) {
        if (f.documentName && cols[i] && cols[i].documentName === f.documentName) { pos = i; break; }
      }
      if (pos < 0 && typeof f.index === 'number' && f.index >= 0 && f.index < cols.length) pos = f.index;
      if (pos >= 0) footnoteByPos[pos] = f;
    });
    var orderedSet = {};
    order.ordered.forEach(function (i) { orderedSet[i] = true; });
    var extraPositions = [];
    for (var ci = 0; ci < cols.length; ci++) { if (!orderedSet[ci]) extraPositions.push(ci); }
    // One document's extraction for one field, as reconcileProvision
    // consumes it. pos is the answer's position in the returned
    // full-length array, so a carried-forward reference and the
    // D-number fallback name the same document the answer sits under.
    function extractionFor(field, docIndex, pos) {
      var records = perDocRecords[docIndex] || [];
      var rec = null;
      for (var i = 0; i < records.length; i++) { if (records[i].field === field) { rec = records[i]; break; } }
      if (!rec) {
        // No record: this document was not read (no text extracted),
        // so the scraper produced nothing for the field. `notRead`
        // marks it for reconcileProvision: silence cannot be
        // established for an unread document, so nothing is ever
        // carried forward into it — its answer stays missing.
        return { field: field, documentIndex: pos, status: 'missing', value: null, normalized: null, conditions: [], operativeText: null, groups: [], dates: null, exceptions: [], alternatives: [], citation: null, sourceText: null, notRead: true };
      }
      var ext = extractionFromRecord(rec);
      ext.documentIndex = pos;
      return ext;
    }
    var provisions = {};
    var conflicts = [];
    var summary = { carriedForward: 0, amended: 0, superseded: 0, missing: 0, ambiguous: 0, notApplicable: 0 };
    (fields || []).forEach(function (field) {
      var extractions = order.ordered.map(function (docIndex, pos) {
        return extractionFor(field, docIndex, pos);
      });
      var answers = reconcileProvision(field, extractions);
      // Answers come back in reconciliation order; the remaining
      // columns follow in column order (footnote documents with
      // their own records, anything else synthetic missing).
      var full = answers.slice();
      extraPositions.forEach(function (docIndex, ei) {
        var pos = order.ordered.length + ei;
        var a;
        if (footnoteByPos[docIndex]) {
          a = reconcileProvision(field, [extractionFor(field, docIndex, pos)])[0];
        } else {
          a = { status: 'missing', value: null, citation: null, note: null, audit: ['scraper: no text read'], lifecycle: 'missing' };
        }
        full.push(a);
      });
      provisions[field] = full;
      full.forEach(function (a, pos) {
        var docIndex = pos < order.ordered.length ? order.ordered[pos] : extraPositions[pos - order.ordered.length];
        if (a.carriedForward) summary.carriedForward++;
        if (a.lifecycle === 'amended') summary.amended++;
        if (a.lifecycle === 'superseded') summary.superseded++;
        if (a.status === 'missing') summary.missing++;
        if (a.status === 'ambiguous') {
          summary.ambiguous++;
          conflicts.push({ field: field, docIndex: docIndex, kind: 'ambiguous', detail: a.note || 'Ambiguous in this document only — needs explicit review.' });
        }
        if (a.status === 'notApplicable') summary.notApplicable++;
      });
    });
    return { provisions: provisions, order: order, conflicts: conflicts, summary: summary };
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
  // imageViewerDocumentNumber, effectiveDate, nlp, firstPage,
  // pageMetadata (PdfPageMetadata — the extractor's verified page
  // numbers; identifyProvisions applies it, see Stage 1)}.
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
    normalizePdfPageMetadata: normalizePdfPageMetadata,
    pdfPagesVerified: pdfPagesVerified,
    extractConditions: extractConditions,
    normalizeField: normalizeField,
    buildRecord: buildRecord,
    buildReconciliationInput: buildReconciliationInput,
    reconciliationKey: reconciliationKey,
    verifyCitations: verifyCitations,
    buildReviewQueue: buildReviewQueue,
    stableStringify: stableStringify,
    reconcileProvision: reconcileProvision,
    extractionFromRecord: extractionFromRecord,
    reconcileAllProvisions: reconcileAllProvisions,
    orderDocuments: orderDocuments,
    resolveOrdering: resolveOrdering,
    hasAffirmativeAbsenceEvidence: hasAffirmativeAbsenceEvidence,
    hasDocumentedNaBasis: hasDocumentedNaBasis,
    resolveNaBasis: resolveNaBasis,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') globalThis.R5Pipeline = api;
})();
