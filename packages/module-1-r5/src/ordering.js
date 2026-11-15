/* Document ordering for the R5 Plan Summary (v0.9.0, P1-1).
 * v0.11.0: + P1 document classification + P1 minor amendments.
 * (The first line above is the build script's region marker —
 * scripts/build_single_file.py matches it exactly. Do not change it.)
 *
 * Pure function: which documents belong in the R5, in what order.
 * Applies plan-summary-rules.txt (2023-08-03):
 *  - First column = the oldest (by effective date) full plan document
 *    with provisions in effect at least five years before the earlier
 *    of BPD and DOPT.
 *  - Subsequent columns = amendments with significant changes, in
 *    chronological order; full restatements are summarized.
 *  - Minor amendments are recorded in footnotes, not as columns.
 *  - Earlier provisions are documented only if they affect a
 *    separated vested employee or a majority owner in the plan
 *    population at DOPT.
 *  - Non-governing documents (SPD, AVR, CBA, minutes) are included
 *    only as needed to clarify provisions or establish dates.
 *  - A prototype plan document and its adoption agreement are cited
 *    together.
 *
 * The function NEVER silently sorts: when a relevant date is unknown
 * or conflicting, `ordered` keeps the input order and
 * `needsConfirmation` is true with reasons. Nothing is silently
 * dropped: excluded documents are listed in `excluded` with a reason
 * each, and minor amendments in `footnoteDocuments`.
 *
 * Columns carry (all optional except the name):
 *   documentName, documentType, effectiveDate, adoptionDate,
 *   significantChange (true/false/null), minorChange (true/false),
 *   materialityUncertain (true/false), materialityConfirmed
 *   (true/false), minorChangeSummary (short STE 100 text or null),
 *   affectsSeparatedVested (true/false/null),
 *   affectsMajorityOwner (true/false/null),
 *   dates (v1.4.0 per-date model; dates.effective.conflict names a
 *   disagreement over the effective date).
 * opts: { bpd, dopt, includeNonGoverning } — bpd/dopt (ISO dates)
 * set the five-year window; includeNonGoverning is a list of column
 * indices or document names to include despite a non-governing type.
 *
 * Document-type vocabulary (v0.11.0, schema v1.6.0): the ONLY type
 * names are DOCUMENT_TYPES below — the schema enum, i.e. the
 * vocabulary the classifier / ordering code already knew, plus
 * adoption agreement. No new type name is coined here. Use
 * normalizeDocumentType to read a type, never a second spelling.
 * reclassifyDocument is the ONE place a type change is made: it
 * validates the new type, recomputes the ordering, and returns the
 * audit entry — the caller (review.ts applyDocumentTypeChange, the
 * app's save handler) invalidates approvals from its result.
 */
