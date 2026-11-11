// Missing-items scraper prompt — plain JavaScript, no modules, no fetch.
//
// After the deterministic scraper runs, some provisions are still
// "missing" (no pattern matched them). This module builds a scraper
// prompt targeted at ONLY those missing items: the LLM answers just the
// listed items, one per document, and returns a PARTIAL JSON
// (documentColumns + only the listed provision fields) that the app
// merges into the data already loaded — it never replaces it, and it
// never overwrites a value the app already has (see mergePartialR5Json
// in flexImport.js).
//
// The prompt text comes from prompts/r5-missing-items-prompt.md, embedded
// in the single HTML file as MISSING_ITEMS_PROMPT_TEMPLATE by
// scripts/build_single_file.py. The template carries two placeholders:
// {{MISSING_ITEMS}} (the grouped list below) and {{MISSING_COUNT}}
// (the number of missing (field, document) pairs).
//
// Exposes globalThis.R5MissingPrompt in the browser and module.exports in
// Node (tests).

/* Collect the (field, document) pairs whose answer status is "missing".
   data is R5-shaped JSON (planMetadata / coverPage / documentColumns /
   provisions); questions is ITEM_QUESTIONS (n, field, question), in order.
   Returns {total, pairs, byDoc} where byDoc groups the missing items by
   document column, oldest first. Never throws on a missing/odd shape —
   a field with no entry, or an entry shorter than the document count,
   counts as missing for the absent slots (never guessed). */
function missingItemsCollect(data, questions) {
  var out = { total: 0, pairs: [], byDoc: [] };
  if (!data || typeof data !== 'object') return out;
  var qs = Array.isArray(questions) ? questions : [];
  var docCount = (data.documentColumns && Array.isArray(data.documentColumns))
    ? Math.max(1, data.documentColumns.length) : 1;
  var prov = (data.provisions && typeof data.provisions === 'object') ? data.provisions : {};
  var byDocMap = {};
  qs.forEach(function (q) {
    var entry = prov[q.field];
    var list = Array.isArray(entry) ? entry
      : (entry && typeof entry === 'object' ? [entry] : []);
    for (var di = 0; di < docCount; di++) {
      var ans = list[di];
      var status = (ans && typeof ans === 'object' && typeof ans.status === 'string') ? ans.status : 'missing';
      if (status !== 'missing') continue;
      var item = { n: q.n, field: q.field, question: q.question };
      out.pairs.push({ field: q.field, docIndex: di });
      out.total++;
      if (!byDocMap[di]) {
        var col = (data.documentColumns && data.documentColumns[di]) || {};
        byDocMap[di] = {
          docIndex: di,
          docName: col.documentName || ('Document ' + (di + 1)),
          effectiveDate: col.effectiveDate || '',
          items: [],
        };
      }
      byDocMap[di].items.push(item);
    }
  });
  /* byDoc in document order (index 0 = D1). */
  Object.keys(byDocMap).map(function (k) { return parseInt(k, 10); }).sort(function (a, b) { return a - b; })
    .forEach(function (di) { out.byDoc.push(byDocMap[di]); });
  return out;
}

/* Fill the template with the missing items, grouped by document.
   Returns the filled prompt text, or null when there is nothing missing
   (the UI must not offer the download then). The template is expected
   to carry {{MISSING_ITEMS}} and {{MISSING_COUNT}}; if a placeholder is
   absent, the list is appended at the end instead of silently producing
   a prompt that lists nothing. */
function missingItemsBuildPrompt(template, data, questions) {
  var found = missingItemsCollect(data, questions);
  if (!found || found.total === 0) return null;
  if (typeof template !== 'string' || !template) return null;
  var lines = [];
  found.byDoc.forEach(function (doc) {
    lines.push('### Document D' + (doc.docIndex + 1) + ' — ' + doc.docName +
      (doc.effectiveDate ? ' (effective ' + doc.effectiveDate + ')' : ''));
    doc.items.forEach(function (it) {
      lines.push(it.n + ') ' + it.question + ' [' + it.field + ']');
    });
    lines.push('');
  });
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  var listText = lines.join('\n');
  var out = template.split('{{MISSING_COUNT}}').join(String(found.total));
  if (out.indexOf('{{MISSING_ITEMS}}') >= 0) {
    out = out.split('{{MISSING_ITEMS}}').join(listText);
  } else {
    out = out + '\n\n' + listText + '\n';
  }
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    missingItemsCollect: missingItemsCollect,
    missingItemsBuildPrompt: missingItemsBuildPrompt,
  };
}
if (typeof globalThis !== 'undefined') {
  globalThis.R5MissingPrompt = {
    missingItemsCollect: missingItemsCollect,
    missingItemsBuildPrompt: missingItemsBuildPrompt,
  };
}