(function () {
  'use strict';

  var DOCUMENT_TYPES = ['full plan document', 'amendment', 'restatement', 'SPD', 'AVR', 'CBA', 'minutes', 'adoption agreement', 'prototype plan document', 'other'];
  var FULL_TYPES = ['fullplandocument', 'restatement', 'adoptionagreement', 'prototypeplandocument'];
  var NON_GOVERNING_TYPES = ['spd', 'avr', 'cba', 'minutes', 'other'];

  function normType(t) {
    if (t === null || t === undefined) return null;
    return String(t).toLowerCase().replace(/[\s_-]+/g, '');
  }

  /* Normalize a document-type value to the vocabulary, or null when
   * it is not a known type. Matching is case- and separator-
   * insensitive; an unknown string returns null, never a guessed
   * type. Plain-JS twin of types.ts normalizeDocumentType. */
  function normalizeDocumentType(value) {
    if (value === null || value === undefined) return null;
    var norm = String(value).toLowerCase().replace(/[\s_-]+/g, ' ').trim();
    for (var i = 0; i < DOCUMENT_TYPES.length; i++) {
      if (DOCUMENT_TYPES[i].toLowerCase() === norm) return DOCUMENT_TYPES[i];
    }
    return null;
  }

  /* True when the type establishes a full-document search (v1.5.0,
   * P0-3): full plan document, restatement, adoption agreement,
   * prototype plan document. Twin of types.ts isFullDocumentType. */
  function isFullDocumentType(value) {
    return FULL_TYPES.indexOf(normType(value)) >= 0;
  }

  /* Materiality of an amendment's change (v0.11.0, plan-summary-
   * rules.txt: subsequent columns are amendments with significant
   * changes; minor changes go in footnotes). Returns 'significant',
   * 'minor', 'uncertain', 'unknown', or 'notAmendment'. An uncertain
   * amendment — contradictory flags (minor AND significant), or the
   * reviewer flagged the materiality uncertain without confirming a
   * classification — is NEVER footnoted on a guess. Twin of
   * types.ts classifyAmendmentMateriality. */
  function classifyAmendmentMateriality(col) {
    if (!col) return 'unknown';
    if (normalizeDocumentType(col.documentType) !== 'amendment') return 'notAmendment';
    var minor = col.minorChange === true;
    var significant = col.significantChange === true;
    var sigFalse = col.significantChange === false;
    if (col.materialityUncertain === true && col.materialityConfirmed !== true) return 'uncertain';
    if (minor && significant) return 'uncertain';
    if (significant) return 'significant';
    if (minor || sigFalse) return 'minor';
    return 'unknown';
  }

  /* Footnote text for one minor amendment (v0.11.0). Names the
   * document, its effective / adoption dates, and the reviewer's
   * summary when one was recorded. When no summary was recorded the
   * footnote says so — never an invented summary, never a claim
   * about which provisions changed. */
  function minorAmendmentFootnoteText(entry) {
    if (!entry) return '';
    var parts = ['Minor amendment: ' + (entry.documentName || 'Unnamed document')];
    if (entry.effectiveDate) parts.push('effective ' + entry.effectiveDate);
    if (entry.adoptionDate) parts.push('adopted ' + entry.adoptionDate);
    var text = parts.join(', ') + '.';
    if (entry.minorChangeSummary && String(entry.minorChangeSummary).trim() !== '') {
      text += ' ' + String(entry.minorChangeSummary).trim();
    } else {
      text += ' No summary of the change recorded.';
    }
    if (entry.imageViewerDocumentNumbers && entry.imageViewerDocumentNumbers.length) {
      text += ' (Image Viewer: ' + entry.imageViewerDocumentNumbers.join(', ') + ')';
    }
    return text;
  }

  /* Reclassify one document's type (v0.11.0, P1 document
   * classification). The ONE place a type change is made: the new
   * type must be in the vocabulary (an unknown name is refused, never
   * coined or silently accepted), the ordering is recomputed on the
   * new columns, and the audit entry records old type, new type, and
   * what the recomputation changed (ordered / footnote / excluded
   * lists). Returns { columns, changed, oldType, newType, orderResult,
   * auditEntry } or { error } when the type or index is not usable.
   * The caller invalidates approvals from this result (review.ts
   * applyDocumentTypeChange) and re-runs the scraper for the full
   * governing-provision recalculation — the ordering result alone
   * cannot recompute provision lifecycles, which need the extraction
   * records (see the integrator note in the v0.11.0 report). */
  function reclassifyDocument(columns, docIndex, newType, opts) {
    var cols = Array.isArray(columns) ? columns : [];
    if (typeof docIndex !== 'number' || docIndex < 0 || docIndex >= cols.length) {
      return { error: 'No document at index ' + docIndex + ' — nothing reclassified.' };
    }
    var normalized = normalizeDocumentType(newType);
    if (normalized === null) {
      return { error: 'Unknown document type "' + String(newType) + '" — use one of: ' + DOCUMENT_TYPES.join(', ') + '.' };
    }
    var oldCol = cols[docIndex] || {};
    var oldType = oldCol.documentType || null;
    var before = orderDocuments(cols, opts);    var next = cols.map(function (c, i) {
      if (i !== docIndex) return c;
      var copy = {};
      Object.keys(c || {}).forEach(function (k) { copy[k] = c[k]; });
      copy.documentType = normalized;
      return copy;
    });
    var after = orderDocuments(next, opts);
    /* A case-only spelling difference is not a change. */
    var changed = normalizeDocumentType(oldType) !== normalized;
    var auditEntry = {
      docIndex: docIndex,
      documentName: oldCol.documentName || ('D' + (docIndex + 1)),
      field: 'documentType',
      from: oldType,
      to: normalized,
      orderedBefore: before.ordered.slice(),
      orderedAfter: after.ordered.slice(),
      footnoteBefore: before.footnoteDocuments.map(function (f) { return f.documentName; }),
      footnoteAfter: after.footnoteDocuments.map(function (f) { return f.documentName; }),
      excludedBefore: before.excluded.map(function (e) { return e.documentName; }),
      excludedAfter: after.excluded.map(function (e) { return e.documentName; }),
    };
    return { columns: next, changed: changed, oldType: oldType, newType: normalized, orderResult: after, auditEntry: auditEntry };
  }

  function normType(t) {
    if (t === null || t === undefined) return null;
    return String(t).toLowerCase().replace(/[\s_-]+/g, '');
  }

  function parseIso(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v !== 'string') return null;
    var m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var t = Date.UTC(y, mo - 1, d);
    var chk = new Date(t);
    if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return null;
    return t;
  }

  function effectiveOf(col) {
    if (col && col.effectiveDate) return parseIso(col.effectiveDate);
    if (col && col.dates && col.dates.effective && col.dates.effective.value) return parseIso(col.dates.effective.value);
    return null;
  }

  function adoptionOf(col) {
    if (col && col.adoptionDate) return parseIso(col.adoptionDate);
    if (col && col.dates && col.dates.adoption && col.dates.adoption.value) return parseIso(col.dates.adoption.value);
    return null;
  }

  function effectiveConflictOf(col) {
    if (col && col.dates && col.dates.effective && col.dates.effective.conflict) return col.dates.effective.conflict;
    return null;
  }

  function nameOf(col, i) {
    return (col && col.documentName) ? String(col.documentName) : ('D' + (i + 1));
  }

  /* Does a notApplicable answer carry a documented basis? (v1.5.0,
   * P0-3; plain-JS twin of the helper in scrape.js and types.ts.)
   * When `naBasis` is present it is authoritative: an explicit basis
   * counts when its text is non-empty; a document-search basis counts
   * only when the document type is established. Legacy / imported
   * answers without `naBasis` count on quoted supporting text, a
   * builder affirmative-evidence statement, or the reconciled
   * evidence statement in the note (the v1.4.0 contract in
   * review.ts). A bare audit line alone never counts.
   *
   * Completeness (v0.10.0, defect 4): when the source document
   * column is supplied (optional second argument) a document-search
   * basis — or a legacy basis with no structured naBasis — counts
   * only when that column records `readComplete: true`. An explicit
   * quoted sentence stands on its own. Without a column the v0.9.0
   * basis-only rule applies; the final gate always supplies the
   * column. Mirrors types.ts hasDocumentedNaBasis. */
  function hasDocumentedNaBasis(answer, documentColumn) {
    if (!answer || answer.status !== 'notApplicable') return false;
    var columnSupplied = documentColumn !== null && documentColumn !== undefined;
    var complete = !columnSupplied || documentColumn.readComplete === true;
    var b = answer.naBasis;
    if (b && typeof b.text === 'string' && b.text.trim() !== '') {
      if (b.kind === 'explicit') return true;
      if (b.kind === 'documentSearch' && b.documentTypeEstablished) return complete;
      return false;
    }
    if (answer.normalized && typeof answer.normalized.affirmativeEvidence === 'string' && answer.normalized.affirmativeEvidence.trim() !== '') return complete;
    if (typeof answer.sourceText === 'string' && answer.sourceText.trim() !== '') return complete;
    if (typeof answer.operativeText === 'string' && answer.operativeText.trim() !== '') return complete;
    if (answer.citation && typeof answer.citation.text === 'string' && answer.citation.text.trim() !== '') return complete;
    if (typeof answer.note === 'string' && answer.note.trim() !== '') return complete;
    return false;
  }

  function orderDocuments(columns, opts) {
    opts = opts || {};
    var cols = Array.isArray(columns) ? columns : [];
    var reasons = [];
    var excluded = [];
    var footnoteDocuments = [];
    var needsConfirmation = false;

    var cutoff = null;
    var bpd = parseIso(opts.bpd);
    var dopt = parseIso(opts.dopt);
    var ref = null;
    if (bpd !== null && dopt !== null) ref = Math.min(bpd, dopt);
    else if (bpd !== null) ref = bpd;
    else if (dopt !== null) ref = dopt;
    if (ref !== null) {
      var d = new Date(ref);
      d.setUTCFullYear(d.getUTCFullYear() - 5);
      cutoff = d.getTime();
    }

    var includeNonGov = {};
    (Array.isArray(opts.includeNonGoverning) ? opts.includeNonGoverning : []).forEach(function (v) {
      includeNonGov[String(v)] = true;
    });

    /* Classify each column: governing full document, amendment,
     * non-governing, or unknown type. Unknown types are included —
     * never silently dropped — because the type was not established. */
    var items = cols.map(function (col, i) {
      var type = normType(col && col.documentType);
      var kind = 'unknown';
      if (type !== null) {
        if (FULL_TYPES.indexOf(type) >= 0) kind = 'full';
        else if (type === 'amendment') kind = 'amendment';
        else if (NON_GOVERNING_TYPES.indexOf(type) >= 0) kind = 'nonGoverning';
      }
      return {
        index: i, col: col || {}, name: nameOf(col, i), kind: kind, type: type,
        effective: effectiveOf(col), adoption: adoptionOf(col),
        conflict: effectiveConflictOf(col),
        materiality: classifyAmendmentMateriality(col),
        affectsVested: (col && col.affectsSeparatedVested === true) ? true : ((col && col.affectsSeparatedVested === false) ? false : null),
        affectsOwner: (col && col.affectsMajorityOwner === true) ? true : ((col && col.affectsMajorityOwner === false) ? false : null),
      };
    });

    /* Inclusion. A document is excluded only on a stated ground, and
     * the exclusion is recorded — never silent. */
    var kept = [];
    items.forEach(function (it) {
      if (it.kind === 'nonGoverning' && !includeNonGov[String(it.index)] && !includeNonGov[it.name]) {
        excluded.push({ index: it.index, documentName: it.name, reason: 'Non-governing document (' + (it.type || 'unknown type') + ') — included only as needed to clarify provisions or establish dates.' });
        return;
      }
      /* Minor amendments go to footnotes, not columns — but ONLY
       * when the materiality is established minor. An amendment
       * whose materiality is uncertain (contradictory flags, or the
       * reviewer flagged it uncertain without confirming) keeps its
       * column and requires confirmation: it is never footnoted on
       * a guess, and never dropped. An amendment of unknown
       * materiality likewise keeps its column. */
      if (it.kind === 'amendment' && it.materiality === 'minor') {
        var src = it.col || {};
        footnoteDocuments.push({
          index: it.index, documentName: it.name,
          effectiveDate: (src.effectiveDate || null),
          adoptionDate: (src.adoptionDate || null),
          minorChangeSummary: (src.minorChangeSummary || null),
          imageViewerDocumentNumbers: (src.imageViewerDocumentNumbers || []),
          reason: 'Minor amendment — recorded in a footnote per plan-summary-rules.txt, not as a column.',
        });
        return;
      }
      if (it.kind === 'amendment' && it.materiality === 'uncertain') {
        needsConfirmation = true;
        reasons.push(it.name + ' is an amendment whose materiality is uncertain — confirm whether the change is minor (footnote) or significant (column) before it can be placed.');
      }
      kept.push(it);
    });

    /* Historical documents: a document whose provisions were
     * superseded before the five-year window (the next document's
     * effective date is before the cutoff) is documented only if it
     * affects a separated vested employee or a majority owner at
     * DOPT. Unknown relevance keeps the document, provisionally,
     * and requires confirmation. No BPD/DOPT given means no window
     * can be computed, so no document is filtered as historical. */
    if (cutoff !== null) {
      var byDate = kept.slice().sort(function (a, b) {
        if (a.effective === null && b.effective === null) return a.index - b.index;
        if (a.effective === null) return 1;
        if (b.effective === null) return -1;
        return a.effective - b.effective || a.index - b.index;
      });
      var stillKept = [];
      byDate.forEach(function (it, pos) {
        var next = byDate[pos + 1];
        var superseded = (next && next.effective !== null) ? next.effective : null;
        if (superseded !== null && superseded < cutoff) {
          if (it.affectsVested === true || it.affectsOwner === true) {
            stillKept.push(it);
          } else if (it.affectsVested === false && it.affectsOwner === false) {
            excluded.push({ index: it.index, documentName: it.name, reason: 'Historical document — provisions superseded before the five-year window, and it affects no separated vested employee or majority owner at DOPT.' });
          } else {
            needsConfirmation = true;
            reasons.push(it.name + ' is historical (provisions superseded before the five-year window) and whether it affects a separated vested employee or a majority owner is not established — confirm whether it belongs in the R5.');
            stillKept.push(it);
          }
        } else {
          stillKept.push(it);
        }
      });
      kept = stillKept;
    }

    /* Dates: unknown or conflicting effective dates mean the order
     * cannot be established — keep input order, never a guessed one. */
    var unknownDate = false;
    var conflictingDate = false;
    kept.forEach(function (it) {
      if (it.conflict) {
        conflictingDate = true;
        reasons.push(it.name + ' has a conflicting effective date (' + it.conflict + ') — its place in the order is not established.');
      } else if (it.effective === null) {
        unknownDate = true;
        reasons.push(it.name + ' has no effective date — its place in the order is not established.');
      }
    });

    /* Duplicate effective dates: broken by adoption date when both
     * are known and distinct; otherwise the tie is not established. */
    var byEff = {};
    kept.forEach(function (it) {
      if (it.effective === null) return;
      var k = String(it.effective);
      if (!byEff[k]) byEff[k] = [];
      byEff[k].push(it);
    });
    var duplicateTies = false;
    Object.keys(byEff).forEach(function (k) {
      var group = byEff[k];
      if (group.length < 2) return;
      var allAdoptionKnown = group.every(function (it) { return it.adoption !== null; });
      var distinctAdoption = allAdoptionKnown && (new Set(group.map(function (it) { return it.adoption; }))).size === group.length;
      if (!distinctAdoption) {
        duplicateTies = true;
        var effStr = new Date(group[0].effective).toISOString().slice(0, 10);
        reasons.push('Two documents share effective date ' + effStr + ' (' + group.map(function (it) { return it.name; }).join(' and ') + ') — their order is not established.');
      }
    });

    var ordered;
    if (unknownDate || conflictingDate) {
      /* Input order is the only order not invented. */
      ordered = kept.map(function (it) { return it.index; });
      needsConfirmation = true;
    } else {
      ordered = kept.slice().sort(function (a, b) {
        if (a.effective !== b.effective) return a.effective - b.effective;
        if (a.adoption !== null && b.adoption !== null && a.adoption !== b.adoption) return a.adoption - b.adoption;
        return a.index - b.index;
      }).map(function (it) { return it.index; });
      if (duplicateTies) needsConfirmation = true;
      /* Any reordering needs the actuary's confirmation. */
      var inputOrder = kept.map(function (it) { return it.index; });
      if (ordered.join(',') !== inputOrder.join(',')) {
        needsConfirmation = true;
        var byIndex = {};
        kept.forEach(function (it) { byIndex[it.index] = it; });
        reasons.push('The documents are not in effective-date order — reordering puts ' + ordered.map(function (i) { return byIndex[i].name; }).join(', ') + ' first.');
      }
    }

    /* First column must be the oldest applicable full plan document —
     * when the document types are known AND the effective dates are
     * known: with an unknown or conflicting date the order is already
     * unconfirmed, and the first-column check has nothing to check
     * against. An amendment or restatement effective earlier than the
     * oldest full plan document is a conflict; a run with no full
     * plan document at all cannot start from one. */
    var knownTypes = kept.some(function (it) { return it.kind !== 'unknown'; });
    if (knownTypes && !unknownDate && !conflictingDate) {
      var fullDocs = kept.filter(function (it) { return it.kind === 'full'; });
      if (fullDocs.length === 0) {
        needsConfirmation = true;
        reasons.push('No full plan document among the columns — the first column must be the oldest applicable full plan document.');
      } else {
        var oldestFull = fullDocs.slice().sort(function (a, b) {
          if (a.effective === null || b.effective === null) return a.index - b.index;
          return a.effective - b.effective || a.index - b.index;
        })[0];
        if (ordered.length && ordered[0] !== oldestFull.index) {
          needsConfirmation = true;
          reasons.push('The first column is ' + nameOf(cols[ordered[0]], ordered[0]) + ', not the oldest applicable full plan document (' + oldestFull.name + ').');
        }
        kept.forEach(function (it) {
          if (it.kind !== 'full' && it.effective !== null && oldestFull.effective !== null && it.effective < oldestFull.effective) {
            needsConfirmation = true;
            reasons.push(it.name + ' is effective before the oldest full plan document (' + oldestFull.name + ') — that order is not established.');
          }
        });
      }
    }

    return { ordered: ordered, needsConfirmation: needsConfirmation, reasons: reasons, excluded: excluded, footnoteDocuments: footnoteDocuments };
  }

  var api = {
    orderDocuments: orderDocuments, hasDocumentedNaBasis: hasDocumentedNaBasis,
    DOCUMENT_TYPES: DOCUMENT_TYPES, normalizeDocumentType: normalizeDocumentType,
    isFullDocumentType: isFullDocumentType,
    classifyAmendmentMateriality: classifyAmendmentMateriality,
    minorAmendmentFootnoteText: minorAmendmentFootnoteText,
    reclassifyDocument: reclassifyDocument,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') globalThis.R5Ordering = api;
})();
