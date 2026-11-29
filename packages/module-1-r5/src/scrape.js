// Deterministic R5 scraper — plain JavaScript, no modules, no fetch.
//
// Reads plan document TEXT (pasted, or .txt/.md via FileReader) and
// returns one CaseResult per R5 item (61), in STE 100 minimal style.
//
// How it works (see docs/SCRAPER_PATTERNS.md for the verbiage sources):
//   1. Split text into sentences, tracking the plan section each came
//      from (headings like "5.01", "ARTICLE V", "§ 5.1").
//   2. Run compromise.js shape patterns when an `nlp` function is
//      passed in (#Value years of service, age #Value, #Value percent
//      of average compensation, money, ...), plus deterministic regex
//      rules for dates, numbers, fractions, and named phrases. The
//      regex rules are the backbone: the scraper still works with
//      nlp === null, at lower recall.
//   3. Each rule builds the STE 100 minimal value directly from the
//      captured numbers (age, years, percent, dollars, dates) —
//      nothing is copied verbatim, nothing is guessed.
//   4. No match -> status "missing" (never guessed). Two conflicting
//      values for one item -> "ambiguous" with both values in the note.
//      An explicit "no such provision" sentence -> "notApplicable".
//   5. Every present answer carries a citation code (D1 §x p? —
//      section from the heading, sentence number as the location when
//      the text has no page numbers) and a minimal audit entry.
//
// compromise.js is registered with the PBGC lexicon (lexicon.js) when
// available: nlp.addWords(PBGC_WORDS).
//
// Usage:
//   const { scrapePlanText } = require('./scrape.js');
//   scrapePlanText(text, { documentName, docIndex: 0, nlp });

var WORD_NUMBERS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, 'twenty-five': 25, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, 'sixty-five': 65, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100,
};

function numWord(s) {
  if (s === null || s === undefined) return null;
  // "five hundred", "one thousand", "one hundred" (OCR / written numbers)
  // "five hundred (500)" -> strip the parenthetical first.
  var words = String(s).toLowerCase().replace(/\(\d+\)/g, '').replace(/[^a-z0-9.\/ ]/g, '').trim().split(/\s+/);
  if (words.length === 2 && WORD_NUMBERS[words[0]] !== undefined && (words[1] === 'hundred' || words[1] === 'thousand')) {
    return WORD_NUMBERS[words[0]] * (words[1] === 'hundred' ? 100 : 1000);
  }
  var t = String(s).toLowerCase().replace(/[^a-z0-9.\/]/g, '');
  if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
  if (/^\d+\/\d+$/.test(t)) { var p = t.split('/'); return parseInt(p[0], 10) / parseInt(p[1], 10); }
  if (WORD_NUMBERS[t] !== undefined) return WORD_NUMBERS[t];
  // Compound numbers: "twenty-one" (hyphen) and "sixtyfive" (OCR merged a
  // hyphenated line break, e.g. "sixty- fifth" -> "sixtyfifth").
  var hyph = String(s).toLowerCase().replace(/[^a-z]/g, '').match(/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(one|two|three|four|five|six|seven|eight|nine)$/);
  if (hyph && WORD_NUMBERS[hyph[1]] !== undefined && WORD_NUMBERS[hyph[2]] !== undefined) {
    return WORD_NUMBERS[hyph[1]] + WORD_NUMBERS[hyph[2]];
  }
  var parts = String(s).toLowerCase().split(/[- ]+/);
  if (parts.length === 2 && WORD_NUMBERS[parts[0]] !== undefined && WORD_NUMBERS[parts[1]] !== undefined) {
    return WORD_NUMBERS[parts[0]] + WORD_NUMBERS[parts[1]];
  }
  // "one and one-half" -> 1.5 ; "one-half" -> 0.5
  var m = t.match(/^(\w+)andone-?half$/);
  if (m && WORD_NUMBERS[m[1]] !== undefined) return WORD_NUMBERS[m[1]] + 0.5;
  if (t === 'one-half' || t === 'onehalf') return 0.5;
  // Quarters, the same rule generally: "one and one-quarter" -> 1.25 ;
  // "two and three-quarters" -> 2.75 ; "three-quarters" -> 0.75.
  var q = t.match(/^(\w+)andone-?quarter$/);
  if (q && WORD_NUMBERS[q[1]] !== undefined) return WORD_NUMBERS[q[1]] + 0.25;
  if (t === 'one-quarter' || t === 'onequarter') return 0.25;
  var tq = t.match(/^(\w+)andthree-?quarters$/);
  if (tq && WORD_NUMBERS[tq[1]] !== undefined) return WORD_NUMBERS[tq[1]] + 0.75;
  if (t === 'three-quarters' || t === 'threequarters') return 0.75;
  return null;
}

// "1,000" / "1.5" / "five" / "1/15" anywhere in a string -> number or null.
function firstNumber(s) {
  if (!s) return null;
  var m = String(s).match(/(\d[\d,]*\.?\d*|\d+\/\d+|[a-z]+(?:-[a-z]+)?)/i);
  // try digit forms first
  var d = String(s).match(/(\d[\d,]*\.?\d*)/);
  if (d) return parseFloat(d[1].replace(/,/g, ''));
  var w = String(s).toLowerCase().match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-\s](?:one|two|three|four|five))?\b/);
  if (w) return numWord(w[0]);
  return null;
}

var MONTHS = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8, september: 9,
  sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
};
var MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseDate(s) {
  if (!s) return null;
  var m = String(s).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  m = String(s).match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})/i);
  if (m) return m[3] + '-' + ('0' + MONTHS[m[1].toLowerCase()]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  return null;
}

// Normalise OCR noise: ligatures, curly quotes, broken hyphens, extra space.
// Letter-only fixes for matching (never a silent change of a number or
// date): known OCR letter errors, and digits mis-read as letters ONLY in
// unambiguous numeric contexts ("l,OOO" -> "1,000", "so" in a table row is
// handled by the table parser). Hyphenated line breaks are re-joined.
function cleanText(t) {
  return String(t || '')
    .replace(/[ﬁﬂ]/g, function (c) { return c === 'ﬁ' ? 'fi' : 'fl'; })
    .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    // A soft hyphen at a line break ("attain­\nment") splits a word across
    // lines: remove the soft hyphen AND the break so the word rejoins
    // ("attainment"), before the plain soft-hyphen strip below. Without
    // this, "attain\nment" joins as "attain ment" and no pattern matches.
    .replace(/\u00ad\s*\n\s*/g, '')
    .replace(/\u00ad/g, '')
    .replace(/0£/g, 'of')
    .replace(/\bNOH-CONTRACT\b/g, 'NON-CONTRACT')
    .replace(/\{(\d)/g, '($1')
    .replace(/\{\s*(\d)/g, '($1')
    .replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')
    .replace(/\bCanpensation/g, 'Compensation')
    .replace(/\bCammi ttee/g, 'Committee')
    .replace(/\bmunber/g, 'number')
    .replace(/\bJess\b/g, 'less')
    .replace(/l,OOO/g, '1,000')
    .replace(/I ,000/g, '1,000')
    .replace(/\bSection S\.(\d)/g, 'Section 5.$1')
    // OCR splits section numbers ("3 . 4", "2 .1") and dates ("2/ 6/04")
    // with spaces around the separator; rejoin them so headings and
    // table rows parse. A space around a dot between two digits in plan
    // text is a broken number, never a sentence boundary. The rejoin is
    // SAME-LINE only ([ \t], never \s): a sentence-final period at the
    // end of a line ("... as provided in Section 4.03.\n4.02 Early
    // Retirement: ...") must NOT merge with the next line's section
    // number — that glued "4.03.4.02" used to become a phantom section
    // label, so the §4.02 sentences carried no usable section and the
    // block rule's citation had no supporting text (v0.8.0).
    .replace(/(\d)[ \t]*\.[ \t]*(\d)/g, '$1.$2')
    .replace(/(\d)\/[ \t]+(\d)/g, '$1/$2')
    .replace(/^(\s*\d+\.\d+)\s+(\d)(\s+")/gm, '$1$2$3')
    .replace(/([a-z])-\s*\n\s*([a-z])/g, '$1$2')
    .replace(/([a-z])- ([a-z])/g, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .replace(/\r\n?/g, '\n');
}

function splitSentences(text, nlp) {
  var out = [];
  if (nlp) {
    try {
      var arr = nlp(text).sentences().out('array');
      if (arr && arr.length) return arr.map(function (s) { return s.trim(); }).filter(Boolean);
    } catch (e) { /* fall through to regex */ }
  }
  String(text).split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/).forEach(function (s) {
    s = s.trim();
    if (s) out.push(s);
  });
  return out;
}

// Section headings: "5.01 Normal Retirement Benefit", "ARTICLE V - AMOUNT",
// "§ 5.1", "Section 3.2". Returns a short label like "5.01" or "Art V".
function headingSection(line) {
  // A plan section number is dotted ("5.01", "3.2"). A bare "Section 416"
  // or "Section 414(n)(6)" is an IRC cross-reference, NOT a plan section
  // — accepting it used to pollute every later citation with §416.
  var m = line.match(/^\s*(?:§|Section|Sec\.?)\s*(\d+\.\d+(?:\.\d+)*)\b/i);
  if (m) return m[1];
  m = line.match(/^\s*(\d+\.\d+)\s+[A-Z]/);
  if (m) return m[1];
  m = line.match(/^\s*ARTICLE\s+([IVXLCDM]+|\d+)\b/);
  if (m) return 'Art ' + m[1];
  m = line.match(/^\s*(\d+)\.\s+[A-Z][A-Z ]{3,}$/);
  if (m) return m[1];
  return null;
}

function makeSentence(text, section, sectionText, idx, page) {
  return { text: text, lower: text.toLowerCase(), section: section || null, sectionText: sectionText || '', index: idx, page: (page === undefined || page === null) ? null : page };
}

// --- STE 100 minimiser: strip filler from a free-text extraction -------
var FILLER = [
  /the plan provides that /g, /the plan defines /g, /under the plan/g,
  /as determined under the plan/g, /in the plan/g, /is defined as /g,
  /shall mean /g, /shall be /g,
];
function minimise(s) {
  var t = String(s || '').trim();
  FILLER.forEach(function (re) { t = t.replace(re, ''); });
  t = t.replace(/years of service/g, 'yrs service')
    .replace(/year of service/g, 'yr service')
    .replace(/ percent/g, '%')
    .replace(/per cent/g, '%')
    .replace(/first day of the month (coincident with or )?next following/g, '1st day of month after')
    .replace(/first day of the month following/g, '1st day of month after')
    .replace(/\s+/g, ' ').trim();
  t = t.replace(/^[a-z]/, function (c) { return c.toUpperCase(); });
  if (t && !/[.!?]$/.test(t)) t = t.replace(/\.$/, '');
  return t;
}

// --- compromise shape helpers -------------------------------------------
function compMatch(nlp, sentenceText, pattern) {
  if (!nlp) return '';
  try { return nlp(sentenceText).match(pattern).text() || ''; } catch (e) { return ''; }
}
function compNumbers(nlp, sentenceText) {
  if (!nlp) return [];
  try { return nlp(sentenceText).numbers().out('array') || []; } catch (e) { return []; }
}

// --- rule helpers ---------------------------------------------------------
// --- general number readers (v0.9.0) -------------------------------------
// Plan drafting writes the same number three ways — digits ("5"), a
// number-word with parenthetical digits ("five (5)"), and a number-word
// alone ("five") — and qualifies the service ("Year of Eligibility
// Service", "Years of Credited Service"). The readers below handle all
// three forms for ANY number-word numWord knows, never one plan's
// wording, and return null when the source does not support a reading —
// a missing value is safer than an incorrect one. Where a word and
// parenthetical digits disagree ("five (6) years"), no number is
// picked: the conflict is for the human.

// One number token: digits, a number-word, a tens+units compound
// ("twenty-one"), or a hundreds/thousands phrase ("one thousand",
// "fifteen hundred").
var NUMBER_TOKEN = '(?:\\d[\\d,]*(?:\\.\\d+)?|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\\s+(?:hundred|thousand)|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)';

// Years of service, in any of the three number forms, with any service
// qualifier ("eligibility", "participation", "credited", "vesting",
// "benefit") or none: "one (1) Year of Eligibility Service" -> 1,
// "ten (10) or more years of Service" -> 10, "five years of service"
// -> 5. With a qualifier, the number must attach to THAT kind of
// service: yearsOfServiceValue(text, 'vesting') reads "ten (10) Years
// of Vesting Service" as 10, never "fifteen (15) Years of Credited
// Service" in the same sentence as 15 vesting years. A rule that
// claims a kind's years must read that kind's years — the first
// "N years of ... service" in a sentence is not necessarily the
// kind the rule is about (Blond §4.02 lists credited-service years
// and vesting-service years in one sentence).
function yearsOfServiceMatch(text, qualifier) {
  // The qualifier alternatives share one "\s+": '(?:(?:eligibility|
  // participation)\s+)?service' — without the inner group the "\s+"
  // binds only to the last alternative, so "Year of Eligibility
  // Service" would not match a 'eligibility|participation' qualifier
  // (v0.11.3, R5-02/1). A single-word qualifier ('vesting') reads
  // exactly as before.
  var kind = qualifier
    ? '(?:(?:' + qualifier + ')\\s+)?service\\b'
    : '(?:eligibility\\s+|participation\\s+|credited\\s+|vesting\\s+|benefit\\s+)?service\\b';
  var re = new RegExp('(' + NUMBER_TOKEN + ')\\s*(?:\\(\\s*(\\d+)\\s*\\)\\s*)?(?:or more\\s+)?years?\\s+of\\s+' + kind, 'i');
  var m = String(text || '').match(re);
  if (!m) return null;
  // A match that is only the tail of a longer written number ("five
  // hundred" in "one thousand five hundred years of service") is a
  // fragment, never a reading: the number cannot be reconstructed, so
  // the match reports a conflict instead of a wrong value.
  var before = String(text || '').slice(0, m.index).replace(/\s+$/, '');
  if (new RegExp('(' + NUMBER_TOKEN + ')\\s*$', 'i').test(before)) {
    return { value: null, conflict: true, index: m.index, end: m.index + m[0].length };
  }
  var word = numWord(m[1]);
  var digits = m[2] !== undefined ? parseInt(m[2], 10) : null;
  if (word === null) return digits === null ? null : { value: digits, index: m.index, end: m.index + m[0].length };
  if (digits !== null && digits !== word) return { value: null, conflict: true, index: m.index, end: m.index + m[0].length };
  return { value: word, index: m.index, end: m.index + m[0].length };
}
function yearsOfServiceValue(text, qualifier) {
  var m = yearsOfServiceMatch(text, qualifier);
  return m ? m.value : null;
}

// Every "N Years of X Service" reading in the text, with its kind —
// the alternative collector shared by the sentence rules
// (ageServiceValue, v0.11.3 R5-02/3+4) and the §4.02 block rule. One
// reading per (number, kind), in document order, each with its span,
// so the connector between two readings ("or" vs "and") is read from
// the words between them, never assumed. The kind is the word the
// sentence names ('credited', 'vesting', 'benefit', 'eligibility',
// 'participation') or 'service' when it names none ("ten (10) years
// of Service"). Word-form years use the shared NUMBER_TOKEN reader,
// so "thirty (30)" reads as 30 — the old block rule's hardcoded
// (\d+|fifteen|ten) dropped it. "ofVesting" (no space after "of",
// Blond §4.02(c)) reads too. A word/digit disagreement in a reading
// ("fifteen (16)") is a conflict, never a pick, mirroring
// yearsOfServiceMatch: that reading contributes nothing. A match
// that is only the tail of a longer written number ("five hundred"
// in "one thousand five hundred years of service") is a fragment,
// never a reading.
function collectServiceAlternatives(text) {
  var low = String(text || '');
  var re = new RegExp('(' + NUMBER_TOKEN + ')\\s*(?:\\(\\s*([\\d,]+)\\s*\\)\\s*)?(?:or more\\s+)?years?\\s+of\\s*(?:(eligibility|participation|credited|vesting|benefit)\\s*)?service\\b', 'gi');
  var out = [], m;
  while ((m = re.exec(low)) !== null) {
    var before = low.slice(0, m.index).replace(/\s+$/, '');
    if (new RegExp('(' + NUMBER_TOKEN + ')\\s*$', 'i').test(before)) continue;
    var word = numWord(m[1]);
    var digits = m[2] !== undefined ? parseInt(m[2].replace(/,/g, ''), 10) : null;
    if (word === null && digits === null) continue;
    if (word !== null && digits !== null && digits !== word) continue;
    var n = word !== null ? word : digits;
    var kind = (m[3] || 'service').toLowerCase();
    var exists = false;
    for (var i = 0; i < out.length; i++) { if (out[i].n === n && out[i].kind === kind) { exists = true; break; } }
    if (!exists) out.push({ n: n, kind: kind, index: m.index, end: m.index + m[0].length });
  }
  return out;
}

// One service alternative, labelled as the block rule labels it: a
// named kind keeps its label ("15 yrs credited svc"), a bare reading
// stays "service" ("10 yrs service").
function serviceAlternativeLabel(y) {
  return y.n + ' yrs ' + (y.kind === 'service' ? 'service' : y.kind + ' svc');
}

// Hours of Service as a number: "1,000 Hours", "one thousand (1,000)
// Hours", "five hundred Hours". The PLURAL "Hours" is required: a
// singular "one (1) Hour of Service" is a de minimis threshold, not
// the crediting rule.
//
// The "of service" qualifier is required only when it is there to be
// read: eligibility sentences routinely leave it off ("completing one
// (1) Year of Eligibility Service with 1,000 hours"), where the
// service context is the sentence itself — a bare "N hours" is still
// Hours of Service, in digits ("1,000", "1000", "1,000 or more") or
// in words ("one thousand", "fifteen hundred", with or without
// parenthetical digits). Two guards keep the bare form honest:
//   - a qualified ("of service") reading anywhere in the text wins
//     over a bare one, so a schedule ("40 hours per week") never
//     beats the threshold ("1,000 Hours of Service");
//   - a bare "N hours per week/day/month" (or "N hours a week/day")
//     is a work schedule, not a threshold, and is never read.
// A word/digit disagreement ("five (6) Hours") is a conflict, never
// a pick: the match reports {value: null, conflict: true},
// mirroring yearsOfServiceMatch. A word-form match that is only the
// tail of a longer written number ("five hundred" in "one thousand
// five hundred hours") is a fragment, never a reading.
function hoursOfServiceMatch(text) {
  var low = String(text || '').toLowerCase();
  var cands = [];
  // Digits first: "1,000 Hours of Service", "(1,000) Hours",
  // "1,000 hours", "1,000 or more hours".
  var re = /\(?\s*([\d,]+)\s*\)?\s+(?:or more\s+)?hours(?:\s+of\s+service)?\b/gi;
  var m;
  while ((m = re.exec(low)) !== null) {
    var after = low.slice(re.lastIndex);
    if (isScheduleTail(after)) continue;
    var val = parseFloat(m[1].replace(/,/g, ''));
    if (m[0].charAt(0) === '(') {
      // A number-word before the parenthetical digits must agree
      // with them ("five (6) Hours" states two thresholds). Only a
      // word counts here: digits before the parens ("Section 5
      // (1,000) Hours") are not a word/digit disagreement.
      var before = low.slice(0, m.index).replace(/\s+$/, '');
      var wm = before.match(new RegExp('(' + NUMBER_TOKEN + ')\\s*$', 'i'));
      if (wm && /[a-z]/i.test(wm[1])) {
        var wv = numWord(wm[1]);
        if (wv !== null && wv !== val) return { value: null, conflict: true, index: m.index, end: m.index + m[0].length };
      }
    }
    cands.push({ value: val, index: m.index, end: m.index + m[0].length, qualified: /of\s+service/i.test(m[0]) });
  }
  // Words: "one thousand Hours", "one thousand (1,000) hours",
  // "fifteen hundred hours", "one thousand or more hours".
  var wre = new RegExp('(' + NUMBER_TOKEN + ')\\s*(?:\\(\\s*([\\d,]+)\\s*\\)\\s*)?(?:or more\\s+)?hours(?:\\s+of\\s+service)?\\b', 'gi');
  var w;
  while ((w = wre.exec(low)) !== null) {
    var afterW = low.slice(wre.lastIndex);
    if (isScheduleTail(afterW)) continue;
    var beforeW = low.slice(0, w.index).replace(/\s+$/, '');
    if (new RegExp('(' + NUMBER_TOKEN + ')\\s*$', 'i').test(beforeW)) continue;
    var wv2 = numWord(w[1]);
    if (wv2 === null) continue;
    if (w[2] !== undefined) {
      var dv = parseFloat(w[2].replace(/,/g, ''));
      if (dv !== wv2) return { value: null, conflict: true, index: w.index, end: w.index + w[0].length };
    }
    cands.push({ value: wv2, index: w.index, end: w.index + w[0].length, qualified: /of\s+service/i.test(w[0]) });
  }
  if (!cands.length) return null;
  // A qualified reading wins over a bare one; otherwise the first
  // reading in the text.
  var q = null;
  for (var i = 0; i < cands.length; i++) { if (cands[i].qualified) { q = cands[i]; break; } }
  return q || cands[0];
}

// The tail of a work schedule ("40 hours per week", "30 hours a
// day"), never an hours threshold.
function isScheduleTail(after) {
  return /^\s+per\s+(?:week|day|month)\b/.test(after) || /^\s+a\s+(?:week|day)\b/.test(after);
}

// A years/hours threshold phrase the readers could not resolve
// ("one thousand five hundred hours" — a longer written number no
// reader parses whole). Used by the eligibility rule: a condition the
// sentence states but no reader can reconstruct is declined, never
// silently dropped. A schedule ("40 hours per week") is not such a
// phrase.
function hasUnresolvedYearsPhrase(text) {
  var low = String(text || '').toLowerCase();
  var re = new RegExp('(' + NUMBER_TOKEN + ')\\s*(?:\\(\\s*[\\d,]+\\s*\\)\\s*)?(?:or more\\s+)?years?\\s+of\\s+(?:eligibility\\s+|participation\\s+|credited\\s+|vesting\\s+|benefit\\s+)?service\\b', 'i');
  return re.test(low);
}
function hasUnresolvedHoursPhrase(text) {
  var low = String(text || '').toLowerCase();
  var re = new RegExp('(?:' + NUMBER_TOKEN + '|[\\d,]+)\\s*(?:\\(\\s*[\\d,]+\\s*\\)\\s*)?(?:or more\\s+)?hours\\b', 'gi');
  var m;
  while ((m = re.exec(low)) !== null) {
    var after = low.slice(re.lastIndex);
    if (isScheduleTail(after)) continue;
    return true;
  }
  return false;
}
function hoursOfServiceNumber(text) {
  var m = hoursOfServiceMatch(text);
  return m ? m.value : null;
}

/* Does the text state a REDUCTION (as opposed to no reduction)?
 * "unreduced" contains "reduced", and "without reduction" contains
 * "reduction" — a bare /reduced|reduction/ test reads both as a
 * reduction, which made the early-unreduced rule (item 8) unable to
 * fire at all (E02). The unreduced-meaning phrases are stripped
 * first, so only a remaining "reduced" / "reduction" word counts.
 * "subsidized" is unreduced too (parseReductionSegments reads it as
 * a no-reduction segment), so it is stripped as well. */
function hasReductionWord(text) {
  var t = String(text || '').toLowerCase();
  t = t.replace(/unreduced|without reduction|no reduction|not reduced|subsidized/g, '');
  return /\breduced\b|\breduction\b/.test(t);
}

// A percent written in words, with no parenthetical digits: "five
// percent" -> 5, "one and one-half percent" -> 1.5, "one and
// one-quarter percent" -> 1.25, "seventy-five percent" -> 75. The
// alternation lists the longest phrases first, so "one and one-half"
// is never read as "one". A phrase numWord cannot parse returns null —
// missing/ambiguous for the human, never a rounded guess.
var WORD_PERCENT_ALT = 'one and one-half|two and one-half|three and one-half|one and one-quarter|two and one-quarter|three and one-quarter|one and three-quarters|two and three-quarters|three and three-quarters|one-half|one-quarter|three-quarters|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:-(?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|one hundred';

// A percent (digits or words) followed by `contextSource` (a regex
// source fragment for what must follow the percent, e.g. "of\\s+..."
// or "per year"). Returns {percent, match} or null. The digit form
// wins when present ("fifty percent (50%)" reads 50 from the digits);
// the word form is read only when no digits state the percent.
function matchPercent(text, contextSource) {
  var re = new RegExp('((?:\\d+(?:\\.\\d+)?)|' + WORD_PERCENT_ALT + ')\\s*(?:%|percent)' + (contextSource ? '\\s*' + contextSource : ''), 'i');
  var m = String(text || '').match(re);
  if (!m) return null;
  var p = /^\d/.test(m[1]) ? parseFloat(m[1]) : numWord(m[1]);
  return p === null ? null : { percent: p, match: m };
}

// A percent anywhere in the text, digits or words — for callers whose
// context gate already ran (the sentence is about the provision).
function readPercent(text) {
  var pm = matchPercent(text, '');
  return pm ? pm.percent : null;
}

// --- N/A basis (v0.9.0, P0-3) --------------------------------------------
// An N/A answer carries its basis on `naBasis`:
//   { kind: 'explicit' | 'documentSearch',
//     text: the quoted sentence (explicit) or the search statement
//       (documentSearch: which terms were searched, in which document),
//     section: plan section of the explicit sentence, else null,
//     documentTypeEstablished: true when the source document is
//       established as a full plan document / restatement (or the basis
//       is an explicit sentence, which stands on its own). }
// A document-search basis whose document type was never established is
// RECORDED but not SUFFICIENT: the reviewer must confirm the document
// is a full plan document before the N/A can stand, and the
// reconciliation layer downgrades it (a bare absence claim is not
// affirmative evidence). hasDocumentedNaBasis is the gate helper:
// true only for a sufficient basis. A bare audit line ("D1: no
// provision") is never a basis.
//
// Completeness (v0.10.0, defect 4): a search claims the WHOLE document
// was searched, so when the source document column is supplied
// (optional second argument) a document-search basis — or a legacy
// basis with no structured naBasis — counts only when that column
// records `readComplete: true` (the reviewer confirmed the document
// was read in full and its type is correct). An explicit quoted
// sentence stands on its own and needs no confirmation. Without a
// column the v0.9.0 basis-only rule applies; the final gate always
// supplies the column. Mirrors types.ts hasDocumentedNaBasis.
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
  // Legacy / imported answers without naBasis: quoted supporting text,
  // a builder affirmative-evidence statement, or the reconciled
  // evidence statement in the note counts (the v1.4.0 contract in
  // review.ts). A bare audit line alone does not.
  if (answer.normalized && typeof answer.normalized.affirmativeEvidence === 'string' && answer.normalized.affirmativeEvidence.trim() !== '') return complete;
  if (typeof answer.sourceText === 'string' && answer.sourceText.trim() !== '') return complete;
  if (typeof answer.operativeText === 'string' && answer.operativeText.trim() !== '') return complete;
  if (answer.citation && typeof answer.citation.text === 'string' && answer.citation.text.trim() !== '') return complete;
  if (typeof answer.note === 'string' && answer.note.trim() !== '') return complete;
  return false;
}

function ageServiceValue(sent) {
  // "attained age 65 and completed 5 years of service" -> "Age 65; 5 yrs service"
  // Also: "his fifty-fifth (55) birthday", "on or after his 55th birthday".
  // Alternatives are collected with their kinds (v0.11.3, R5-02/3+4):
  // "age 45 and completing fifteen (15) Years of Credited Service or
  // ten (10) Years of Vesting Service" -> "Age 45; 15 yrs credited svc,
  // or 10 yrs vesting svc" — every alternative kept, kind-labelled,
  // joined with "or" when the sentence says "or". A bare "or" between
  // the age and the service ("age 55 or completing thirty Years of
  // Benefit Service") is kept as "Age 55 OR 30 yrs benefit svc": a
  // '; ' join there would flatten the OR into an AND and change who
  // qualifies. The age span is kept so the age/service connector is
  // read from the words between them in either order.
  var age = null, ageStart = null, ageEnd = null;
  // "sixty-five" must be tried before "sixty": "age sixty-five" otherwise
  // matches the "sixty" prefix and reports 60. The same holds for the
  // space form: "age sixty five" must read as the compound 65, not 60.
  var m = sent.lower.match(/age\s+(?:of\s+)?((?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ]?(?:one|two|three|four|five|six|seven|eight|nine)|sixty-five|forty-five|fifty-five|sixty|forty|fifty|\d+)\b/);
  if (m) { age = numWord(m[1]); ageStart = m.index; ageEnd = m.index + m[0].length; }
  if (age === null) {
    m = sent.lower.match(/attained the age of (forty-five|fifty-five|sixty-five|sixty|fifty|\d+)/);
    if (m) { age = numWord(m[1]); ageStart = m.index; ageEnd = m.index + m[0].length; }
  }
  if (age === null) {
    // "(62nd) birthday" / "(65th) birthday" / "62nd birthday": the
    // closing paren may follow the ordinal suffix (Blond §1.37 reads
    // "sixty-fifth (65th) birthday").
    m = sent.lower.match(/\(?(\d+)\)?\s*(?:st|nd|rd|th)\)?\s+birthday/);
    if (m) { age = parseInt(m[1], 10); ageStart = m.index; ageEnd = m.index + m[0].length; }
  }
  if (age === null) {
    // Word-form ordinal birthday: "sixty-fifth (65) birthday",
    // "sixty-second (62nd) birthday", "fifty fifth birthday",
    // "sixtyfifth birthday" (OCR merged hyphen). Any tens + ordinal
    // 1st–9th, read as a compound number — never a constant: a plan
    // with NRA 62 must read 62, never 65.
    m = sent.lower.match(/((?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ]?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth))\s*(?:\(\d+(?:st|nd|rd|th)?\))?\s+birthday/);
    if (m) {
      var card = m[1].toLowerCase()
        .replace('first', 'one').replace('second', 'two').replace('third', 'three')
        .replace('fourth', 'four').replace('fifth', 'five').replace('sixth', 'six')
        .replace('seventh', 'seven').replace('eighth', 'eight').replace('ninth', 'nine');
      age = numWord(card); ageStart = m.index; ageEnd = m.index + m[0].length;
    }
  }
  var alts = collectServiceAlternatives(sent.lower);
  if (age === null && !alts.length) return null;
  var svc = null;
  if (alts.length) {
    svc = serviceAlternativeLabel(alts[0]);
    for (var i = 1; i < alts.length; i++) {
      var between = sent.lower.slice(alts[i - 1].end, alts[i].index);
      svc += (/\bor\b/.test(between) ? ', or ' : '; ') + serviceAlternativeLabel(alts[i]);
    }
  }
  if (age === null) return svc;
  if (svc === null) return 'Age ' + age;
  var ageBetween = ageStart < alts[0].index
    ? sent.lower.slice(ageEnd, alts[0].index)
    : sent.lower.slice(alts[0].end, ageStart);
  return 'Age ' + age + (/\bor\b/.test(ageBetween) ? ' OR ' : '; ') + svc;
}

function hoursValue(sent) {
  // "at least one thousand (1,000) Hours of Service" — the digits sit in
  // parentheses; "1,000 Hours" also occurs bare; "one thousand Hours"
  // has no digits at all. The match must be the PLURAL "Hours": a
  // singular "one (1) Hour of Service" is a de minimis applicability
  // threshold (Blond §7.02(d) grandfather rule), not the crediting
  // rule — reading it as the rule invents "1 hrs".
  var n = hoursOfServiceNumber(sent.lower);
  if (n === null) return null;
  var period = sent.lower.match(/12-month|12 month|twelve-month|plan year|computation period/) ? '12-mo period' : null;
  return n.toLocaleString('en-US') + ' hrs' + (period ? ' in ' + period : '');
}

// First-day-of-month start rule reader: "first day of the (calendar)
// month coincident/coinciding with (or next following) X" / "first day
// of the month (next) following X" / "first day of the month coincident
// with X". Returns {cls, phrase} or null — the three wording classes
// are DIFFERENT provisions (defect 2) and are never collapsed into one
// value: 'coincidentOrNextFollowing', 'nextFollowing', 'coincident'.
// phrase is the wording as written in the source (whitespace
// normalised), so the classification is verifiable against the quote.
// "coincident" and "coinciding" are both accepted (Blond §1.38 uses
// "coincident"), and so is "calendar month".
function firstDayRuleKind(text) {
  // OCR noise in the extracted text swaps or drops words in the stock
  // phrase: Blond §1.38 reads "the first of day the month coincident
  // with or next following" (words swapped). Normalise the known
  // variants to the canonical phrase before matching — this only
  // affects the match, never the stored text or the value.
  var t = String(text || '')
    .replace(/\bfirst of day the (calendar )?month\b/i, 'first day of the month')
    .replace(/\bfirst of the (calendar )?month\b/i, 'first day of the month')
    .replace(/\b1st day of the (calendar )?month\b/i, 'first day of the month');
  var m = t.match(/first day of the (?:calendar )?month\s+(coincid\w+\s+with\s+or\s+next\s+following|coincid\w+\s+with|next\s+following|following)/i);
  if (!m) return null;
  var wording = m[1].toLowerCase().replace(/\s+/g, ' ');
  if (/or\s+next\s+following/.test(wording)) return { cls: 'coincidentOrNextFollowing', phrase: 'first day of the month ' + wording };
  if (/coincid/.test(wording)) return { cls: 'coincident', phrase: 'first day of the month ' + wording };
  return { cls: 'nextFollowing', phrase: 'first day of the month ' + wording };
}

// Age (digits) carried by a sentence's age reading, e.g. "Age 65; 5 yrs
// service" -> 65. The age comes from the document, never a constant.
function ageNumberFromValue(v) {
  if (!v) return null;
  var m = String(v).match(/Age (\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

// Actuarial-equivalence value reader, shared by the sentence rule
// (item 58) and the §1.02 / §2.1 block rule: mortality table + set-back
// (digits or words, optional parenthetical digit: "set back two (2)
// years", "set back 3 years") + interest rate. A table + rate without
// a set-back still reads ("UP-1984, 8%"); a bare "mortality table"
// with no rate reads the generic fallback. Returns the STE value or
// null (a bare mention of "Actuarial Equivalent" with no basis is not
// a value — e.g. "the Actuarial Equivalent of the Accrued Benefit").
function actuarialEquivalenceValue(text) {
  var t = String(text || '');
  var table = t.match(/(UP-1984|Unisex Pension 1984|1983 GAM|RP-2000|RP-2014|applicable mortality table)/i);
  var setback = t.match(/set\s+back\s+(one|two|three|four|five|six|\d+)\s*(?:\(\s*\d+\s*\))?\s*years?/i);
  var rate = t.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/i);
  if (table && rate) {
    var name = table[1].replace(/Unisex Pension 1984/i, 'UP-1984');
    var sb = '';
    if (setback) { var n = numWord(setback[1]); sb = n !== null ? ' set back ' + n + ' yrs' : ''; }
    return 'Actuarial equiv.; ' + name + sb + ', ' + rate[1] + '%';
  }
  if (/mortality table/i.test(t)) return 'Actuarial equiv.; plan mortality + rate';
  return null;
}

// --- structured parsers (v0.8.0 pipeline) ---------------------------------
// These parsers are the single source of truth for the structured
// (normalized) reading of a provision: the sentence/block rules use
// them to build the STE value, and pipeline.js reuses them to build
// the output-contract `normalized` object. They parse GENERAL pattern
// classes, never one plan's wording, and return null when the source
// does not support a reading — a missing value is safer than an
// incorrect one. Fractions are kept as exact numerator/denominator
// pairs (1/180 is never rounded to a decimal); numbers are numbers,
// dates are ISO, percentages are numbers.

function ordinal(n) {
  n = parseInt(n, 10);
  var lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return n + 'th';
  var last = n % 10;
  if (last === 1) return n + 'st';
  if (last === 2) return n + 'nd';
  if (last === 3) return n + 'rd';
  return n + 'th';
}

var ORDINAL_WORDS = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7,
  eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13,
  fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18,
  nineteenth: 19, twentieth: 20, thirtieth: 30, fortieth: 40, fiftieth: 50,
  sixtieth: 60, seventieth: 70, eightieth: 80, ninetieth: 90, hundredth: 100,
};

// An ordinal token as a number: "fifth" -> 5, "5" -> 5, "twenty-first"
// -> 21. A tens+units compound is tens + units ("twenty" is 20 via
// "twentieth", "first" is 1); a bare ordinal word is looked up
// directly. Returns null when the token is not an ordinal — never a
// partial read: the "first" inside "twenty-first" is not 1.
function ordinalWordValue(s) {
  var t = String(s || '').toLowerCase().trim();
  if (/^\d+$/.test(t)) return parseInt(t, 10);
  if (ORDINAL_WORDS[t] !== undefined) return ORDINAL_WORDS[t];
  var m = t.match(/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ](first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)$/);
  if (m) {
    var tens = ORDINAL_WORDS[m[1].replace(/y$/, 'ieth')];
    var units = ORDINAL_WORDS[m[2]];
    if (tens !== undefined && units !== undefined) return tens + units;
  }
  return null;
}

// Anniversary bases, as phrases in the words after "anniversary":
// the EARLIEST phrase in the window is the basis, so "the fifth
// anniversary of the Plan, or termination of employment if earlier"
// reads as a plan anniversary, not an employment one, and "the fifth
// anniversary of his participation in the Plan" reads as
// participation, not the later "Plan". "Became / becoming a
// Participant" names participation; a bare "Participant" does not —
// "the Participant's Entry Date" is an entry date, not participation.
var ANNIVERSARY_BASES = [
  { re: /\bentry date\b/, basis: 'entry date' },
  { re: /\bplan participation\b/, basis: 'participation' },
  { re: /\bparticipation\b/, basis: 'participation' },
  { re: /\bbec(?:ame|oming)\s+a\s+participant\b/, basis: 'participation' },
  { re: /\bemployment\b/, basis: 'employment' },
  { re: /\bservice\b/, basis: 'service' },
  { re: /\bplan\b/, basis: 'plan' },
];
function anniversaryBasisAfter(low, from) {
  var window = String(low || '').slice(from, from + 90);
  var best = null;
  ANNIVERSARY_BASES.forEach(function (c) {
    var m = window.match(c.re);
    if (m && (best === null || m.index < best.index)) best = { index: m.index, basis: c.basis };
  });
  return best ? best.basis : null;
}

// Word-form fraction: "one-fifteenth" -> {1,15}; "one-one-hundred-eightieth"
// -> {1,180}; "one hundred eightieth" -> {1,180}; "one-half" -> {1,2}.
// Digit fractions ("1/180") are parsed by the callers, not here.
function wordFraction(s) {
  var t = String(s || '').toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  if (t === 'one half') return { numerator: 1, denominator: 2 };
  var parts = t.split(' ');
  if (parts.length < 2) return null;
  var num = numWord(parts[0]);
  if (num === null) return null;
  var rest = parts.slice(1);
  var denom = 0, i = 0;
  if (rest.length >= 3 && numWord(rest[0]) !== null && rest[1] === 'hundred') {
    denom = numWord(rest[0]) * 100; i = 2;
  } else if (rest.length >= 2 && rest[0] === 'hundred') {
    denom = 100; i = 1;
  }
  var ord = ORDINAL_WORDS[rest[i]];
  if (ord === undefined) return null;
  denom += ord;
  if (denom <= 0) return null;
  return { numerator: num, denominator: denom };
}

// Condition clauses, verbatim from the source: "later of age 65 or the
// fifth anniversary of participation", "if the participant terminates
// before age 55", "provided that he has completed 5 years of service".
// Only clause openers that state a condition are read; a bare "after"
// or "before" in other wording is not a condition. Each clause is cut
// at the sentence end (or 160 chars) and returned as written.
function conditionPhrases(text) {
  var t = flat(String(text || ''));
  var out = [];
  var res = [
    /\blater of\b[^.]{1,160}/gi, /\bearlier of\b[^.]{1,160}/gi,
    /\bif\b[^.]{1,140}/gi, /\bprovided (?:that )?[^.]{1,140}/gi,
    /\bwhile\b[^.]{1,90}/gi, /\bunless\b[^.]{1,90}/gi,
    /\bupon\b[^.]{1,90}/gi, /\bsubject to\b[^.]{1,90}/gi,
    /\bfor (?:participants|employees) who\b[^.]{1,120}/gi,
    /\bin the event (?:that |of )?[^.]{1,110}/gi,
    /\bexcept (?:that |for |if )?[^.]{1,90}/gi,
    /\bon or after\b[^.]{1,90}/gi, /\bwithin\b[^.]{1,90}/gi,
  ];
  res.forEach(function (re) {
    var m;
    while ((m = re.exec(t)) !== null) {
      var c = m[0].replace(/\s+/g, ' ').trim().replace(/[,;]$/, '');
      if (c.length > 8 && out.indexOf(c) < 0 && out.length < 8) out.push(c);
    }
  });
  return out;
}

// Defect 1 — Normal Retirement Age alternatives. Parses "later of age
// 65 or the fifth anniversary of participation", "the sixty-fifth
// (65th) birthday or the tenth (10) anniversary of participation, if
// later", "earlier of age 62 or 30 years of service" — and the same
// structure in any wording: the anniversary basis may follow any
// intervening words ("his participation", "the date on which ... became
// a Participant", "commencement of participation", "his Entry Date",
// "the Plan"), the ordinal may be a compound ("twenty-first" is 21),
// and the length alternative may be participation or employment, not
// only service. Returns
// {basis: 'laterOf'|'earlierOf'|'anyOf', alternatives: [{kind, ...}]}
// or null when no alternative structure is present. A conjunctive
// "age 65 and 5 years of service" is NOT alternatives — it has no
// "or" / "later of" marker and falls through to ageServiceValue.
function parseRetirementAlternatives(text) {
  var t = flat(String(text || ''));
  var low = t.toLowerCase();
  var basis = null;
  if (/later of\b/.test(low)) basis = 'laterOf';
  else if (/earlier of\b/.test(low)) basis = 'earlierOf';
  else if (/\bif later\b/.test(low)) basis = 'laterOf';
  else if (/\bif earlier\b/.test(low)) basis = 'earlierOf';
  else if (/\bor\b/.test(low)) basis = 'anyOf';
  if (!basis) return null;
  var alternatives = [];
  function push(a) {
    if (a && !alternatives.some(function (x) { return JSON.stringify(x) === JSON.stringify(a); })) alternatives.push(a);
  }
  var age = ageNumberFromValue(ageServiceValue({ lower: low, text: t }));
  if (age !== null) push({ kind: 'age', value: age, age: age });
  // The anniversary alternative, in any wording: the ordinal may be
  // digits ("5th"), a word ("fifth"), a parenthetical ("fifth (5th)"),
  // or a tens+units compound ("twenty-first" — 21, never the "first"
  // inside it: the compound alternative is tried before the bare
  // ordinal words). The basis follows "anniversary of" after any
  // intervening words ("his", "the date on which ... became a
  // Participant", "commencement of") — the earliest basis phrase in
  // the words after "anniversary" is the basis (see
  // anniversaryBasisAfter). A word and parenthetical digits that
  // disagree ("fifth (6th)") state no number: that alternative is
  // skipped, never guessed. Every anniversary in the sentence is
  // read, not just the first.
  var ordinalAlt = Object.keys(ORDINAL_WORDS).join('|');
  var annRe = new RegExp('(\\d+|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ](?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)|' + ordinalAlt + ')\\s*(?:\\(\\s*(\\d+)\\s*(?:st|nd|rd|th)?\\s*\\))?\\s*(?:st|nd|rd|th)?\\s*anniversary\\b', 'gi');
  var am;
  while ((am = annRe.exec(low)) !== null) {
    var yrs = ordinalWordValue(am[1]);
    var paren = am[2] !== undefined ? parseInt(am[2], 10) : null;
    if (yrs === null) continue;
    if (paren !== null && paren !== yrs) continue;
    var annBasis = anniversaryBasisAfter(low, am.index + am[0].length);
    if (!annBasis) continue;
    push({ kind: 'anniversary', value: yrs, years: yrs, basis: annBasis });
  }
  // The service-length alternative, in any number form and with any
  // service kind — and with participation or employment in place of
  // service ("10 years of participation" is a length-of-participation
  // alternative, not a dropped one; it keeps its own kind, so it is
  // never rendered as service).
  var sm = low.match(new RegExp('(' + NUMBER_TOKEN + ')\\s*(?:\\(\\s*\\d+\\s*\\))?\\s*(?:or more\\s+)?years? of\\s+(?:(credited|vesting|benefit)\\s+)?(service|participation|employment)', 'i'));
  if (sm) {
    var sy = numWord(sm[1]);
    if (sy !== null) {
      if (sm[3] === 'participation') push({ kind: 'participation', value: sy, years: sy });
      else if (sm[3] === 'employment') push({ kind: 'employment', value: sy, years: sy });
      else push({ kind: 'service', value: sy, years: sy, serviceKind: (sm[2] || 'service').trim() });
    }
  }
  if (!alternatives.length) return null;
  return { basis: basis, alternatives: alternatives };
}
function retirementAlternativesValue(p) {
  var parts = p.alternatives.map(function (a) {
    if (a.kind === 'age') return 'Age ' + a.age;
    if (a.kind === 'anniversary') return ordinal(a.years) + ' anniv. ' + a.basis;
    if (a.kind === 'participation') return a.years + ' yrs participation';
    if (a.kind === 'employment') return a.years + ' yrs employment';
    return a.years + ' yrs ' + (a.serviceKind === 'service' ? 'service' : a.serviceKind + ' svc');
  });
  var v = parts.join(' or ');
  if (p.basis === 'laterOf') v += ', if later';
  else if (p.basis === 'earlierOf') v += ', if earlier';
  return v;
}

// Defect 3 — complete benefit formula. Parses percent tiers ("1% of
// average compensation up to covered compensation plus 1.65% of
// average compensation in excess of covered compensation"), the
// service multiplier, service caps, divisors, the SSF vs accrual
// factor distinction (rules §D: SSF numerator is the service the
// participant WOULD have accrued at NRD over a set denominator;
// AF numerator is total service over service-at-NRD), and the PIA
// offset. Returns null when no percent-of-compensation tier is found.
function parseBenefitFormula(text) {
  var t = flat(String(text || ''));
  var low = t.toLowerCase();
  var tiers = [];
  // The percent is digits ("1.5%") or words ("one and one-half percent",
  // "two percent") — a percent written only in words, with no
  // parenthetical digits, is still a stated percent. A word phrase
  // numWord cannot parse is skipped (never a rounded guess).
  var tierRe = new RegExp('(?:\\(\\s*)?((?:\\d+(?:\\.\\d+)?)|' + WORD_PERCENT_ALT + ')\\s*(?:%|percent)\\)?\\s+of\\s+(?:the\\s+|his\\s+|her\\s+)?(average\\s+(?:monthly\\s+)?compensation|final\\s+average\\s+compensation|career\\s+average\\s+compensation|average\\s+compensation|compensation)', 'gi');
  var m, matches = [];
  while ((m = tierRe.exec(t)) !== null) {
    var pct = /^\d/.test(m[1]) ? parseFloat(m[1]) : numWord(m[1]);
    if (pct === null) continue;
    matches.push({ m: m, index: m.index, percent: pct });
  }
  if (!matches.length) return null;
  matches.forEach(function (hit, i) {
    var end = i + 1 < matches.length ? matches[i + 1].index : Math.min(t.length, hit.index + hit.m[0].length + 90);
    var tail = t.slice(hit.index + hit.m[0].length, end).toLowerCase();
    var qualifier = null;
    // A tier qualifier is a COMPENSATION basis ("up to covered
    // compensation", "in excess of covered compensation") — never a
    // service cap ("up to 30 years" is the service maximum, read
    // below, not a tier qualifier).
    var q = tail.match(/up to\s+([^,;.]{1,40}?compensation)/);
    if (q) qualifier = { kind: 'upTo', basis: q[1].trim().replace(/\s+/g, ' ') };
    else { q = tail.match(/in excess of\s+([^,;.]{1,40}?compensation)/); if (q) qualifier = { kind: 'inExcessOf', basis: q[1].trim().replace(/\s+/g, ' ') }; }
    if (!qualifier) { q = tail.match(/below\s+([^,;.]{1,40}?compensation)/); if (q) qualifier = { kind: 'below', basis: q[1].trim().replace(/\s+/g, ' ') }; }
    // A service-period qualifier ("for each of the first 15 years",
    // "for each year thereafter") distinguishes tiers by service, not
    // by compensation basis.
    var servicePeriod = null;
    var sp = tail.match(/for (?:each of )?(?:the )?(first|next)\s+(\d+|five|ten|fifteen|twenty)\s+years?/);
    if (sp) servicePeriod = { type: sp[1], years: numWord(sp[2]) };
    else if (/\bthereafter\b/.test(tail)) servicePeriod = { type: 'thereafter', years: null };
    var base = hit.m[2].toLowerCase();
    tiers.push({
      percent: hit.percent,
      compensationBase: /final average/.test(base) ? 'finalAvgComp' : (/career average/.test(base) ? 'careerAvgComp' : (/average/.test(base) ? 'avgComp' : 'comp')),
      qualifier: qualifier,
      servicePeriod: servicePeriod,
    });
  });
  // Two tiers that differ only in percent — same compensation basis
  // and same service period, no distinguishing qualifier — are not a
  // tiered formula; they are two conflicting statements. Return null
  // so the sentence rules surface the conflict as ambiguous.
  var seenSig = {};
  for (var ti = 0; ti < tiers.length; ti++) {
    var sig = JSON.stringify([tiers[ti].qualifier, tiers[ti].servicePeriod]);
    if (seenSig[sig] !== undefined && seenSig[sig] !== tiers[ti].percent) return null;
    seenSig[sig] = tiers[ti].percent;
  }
  var service = null;
  var sm = low.match(/multiplied by\s+(?:the\s+|his\s+|her\s+)?(?:years? of\s+)?((benefit|credited)\s+)?service/);
  if (sm) service = { kind: (sm[2] || 'benefit').trim(), basis: 'multipliedBy' };
  else {
    sm = low.match(/per year of\s+((benefit|credited)\s+)?service/);
    if (sm) service = { kind: (sm[2] || 'benefit').trim(), basis: 'perYear' };
  }
  var serviceMaxYears = null;
  var cm = low.match(/(?:up to|maximum of|not (?:to )?exceed(?:ing)?)\s+(\d+|thirty|twenty-five|twenty)\s*(?:\(\s*\d+\s*\))?\s*years?/);
  if (cm) serviceMaxYears = numWord(cm[1]);
  var divisor = null;
  var dm = low.match(/divided by\s+(\d+|thirty|twenty)/);
  if (dm) divisor = numWord(dm[1]);
  var ssf = null;
  if (/short service factor/i.test(t)) {
    var sd = low.match(/short service factor[^.]{0,120}?divided by\s+(\d+|twenty|thirty)/) ||
      low.match(/short service factor[^.]{0,120}?denominator (?:is|=)\s+(\d+|twenty|thirty)/);
    ssf = { stated: true, numerator: 'serviceAtNRD', denominator: sd ? numWord(sd[1]) : null };
  } else {
    var sn = low.match(/service (?:he|the participant|a participant) would have (?:accrued|completed|earned)[^.]{0,80}?normal retirement date/);
    if (sn) {
      var sdn = low.match(/denominator (?:is|=)\s+(\d+|twenty|thirty)/) || low.match(/divided by\s+(\d+|twenty|thirty)/);
      ssf = { stated: false, numerator: 'serviceAtNRD', denominator: sdn ? numWord(sdn[1]) : null };
    }
  }
  var accrualFactor = null;
  if (/accrual factor/i.test(t)) accrualFactor = { stated: true, numerator: 'totalService', denominator: 'serviceAtNRD' };
  var piaOffset = null;
  var pm = low.match(/(less|reduced by|offset by|minus)\s+(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(?:the\s+)?(primary insurance amount|pia)/);
  if (pm) piaOffset = { percent: parseFloat(pm[2]), basis: 'PIA' };
  else if (/pia offset|primary insurance amount/i.test(t)) piaOffset = { percent: null, basis: 'PIA' };
  return {
    tiers: tiers, service: service, serviceMaxYears: serviceMaxYears,
    divisor: divisor, ssf: ssf, accrualFactor: accrualFactor, piaOffset: piaOffset,
    conditions: conditionPhrases(t),
  };
}
function benefitFormulaValue(p) {
  function baseName(b) {
    if (b === 'finalAvgComp') return 'final avg comp';
    if (b === 'careerAvgComp') return 'career avg comp';
    if (b === 'avgComp') return 'avg comp';
    return 'comp';
  }
  var tierStr = p.tiers.map(function (tier) {
    var s = tier.percent + '% × ' + baseName(tier.compensationBase);
    if (tier.qualifier) {
      var b = tier.qualifier.basis === 'covered compensation' ? 'covered comp' : tier.qualifier.basis;
      s += tier.qualifier.kind === 'upTo' ? ' to ' + b : (tier.qualifier.kind === 'inExcessOf' ? ' over ' + b : ' below ' + b);
    }
    if (tier.servicePeriod) {
      if (tier.servicePeriod.type === 'thereafter') s += ' thereafter';
      else s += (tier.servicePeriod.type === 'first' ? ' 1st ' : ' next ') + tier.servicePeriod.years + ' yrs';
    }
    return s;
  }).join(' + ');
  var v = tierStr;
  if (p.service) v += ' × ' + (p.service.kind === 'service' ? 'benefit svc' : p.service.kind + ' svc');
  if (p.serviceMaxYears !== null && p.serviceMaxYears !== undefined) v += '; max ' + p.serviceMaxYears + ' yrs';
  if (p.divisor !== null && p.divisor !== undefined) v += '; ÷ ' + p.divisor;
  if (p.ssf && p.ssf.denominator !== null && p.ssf.denominator !== undefined) v += '; SSF: svc-at-NRD/' + p.ssf.denominator;
  else if (p.ssf && p.ssf.stated && p.ssf.denominator) v += '; SSF: svc-at-NRD/' + p.ssf.denominator;
  if (p.piaOffset && p.piaOffset.percent !== null && p.piaOffset.percent !== undefined) v += '; less PIA offset ' + p.piaOffset.percent + '%';
  else if (p.piaOffset) v += '; less PIA offset';
  return v;
}

// Defect 4 — early-retirement reduction segments. Each segment keeps
// its exact fraction (numerator/denominator, never a rounded decimal:
// 1/180 is not 1/120), its period, the participant group it applies
// to, and whether it is subsidized (no reduction). Pattern classes:
// fraction-per-period ("1/15 for each of the first 5 years"),
// percent-per-month/year before an age ("1/3% per month before 62"),
// fraction-per-month ("1/180 per month"), actuarial reduction, and
// unreduced/subsidized. Returns [] when no reduction is stated.
function parseReductionSegments(text) {
  var t = flat(String(text || ''));
  var low = t.toLowerCase();
  var segments = [];
  // Sentences with offsets: each factor takes the group and the age
  // named in its OWN sentence — "Hourly: unreduced; Salaried: 1/3%".
  // A document-wide group is only the fallback.
  var sentBounds = [];
  var pos = 0;
  t.split(/(?<=[.!?])\s+/).forEach(function (s) {
    var start = t.indexOf(s, pos);
    if (start < 0) start = pos;
    sentBounds.push({ text: s, start: start, end: start + s.length });
    pos = start + s.length;
  });
  function sentenceAt(idx) {
    for (var i = 0; i < sentBounds.length; i++) {
      if (idx >= sentBounds[i].start && idx < sentBounds[i].end) return sentBounds[i].text;
    }
    return t;
  }
  function groupIn(str) {
    var g = String(str).match(/\b(hourly|salaried|bargaining unit|non-bargaining|union|non-union)\b\s*(?:group|participants|employees)?/i) ||
      String(str).match(/\b(group [A-Z])\b/i);
    if (!g) return null;
    return g[1].replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }
  function groupOf() {
    return groupIn(t);
  }
  function groupAt(idx) {
    return groupIn(sentenceAt(idx)) || groupOf();
  }
  // "precedes age 65" states the period as surely as "before age 65".
  function ageAfter(idx, maxLen) {
    var tail = t.slice(idx, idx + (maxLen || 70));
    var a = tail.match(/(?:precedes|preceding|before|prior to)(?: (?:the )?age(?: of)?)?\s*(\d+|sixty-two|sixty-five|sixty|fifty-five)/i);
    return a ? numWord(a[1]) : null;
  }
  var group = groupOf();
  var fracPerRe = /(?:(one|two|three)[\s-](?:one[\s-])?(?:hundred[\s-])?(fifteenth|thirtieth|sixtieth|ninetieth|twentieth|fortieth|eightieth|one-hundred-twentieth|one-hundred-eightieth)|(\d+)\s*\/\s*(\d+))\s*(?:\(\s*\d+\s*\/\s*\d+\s*\))?\s*for each of the (first|next)\s+(\d+|five|ten)\s*(?:\(\s*\d+\s*\))?\s*years?/gi;
  var m;
  while ((m = fracPerRe.exec(t)) !== null) {
    var frac = m[3] !== undefined ? { numerator: parseInt(m[3], 10), denominator: parseInt(m[4], 10) }
      : wordFraction(m[0].split(' for each')[0]);
    if (!frac) continue;
    segments.push({
      group: groupAt(m.index), subsidized: false,
      factor: { kind: 'fractionPerYear', numerator: frac.numerator, denominator: frac.denominator },
      period: { type: m[5] === 'first' ? 'firstYears' : 'nextYears', years: numWord(m[6]) },
      conditions: conditionPhrases(sentenceAt(m.index)),
    });
  }
  var pctRe = /(\d+(?:\.\d+)?)\s*(?:%|percent)\s*(?:per|for each)\s*(month|year)[^.]{0,90}?(?:before|prior to|precedes|preceding)(?: (?:the )?age(?: of)?)?\s*(\d+|sixty-two|sixty-five|sixty|fifty-five)/gi;
  while ((m = pctRe.exec(t)) !== null) {
    segments.push({
      group: groupAt(m.index), subsidized: false,
      factor: { kind: m[2] === 'month' ? 'percentPerMonth' : 'percentPerYear', percent: parseFloat(m[1]) },
      period: { type: 'beforeAge', age: numWord(m[3]) },
      conditions: conditionPhrases(sentenceAt(m.index)),
    });
  }
  var fracMoRe = /(?:(one)[\s-](?:one[\s-])?(?:hundred[\s-])?(eightieth|twentieth|fortieth|sixtieth|ninetieth|twentieth)|(\d+)\s*\/\s*(\d+))\s*(?:\(\s*\d+\s*\/\s*\d+\s*\))?\s*(?:for each|per)\s*(month|year)/gi;
  while ((m = fracMoRe.exec(t)) !== null) {
    // Skip the fraction-per-year matches already taken above (they say
    // "for each of the first/next N years", not "per month/year").
    if (/for each of the (first|next)/i.test(m[0])) continue;
    var frac2 = m[3] !== undefined ? { numerator: parseInt(m[3], 10), denominator: parseInt(m[4], 10) }
      : wordFraction(m[0].split(' for each')[0].split(' per ')[0]);
    if (!frac2) continue;
    var ageMo = ageAfter(m.index + m[0].length);
    segments.push({
      group: groupAt(m.index), subsidized: false,
      factor: { kind: m[5] === 'month' ? 'fractionPerMonth' : 'fractionPerYear', numerator: frac2.numerator, denominator: frac2.denominator },
      period: ageMo !== null ? { type: 'beforeAge', age: ageMo } : { type: 'beforeNRD' },
      conditions: conditionPhrases(sentenceAt(m.index)),
    });
  }
  // "one-third of one percent for each month" (and "1/3% of 1 percent
  // for each month"): a fraction OF one percent, kept exact — never
  // rounded to 0.33%/mo, and never given a hardcoded age (the old
  // value said "before 62" with no age in the source).
  if (!segments.some(function (s) { return s.factor.kind === 'fractionOfPercentPerMonth'; }) && /(?:one-third of one percent|1\/3\s*(?:%|percent)\s*(?:of\s+1\s*percent\s*)?for each month)/i.test(t)) {
    var thirdIdx = low.search(/(?:one-third of one percent|1\/3\s*(?:%|percent)\s*(?:of\s+1\s*percent\s*)?for each month)/i);
    var ageM = low.match(/(?:precedes|preceding|before|prior to)(?: (?:the )?age(?: of)?)?\s*(\d+|sixty-two|sixty-five|sixty)/);
    segments.push({
      group: groupAt(thirdIdx < 0 ? 0 : thirdIdx), subsidized: false,
      factor: { kind: 'fractionOfPercentPerMonth', numerator: 1, denominator: 3, basePercent: 1 },
      period: ageM ? { type: 'beforeAge', age: numWord(ageM[1]) } : { type: 'beforeNRD' },
      conditions: conditionPhrases(sentenceAt(thirdIdx < 0 ? 0 : thirdIdx)),
    });
  }
  if (!segments.some(function (s) { return s.factor.kind === 'actuarial'; }) && /reduced actuarially|actuarial reduction/i.test(t)) {
    var perMo = /for each month/i.test(t);
    segments.push({
      group: group, subsidized: false,
      factor: { kind: 'actuarial' },
      period: perMo ? { type: 'perMonthBeforeNRD' } : { type: 'beforeNRD' },
      conditions: conditionPhrases(t),
    });
  }
  // Unreduced / subsidized — one segment PER sentence that states it,
  // alongside any reduction segments for other groups. The old code
  // only fired when no reduction existed at all, so "Hourly:
  // unreduced; Salaried: reduced" lost the Hourly half.
  if (/early retirement/i.test(low)) {
    sentBounds.forEach(function (sb) {
      if (!/\bunreduced\b|without reduction|subsidized/i.test(sb.text)) return;
      if (!/retire|early|age \d|years? of (?:credited |vesting |benefit )?service/i.test(sb.text)) return;
      var g = groupIn(sb.text);
      if (segments.some(function (s) { return s.subsidized && s.group === g; })) return;
      var atAge = sb.text.match(/at age\s+(\d+|sixty|fifty-five)/i);
      segments.push({
        group: g || group, subsidized: true,
        factor: { kind: 'none', percent: 0 },
        period: atAge ? { type: 'atAge', age: numWord(atAge[1]) } : { type: 'beforeNRD' },
        conditions: conditionPhrases(sb.text),
      });
    });
  }
  return segments;
}
function reductionSegmentsValue(segments) {
  return segments.map(function (s) {
    var f = s.factor, core;
    if (f.kind === 'fractionPerYear') core = f.numerator + '/' + f.denominator + ' per yr, ' + (s.period.type === 'firstYears' ? '1st ' : 'next ') + s.period.years + ' yrs';
    else if (f.kind === 'fractionPerMonth') core = f.numerator + '/' + f.denominator + ' per mo';
    else if (f.kind === 'percentPerMonth') core = f.percent + '%/mo before age ' + s.period.age;
    else if (f.kind === 'percentPerYear') core = f.percent + '%/yr before age ' + s.period.age;
    else if (f.kind === 'fractionOfPercentPerMonth') core = f.numerator + '/' + f.denominator + ' of 1%/mo' + (s.period.type === 'beforeAge' ? ' before age ' + s.period.age : ' before NRD');
    else if (f.kind === 'actuarial') core = 'Actuarial reduction per mo before NRD';
    else if (f.kind === 'none') core = 'Unreduced (subsidized)';
    else core = 'Reduction per plan';
    if (s.period && s.period.type === 'beforeAge' && (f.kind === 'fractionPerMonth' || f.kind === 'fractionPerYear')) core += ' before age ' + s.period.age;
    if (s.group) core = s.group + ': ' + core;
    return core;
  }).join('; ');
}

// Defect 6 — average compensation. Keeps the averaging period, the
// selection period, the consecutive-year requirement, the divisor,
// exclusions, the less-than-period rule (rules §D: what happens when
// a participant has fewer than the standard years) and the
// partial-year rule (annualization). Returns null when the text
// states no averaging period and no divisor.
function parseAverageCompensation(text) {
  var t = flat(String(text || ''));
  var low = t.toLowerCase();
  // Any number-word numWord knows (digits, "seven", "twenty-one") —
  // the averaging period is a stated number, never a fixed list.
  var NUM_ALT = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:-(?:one|two|three|four|five|six|seven|eight|nine))?';
  var averagingYears = null;
  var am = low.match(new RegExp('highest\\s+(' + NUM_ALT + ')\\s*(?:\\(\\s*\\d+\\s*\\))?\\s+consecutive'));
  if (am) averagingYears = numWord(am[1]);
  if (averagingYears === null) {
    am = low.match(new RegExp('(' + NUM_ALT + ')\\s*(?:\\(\\s*\\d+\\s*\\))?\\s+consecutive(?:\\s+plan)?\\s+years?'));
    if (am) averagingYears = numWord(am[1]);
  }
  var consecutive = /\bconsecutive\b/.test(low);
  var selectionYears = null;
  var sm = low.match(new RegExp('(?:in|within|during|out of)\\s+the\\s+(?:last|preceding)\\s+(' + NUM_ALT + ')\\s*(?:\\(\\s*\\d+\\s*\\))?\\s+(?:plan\\s+)?years?'));
  if (sm) selectionYears = numWord(sm[1]);
  var divisor = null;
  // "divided by twelve (12)" (Blond §1.10) and "by sixty (60)"
  // (St. Rose §2(e): "... during any five (5) consecutive Plan Years
  // in which Compensation was highest by sixty (60)"). The divisor
  // must be followed by a terminator, so "by five (5) consecutive
  // Plan Years" (an averaging period, not a divisor) never matches.
  var dm = low.match(/(?:divided by|by)\s+(twelve|sixty|five|ten|thirty-six|twenty-four|forty-eight|\d+)\s*(?:\(\s*\d+\s*\))?\s*(?:\.|;|,|$)/);
  if (dm) divisor = numWord(dm[1]);
  if (divisor === null) {
    // Number-word divisor with parenthetical digits ("by thirty-six
    // (36)."): the word alone is not in the list above, but the
    // parenthetical digits are authoritative.
    var pd = low.match(/by\s+[a-z]+(?:-[a-z]+)?\s*\(\s*(\d+)\s*\)\s*(?:\.|;|,|$)/);
    if (pd) divisor = parseInt(pd[1], 10);
  }
  if (divisor === null) {
    // Number-word divisor with no parenthetical digits and no listed
    // word ("by sixty.", "by eighteen."): any number-word numWord
    // knows, read generally. The terminator guard matters: "by five
    // (5) consecutive Plan Years" is an averaging period, not a
    // divisor, so a word not followed by a terminator never matches.
    var wd = low.match(/\bby\s+((?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:-(?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\s*(?:\.|;|,|$)/);
    if (wd) divisor = numWord(wd[1]);
  }
  var exclusions = [];
  var em = low.match(/(?:excluding|excludes?|shall not include|does not include)\s+([a-z][a-z, ]{2,80}?)(?:\.|;| and (?:any|all)|$)/);
  if (em) {
    em[1].split(/,|\band\b/).forEach(function (x) {
      x = x.trim().replace(/\s+/g, ' ');
      if (x && exclusions.indexOf(x) < 0) exclusions.push(x);
    });
  }
  var lessThanPeriodRule = null;
  var lm = t.match(new RegExp('if (?:a participant has )?(?:completed )?less than\\s+(?:' + NUM_ALT + ')\\s*(?:\\(\\s*\\d+\\s*\\))?\\s+years?[^.]{0,160}', 'i'));
  if (lm) lessThanPeriodRule = lm[0].replace(/\s+/g, ' ').trim();
  var partialYearRule = null;
  if (/partial(?:\s+plan)?\s+year[^.]{0,90}?annualiz/i.test(t) || /annualiz[^.]{0,60}?partial(?:\s+plan)?\s+year/i.test(t)) partialYearRule = 'partial yr annualized';
  var compBase = /average monthly compensation/i.test(t) ? 'avgMonthlyComp'
    : (/average annual compensation/i.test(t) ? 'avgAnnualComp' : null);
  if (averagingYears === null && divisor === null) return null;
  return {
    averagingYears: averagingYears, selectionYears: selectionYears,
    consecutive: consecutive, divisor: divisor, exclusions: exclusions,
    lessThanPeriodRule: lessThanPeriodRule, partialYearRule: partialYearRule,
    compensationBase: compBase, conditions: conditionPhrases(t),
  };
}
function averageCompensationValue(p) {
  var v;
  if (p.averagingYears !== null && p.divisor !== null) {
    v = 'Avg monthly: highest ' + p.averagingYears + ' consecutive yrs / ' + p.divisor;
  } else if (p.averagingYears !== null && p.selectionYears !== null) {
    v = 'Avg, highest ' + p.averagingYears + ' consecutive yrs in last ' + p.selectionYears + ' yrs';
  } else if (p.averagingYears !== null) {
    v = 'Avg, highest ' + p.averagingYears + ' consecutive yrs';
  } else {
    v = 'Avg monthly: avg annual comp / ' + p.divisor;
  }
  if (p.exclusions.length) v += '; excl. ' + p.exclusions.join(', ');
  if (p.lessThanPeriodRule) v += '; <std yrs: ' + p.lessThanPeriodRule.replace(/^if /i, '');
  if (p.partialYearRule) v += '; ' + p.partialYearRule;
  return v;
}

// QJSA survivor percentage, read ONLY when the source states it for
// the survivor benefit: "a survivor annuity ... equal to fifty
// percent (50%)" (St. Rose §2.1(e), Blond §1.48 Automatic QJSA) or
// "50 percent survivor annuity". A bare "Qualified Joint and Survivor
// Annuity" with no percentage returns null — no percentage is ever
// defaulted. Returns the percent as a number, or null.
function qjsaPercent(text) {
  var t = String(text || '');
  // The percent is read as written for the survivor benefit — digits
  // ("50%") or words ("fifty percent", "seventy-five percent") with
  // no parenthetical digits. A bare "Qualified Joint and Survivor
  // Annuity" with no percentage returns null — no percentage is ever
  // defaulted.
  var m = t.match(new RegExp('survivor (?:benefit|annuity)[^.]{0,140}?(?:equal to\\s+)?((?:\\d+(?:\\.\\d+)?)|' + WORD_PERCENT_ALT + ')\\s*(?:%|percent)', 'i'));
  if (m) { var p = /^\d/.test(m[1]) ? parseFloat(m[1]) : numWord(m[1]); if (p !== null) return p; }
  m = t.match(new RegExp('((?:\\d+(?:\\.\\d+)?)|' + WORD_PERCENT_ALT + ')\\s*(?:%|percent)\\s+survivor', 'i'));
  if (m) { var p2 = /^\d/.test(m[1]) ? parseFloat(m[1]) : numWord(m[1]); if (p2 !== null) return p2; }
  return null;
}

// Defect 7 — QPSA. The percentage is read ONLY when the source states
// it for the QPSA itself (DBAB ch. 21, Q 21:83: the QPSA is the
// survivor annuity the spouse would have received; rules §J). It is
// NEVER copied from the normal married form (QJSA, Q 21:62) — a QJSA
// survivor percentage in the same document is a different provision.
// A pre-retirement lump-sum death benefit is a separate benefit in
// the same section, not a QPSA percentage.
function parseQpsa(text) {
  var t = flat(String(text || ''));
  var low = t.toLowerCase();
  if (!/qpsa|qualified pre-retirement survivor annuity/i.test(t)) return null;
  var percent = null;
  // Parenthetical digit percent ("fifty percent (50%) of the
  // Participant's Accrued Benefit"): the digits sit in parens after the
  // word percent, so the plain digits-before-percent pattern misses it.
  var pm = t.match(/\(\s*(\d+(?:\.\d+)?)\s*%\s*\)\s+of\s+(?:the\s+)?(?:participant'?s\s+)?(?:accrued benefit|vested accrued benefit)/i);
  if (pm) percent = parseFloat(pm[1]);
  else {
    // Digits or words ("50 percent of ...", "fifty percent of ..."):
    // a percent written only in words, with no parenthetical digits,
    // is still a stated percent.
    var pm2 = matchPercent(t, 'of\\s+(?:the\\s+)?(?:participant\'?s\\s+)?(?:accrued benefit|vested accrued benefit)');
    if (pm2) percent = pm2.percent;
    else {
      var eq = t.match(/(?:equal to|amount equal to)\s+/i);
      if (eq) { var pm3 = matchPercent(t.slice(eq.index + eq[0].length), ''); if (pm3) percent = pm3.percent; }
    }
  }
  var lumpSum = null;
  // Only a lump-sum DEATH benefit counts here ("lump sum death
  // benefit", or a lump sum stated as the death benefit with an
  // amount). A spouse's election to take the QPSA itself as a lump
  // sum is a form election, not a separate death benefit.
  if (/lump sum death benefit/i.test(t)) {
    var lm = t.match(/\$\s*[\d,]+(?:\.\d{2})?/);
    lumpSum = { stated: true, amount: lm ? lm[0] : null };
  }
  return {
    percent: percent, percentStated: percent !== null,
    spouse: /spouse/i.test(t), lumpSum: lumpSum,
    conditions: conditionPhrases(t),
  };
}
function qpsaValue(p) {
  var v = 'QPSA for spouse';
  v += p.percentStated ? '; ' + p.percent + '% accrued benefit' : '; % not stated in plan';
  if (p.lumpSum) v += '; lump-sum death benefit' + (p.lumpSum.amount ? ' ' + p.lumpSum.amount : '');
  return v;
}

// Defect 8 — employee contributions. Distinguishes employer
// contributions (never an employee contribution), mandatory employee
// contributions and voluntary employee contributions (rules §§M/N:
// complete even if discontinued — a discontinued contribution is a
// provision with a rate, a discontinuance date and balances that
// remain, not an N/A). "Mandatory Participant Contributions" and
// "Voluntary Contributions by Participants" are the same provisions
// under their plan names. Returns null when the sentence is not
// about employee contributions at all.
function parseEmployeeContributions(text, kind) {
  var t = flat(String(text || ''));
  var low = t.toLowerCase();
  // The provision is named three ways, and all three are the same
  // provision: the noun phrase ("Voluntary Employee Contributions",
  // "Voluntary Contributions by Participants", "Mandatory Participant
  // Contributions") and the verb phrase ("Employees may contribute
  // voluntarily", "a Participant may elect to make voluntary
  // contributions"). The verb form matters: "Employees may contribute
  // voluntarily" IS a voluntary employee contribution provision, and
  // "The Employer may contribute voluntarily" is NOT — the contributor
  // is the Employer, not the employee. An employer-contribution
  // sentence never reads as an employee contribution, so a sentence
  // whose contributor is the Employer is refused even when it
  // contains the word "voluntarily".
  var nounRe = new RegExp(kind + ' (employee |participant )?contributions?', 'i');
  // The adverb is "voluntarily" ("voluntar" + "ily", not "voluntary" +
  // a suffix), so the verb form is matched on the stem.
  var stem = kind.replace(/y$/, '');
  var verbRe = new RegExp('\\b(employees?|participants?)\\b[^.]{0,60}?\\bcontribut\\w*\\b[^.]{0,40}?\\b' + stem + '\\w*', 'i');
  if (!nounRe.test(t) && !verbRe.test(t)) return null;
  // ("voluntarily" is "voluntar" + "ily", not "voluntary" + a suffix —
  // a \bvoluntary\w* test misses it, and the same miss would let an
  // employer-contribution sentence through the guard below.)
  // Who makes the contribution — the ACTOR, not the mere presence of
  // a word. The Employer as the actor ("The Employer may make
  // voluntary contributions", "voluntary contributions by the
  // Employer", "the Employer's voluntary contributions") is an
  // employer contribution, never an employee contribution — even when
  // the sentence also names the employees as beneficiaries ("on
  // behalf of its employees"). The employee/participant as the actor
  // ("Employees may make voluntary contributions", "Voluntary
  // Contributions by Participants", "mandatory employee
  // contributions") is an employee contribution. When both actors
  // appear ("benefits derived from Employer contributions ...
  // failure to make mandatory employee contributions"), the
  // contribution itself is the employees', so the sentence proceeds.
  // A sentence with neither actor named ("Voluntary contributions are
  // permitted") proceeds on the noun phrase alone.
  var employerActor =
    /\bemployer\b[^.]{0,60}?\b(may|shall|will|contribute\w*|make\w*|elect\w*)\b[^.]{0,40}?\b(mandator|voluntar)\w*/i.test(t) ||
    /\b(mandator|voluntar)\w*\s+(?:employee\s+|participant\s+)?contributions?\s+(?:by|from)\s+the\s+employer\b/i.test(t) ||
    /\bemployer'?s?\s+(mandator|voluntar)\w*\s+contributions?\b/i.test(t);
  var employeeActor =
    /\b(employees?|participants?)\b[^.]{0,60}?\b(may|shall|are|were|can|must|elect\w*|contribut\w*|make\w*)\b/i.test(t) ||
    /\b(mandator|voluntar)\w*\s+(employee|participant)\s+contributions?\b/i.test(t) ||
    /\bcontributions?\s+by\s+(?:the\s+)?(employees?|participants?)\b/i.test(t);
  if (employerActor && !employeeActor) return null;
  // An employer-contribution sentence that merely sits next to the words ("benefits derived from Employer contributions ... failure
  // to make mandatory employee contributions") is about the employee
  // contribution — the term above is the gate, not the word
  // "employer". A sentence with ONLY employer contributions never
  // reaches here (no mandatory/voluntary term).
  var rate = null;
  var rm = matchPercent(low, 'of\\s+(?:average\\s+)?compensation');
  if (rm) rate = rm.percent;
  var discontinued = /(discontinued|ceased|terminated|eliminated|no longer required|shall cease)/i.test(t);
  var discontinuedDate = discontinued ? parseDate(t) : null;
  var remainsAtDopt = /remain|still (?:held|in the plan)|retained|balances? (?:remain|are held)/i.test(t);
  // A negation governs the contribution and flips the reading — it is
  // never ignored. "Employees are not permitted to make voluntary
  // contributions" is NO voluntary contribution, not permission: the
  // old code had no negation test, so the permission-verb test in the
  // voluntary rule matched "permitted" and reported a provision that
  // does not exist. The negation patterns name the negated act
  // (permit / allow / make / contribute / elect / require), never a
  // bare "not": a LIMIT is not a negation — "may not exceed 10%"
  // caps the contribution, it does not forbid it, so "exceed" and
  // its kin are excluded. "Not required" forbids nothing about a
  // voluntary contribution (it only says it is optional), so it
  // counts only for mandatory contributions.
  var negated =
    /\bprohibit\w*\b[^.]{0,40}?\b(contribut\w*|making|payment)\b/i.test(t) ||
    /\b(contribut\w*|making)\b[^.]{0,40}?\bprohibit\w*\b/i.test(t) ||
    /\bnot\s+(permitted|allowed|authori[sz]ed)\b[^.]{0,30}?\b(to\s+)?(make|contribute|elect)\b/i.test(t) ||
    /\b(does|do)\s+not\s+allow\b/i.test(t) ||
    /\bnot\s+allow\w*\b/i.test(t) ||
    /\b(may|shall|must|will)\s+not\s+(make|contribute|elect)\b/i.test(t) ||
    /\bno\s+(employees?|participants?)\s+may\s+(make|contribute|elect)\b/i.test(t) ||
    /\bno\b[^.]{0,40}?\b(permitted|allowed)\b/i.test(t) ||
    /\bnever\s+(permitted|allowed|required)\b/i.test(t);
  var neverRequired = kind === 'mandatory'
    ? (/no contributions are required|no mandatory (employee |participant )?contributions?/i.test(t) ||
      /\bnot\s+required\b[^.]{0,30}?\bto\s+(make|contribute)\b/i.test(t) ||
      /\bshall\s+not\s+be\s+required\b/i.test(t) || negated)
    : (/does not allow voluntary|no voluntary (employee |participant )?contributions?/i.test(t) || negated);
  return {
    kind: kind, rate: rate, discontinued: discontinued,
    discontinuedDate: discontinuedDate, remainsAtDopt: remainsAtDopt,
    neverRequired: neverRequired, refund: /refund|withdraw/i.test(t),
    interest: /interest/i.test(t), conditions: conditionPhrases(t),
  };
}
function employeeContributionsValue(p) {
  var label = p.kind === 'mandatory' ? 'Mandatory EEC' : 'Voluntary EEC';
  if (p.neverRequired) return p.kind === 'mandatory' ? 'N/A' : 'No voluntary EEC';
  var v = p.rate !== null ? label + ' ' + p.rate + '% of comp' : label + ' per plan';
  if (p.discontinued) v += '; discontinued' + (p.discontinuedDate ? ' ' + p.discontinuedDate : '');
  if (p.remainsAtDopt) v += '; contributions remain';
  return v;
}

// Defect 5 — vesting schedule as structured data: the table rows
// (years -> percent) behind the STE value, so the schedule is data,
// not prose. Returns [{years, percent}] for the operative table or
// null when the text holds no vesting table.
function vestingScheduleRows(text) {
  var tables = vestingTablesIn(text);
  if (tables.length) return tables[tables.length - 1].map(function (r) { return { years: r[0], percent: r[1] }; });
  var prose = vestingProseSchedule(text);
  return prose && prose.length >= 2 ? prose : null;
}
// A vesting schedule written as prose, not a table ("0 percent vested
// with less than 3 years of Vesting Service, 20 percent vested with
// 3 years ..., 100 percent vested with 7 or more years"). "Less than
// N years" is the row for the N-year threshold (the table convention:
// "Less than 4 | 0%" is the row [4, 0]). Returns rows or null.
function vestingProseSchedule(text) {
  var t = flat(String(text || ''));
  var re = /(\d+)\s*(?:%|percent)\s+vested\s+with\s+(?:less than\s+)?(\d+|three|four|five|six|seven|ten)\s*(?:\(\s*\d+\s*\))?\s*(?:or more\s+)?years?/gi;
  var rows = [], m;
  while ((m = re.exec(t)) !== null) {
    var row = { years: numWord(m[2]), percent: parseInt(m[1], 10) };
    if (rows.length && rows[rows.length - 1].years === row.years && rows[rows.length - 1].percent === row.percent) continue;
    rows.push(row);
  }
  if (rows.length < 2) return null;
  if (rows[0].percent !== 0 || rows[rows.length - 1].percent !== 100) return null;
  return rows;
}

// --- the rules ------------------------------------------------------------
// Each rule: { field, na?: boolean, test(sent, ctx) -> {value, note?} | null }
// ctx: { nlp, sentences, text, docName, docIndex }

// Explicit-removal sentences (E02, general): "The Plan provides no
// unreduced Early Retirement Pension", "The Plan does not provide a
// disability pension", "No lump sum option is provided". A sentence
// that explicitly states the plan provides no such provision IS
// affirmative evidence for N/A — the provision is removed, not
// silent — so it records an explicit naBasis (quoted sentence +
// section), exactly like the other explicit N/A rules below. The
// removal language is general ("provides no", "does not provide",
// "shall/will not provide", "no ... is provided"); the provision is
// named by the phrase table. The LONGEST matching phrase wins across
// the whole table, so "provides no unreduced Early Retirement
// Pension" removes only the unreduced benefit (item 8), never the
// reduced one (item 9) whose phrase is a substring of it. A limit
// is not a removal: "provides no lump sum in excess of $5,000"
// states a cap, so a phrase followed by "in excess of / greater
// than / exceeding / more than" does not count. A sentence that
// removes two provisions at once records only the longest match;
// the other stays missing for the human. This runs as a pre-pass
// over the sentences (see scrapePlanText), before the rule loop.
var EXPLICIT_REMOVAL = [
  { field: 'earlyUnreducedAgeService', phrases: ['unreduced early retirement pension', 'unreduced early retirement benefit', 'unreduced early retirement'] },
  { field: 'earlyReducedAgeService', phrases: ['early retirement pension', 'early retirement benefit'] },
  { field: 'lateRetirement', phrases: ['late retirement benefit', 'postponed retirement benefit'] },
  { field: 'disabilityEligibility', phrases: ['disability pension', 'disability retirement benefit', 'disability benefit'] },
  { field: 'preRetirementDeathBenefit', phrases: ['qualified pre-retirement survivor annuity', 'pre-retirement death benefit', 'pre-retirement survivor annuity'] },
  { field: 'postRetirementDeathBenefit', phrases: ['post-retirement death benefit', 'post-retirement survivor benefit'] },
  { field: 'suspensionOfBenefits', phrases: ['suspension of benefits'] },
  { field: 'consensualLumpSum', phrases: ['lump sum option', 'lump sum election', 'lump sum'] },
  { field: 'transferProvisions', phrases: ['transfer of service', 'transfer of benefits', 'transfers'] },
  { field: 'supplementalEligibility', phrases: ['supplemental benefit'] },
  { field: 'supplementalAmount', phrases: ['supplemental benefit'] },
  { field: 'supplementalDuration', phrases: ['supplemental benefit'] },
  { field: 'shortServiceFactor', phrases: ['short service factor'] },
];
// D3b: the removal verb in a lower-cased sentence, for the rule.na
// path, which knows no match span. Returns the text before the
// earliest removal marker, or '' when the sentence carries none.
var REMOVAL_VERB = /\b(provides?\s+no|does\s+not\s+provide|do\s+not\s+provide|shall\s+not\s+provide|will\s+not\s+provide|does\s+not\s+offer|provides?\s+not|is\s+not\s+provided|are\s+not\s+provided|not\s+provided|is\s+not\s+a|are\s+not|no\s+cash\s+balance|no\s+supplemental\s+benefit|no\s+mandatory|no\s+contributions\s+are\s+required)\b/;
function removalHead(low) {
  var m = String(low || '').match(REMOVAL_VERB);
  return m ? String(low).slice(0, m.index) : '';
}
// Conditional-denial constructions (D3, v0.11.4): a removal sentence is
// only an unconditional absence when the rest of the sentence carries no
// exception, population scope, or cap. Constructions, never lone words:
// a marker word plus the grammatical material that gives it scope.
// `tail` is the text after the matched benefit phrase (the whole
// sentence when no span is known); `low` is the full lower-cased
// sentence; `head` is the text before the removal verb ('' when no
// span is known). Returns {kind, detail} or null.
// D3b (v0.11.4): the text BEFORE the removal verb is read too. An
// exception or a population limit placed before the verb ("Except as
// provided in Section 7.3, the Plan does not provide ...") makes the
// denial conditional, never an unconditional N/A. A leading
// effective-date clause ("Effective January 1, 2010,") is stripped
// first: a date prefix is not an exception. After the phrase,
// "however" / "but" after a comma or semicolon also marks a
// conditional denial ("...; however, benefits of $5,000 or less
// are paid as a single sum"). D3b firings carry d3b: true so the
// assembly uses the fixed D3b note.
function conditionalDenial(low, tail, head) {
  var t = String(tail || '');
  var h = String(head || '');
  // D3b head check: exception / population / date-scope triggers
  // before the removal verb. Whole words and phrases only.
  var hClean = h.replace(/^\s*effective\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},?\s+\d{4}\s*,?\s*/i, '');
  var hm = hClean.match(/\b(on or after|provided that|subject to|other than|notwithstanding|prior to|for participants?|for employees?|except|unless|if|only|hired|employed|who|before|after)\b([\s\S]*)$/i);
  if (hm) {
    var trig = String(hm[1] || '').toLowerCase();
    var hKind = /for participants?|for employees?|hired|employed|who/.test(trig) ? 'population' : 'exception';
    return { kind: hKind, detail: hm[0].trim(), d3b: true };
  }
  // D3b tail check: "however" / "but" only after a comma or semicolon.
  var hb = t.match(/(?:,|;)\s*(however|but)\b([\s\S]*)$/);
  if (hb) {
    return { kind: 'exception', detail: t.slice(hb.index).trim().replace(/^[;,]\s*/, ''), d3b: true };
  }
  // Exception: except / other than / unless / provided that / subject
  // to, with grant material after it — a dollar amount, a named
  // provision, a section reference, or an age/service/date threshold.
  // A bare cross-reference ("except as provided in Section 9") is
  // still conditional: the reviewer must read it, never a guessed N/A.
  var exc = t.match(/\b(except|other than|unless|provided that|subject to)\b([\s\S]*)$/);
  if (exc && String(exc[2] || '').trim() !== '') {
    return { kind: 'exception', detail: exc[0].trim() };
  }
  // Population restriction: `for` + participant noun + a restrictive
  // clause — `who`/`that` + a condition, or a hiring/retirement
  // threshold. Universal ("for any Participant", "for all
  // Participants") has no restrictive clause and never fires.
  var pop = String(low || '').match(/\bfor\s+(?:any\s+|all\s+)?(participants?|employees?|members?)\s+(who|that|hired|employed|retir\w+)\b([\s\S]*)$/);
  if (pop) {
    var rest = pop[3] || '';
    if (/hired|employed|retir\w+|attain\w+|\bage\b|years?|on or after|on or before|before|after|with fewer|with less|\d{4}/i.test(rest)) {
      return { kind: 'population', detail: pop[0].trim() };
    }
  }
  // Limit (cap): the existing list, plus "not to exceed", "up to",
  // "capped at" — read to the end of the sentence, not a 40-char
  // window. A cap is not a removal. "above" fires only with a
  // threshold after it ("above $5,000", "above age 65") — "as
  // described above" is a cross-reference, not a cap.
  var lim = t.match(/\b(in excess of|greater than|exceeding|more than|not to exceed|up to|capped at)\b([\s\S]*)$/);
  if (lim) return { kind: 'limit', detail: lim[0].trim() };
  var above = t.match(/\babove\s+(\$|age\s+\d|\d)([\s\S]*)$/);
  if (above) return { kind: 'limit', detail: above[0].trim() };
  return null;
}
// D3c (v0.11.4-rc.3): the unconditional-removal whitelist. The D3/D3b
// exception guard is a word list; sentences with exception words not
// on the list still read as an explicit N/A — "Save as provided in
// Section 6.4, the Plan does not provide a disability benefit",
// "With the exception of mandatory cash-outs, the Plan provides no
// lump sum option", "The Plan provides no early retirement benefit
// to Participants covered by a collective bargaining agreement".
// An explicit N/A is recorded ONLY when the WHOLE sentence matches
// one of these three forms, for the provision phrase named:
//   [Effective <date>,] The|This Plan does not|shall not|will not
//     provide [for] [a|an|any] <phrase> [option|election|distribution|
//     form] [under the|this Plan]
//   [Effective <date>,] The|This Plan provides no <phrase>
//     [option|election|distribution|form]
//   No <phrase> [option|election|distribution|form] is|shall be
//     provided [under the|this Plan]
// Permitted besides the forms: leading and trailing whitespace, a
// section-number prefix, the final period — and a universal tail
// ("for any Participant", "for all Participants"), which restricts
// nothing: the D3 population rule already treats universal scope as
// no restriction, so the whitelist must accept f31. The phrase may
// end in a plural ("Supplemental Benefits"). Nothing else: any other
// head, tail, or mid-sentence material fails the whitelist and the
// sentence reads ambiguous, never N/A. The word list (D3/D3b) stays
// as a second check, and the whitelist is tested FIRST, so it must
// not decline a sentence the whitelist accepts.
var WHITELIST_MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december';
function removalWhitelist(low, phrase) {
  var esc = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?';
  // Optional head: a section-number prefix, then an effective-date
  // clause (the same month-name form D3b strips).
  var head = '(?:\\s*(?:section\\s+)?\\d+(?:\\.\\d+)*\\s+)?(?:effective\\s+(?:' + WHITELIST_MONTHS + ')\\s+\\d{1,2},?\\s+\\d{4},?\\s*)?';
  // Optional tail: "under the|this Plan", then a universal scope.
  var tail = '(?:\\s+under\\s+(?:the|this)\\s+plan)?(?:\\s+for\\s+(?:any|all)\\s+(?:participants?|employees?|members?))?\\s*\\.?\\s*';
  var word = '(?:\\s+(?:option|election|distribution|form))?';
  var forms = [
    head + '(?:the|this)\\s+plan\\s+(?:does\\s+not|shall\\s+not|will\\s+not)\\s+provide(?:\\s+for)?(?:\\s+(?:a|an|any))?\\s+' + esc + word + tail,
    head + '(?:the|this)\\s+plan\\s+provides?\\s+no\\s+' + esc + word + tail,
    head + 'no\\s+' + esc + word + '\\s+(?:is|shall\\s+be)\\s+provided' + tail,
  ];
  for (var i = 0; i < forms.length; i++) {
    if (new RegExp('^\\s*' + forms[i] + '$').test(String(low || ''))) return true;
  }
  return false;
}
// The field whose longest phrase the sentence whitelists, or null.
function removalWhitelistField(low) {
  var best = null;
  EXPLICIT_REMOVAL.forEach(function (entry) {
    entry.phrases.forEach(function (phrase) {
      if (removalWhitelist(low, phrase) && (!best || phrase.length > best.phrase.length)) best = { field: entry.field, phrase: phrase };
    });
  });
  return best ? best.field : null;
}
// True when any of the field's phrases whitelists the sentence.
function removalWhitelistForField(low, field) {
  var ok = false;
  EXPLICIT_REMOVAL.forEach(function (entry) {
    if (entry.field !== field) return;
    entry.phrases.forEach(function (phrase) { if (removalWhitelist(low, phrase)) ok = true; });
  });
  return ok;
}
// The removal verbs the pre-pass reads. The three whitelist forms use
// does/shall/will not provide, provides no, and no ... is provided;
// "does not offer" and "provides not" are removal verbs too, and a
// sentence using them matches no whitelist form.
var REMOVAL_VERB_FAMILY = /\b(provides?\s+no|does\s+not\s+provide|do\s+not\s+provide|shall\s+not\s+provide|will\s+not\s+provide|does\s+not\s+offer|provides?\s+not)\b|\bno\b[^.]{0,60}?\b(?:is|shall\s+be)\s+provided\b/;
function removalVerbPresent(low) { return REMOVAL_VERB_FAMILY.test(String(low || '')); }
// D3c: classify a whitelist failure for the audit line — a population
// limit names the people it covers; anything else is an exception.
function whitelistFailureKind(low) {
  return /\b(participants?|employees?|members?|covered by|collective bargaining|hired|employed)\b/i.test(String(low || '')) ? 'population' : 'exception';
}
function explicitRemovalField(sent) {
  var low = String(sent.lower || '');
  // D3c: the whitelist runs FIRST. A sentence that matches one of the
  // three unconditional forms for a phrase records an explicit N/A
  // for that phrase's field, whatever the word list says — the word
  // list is a second check and must not decline a whitelisted
  // sentence. Longest phrase wins, as in the main loop below.
  var white = removalWhitelistField(low);
  if (white) return white;
  var best = null; // {field, phrase, index}
  var bestCond = null; // {field, phrase, index, conditional}
  EXPLICIT_REMOVAL.forEach(function (entry) {
    entry.phrases.forEach(function (phrase) {
      var esc = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var pats = [
        '\\b(?:provides? no|does not provide|do not provide|shall not provide|will not provide|does not offer|provides? not)\\b[^.]{0,60}?\\b' + esc + '\\b',
        '\\bno\\b[^.]{0,40}?\\b' + esc + '\\b[^.]{0,40}?\\bis (?:not )?provided\\b',
      ];
      pats.forEach(function (p) {
        var m = low.match(new RegExp(p, 'i'));
        if (!m) return;
        // "provides no benefit except an unreduced early retirement
        // pension" GRANTS the provision — an exception clause between
        // the removal language and the phrase is not a removal.
        if (/\bexcept\b|\bother than\b|\bunless\b/i.test(m[0])) return;
        // D3: read the rest of the sentence. An exception, a
        // population scope, or a cap after the phrase means the denial
        // is conditional, never an unconditional N/A. D3b: read the
        // text before the removal verb too.
        var tail = low.slice(m.index + m[0].length);
        var head = low.slice(0, m.index);
        var cond = conditionalDenial(low, tail, head);
        if (cond) {
          if (!bestCond || phrase.length > bestCond.phrase.length) bestCond = { field: entry.field, phrase: phrase, index: m.index, conditional: cond };
          return;
        }
        if (!best || phrase.length > best.phrase.length) best = { field: entry.field, phrase: phrase, index: m.index };
      });
    });
  });
  // The longest match wins; a conditional longest match yields
  // ambiguous for its field and never promotes a shorter unconditional
  // match for another field to N/A on the same sentence.
  if (bestCond && (!best || bestCond.phrase.length >= best.phrase.length)) return { field: bestCond.field, conditional: bestCond.conditional };
  // D3c: the word list alone no longer promotes a removal sentence to
  // N/A. A match the word list calls unconditional is an explicit N/A
  // only when the whole sentence matches a whitelist form for that
  // phrase — the whitelist pass above already tested every phrase,
  // so reaching here means it failed — otherwise the sentence is a
  // conditional removal: ambiguous, with the fixed D3c note (d3b).
  if (best) return { field: best.field, conditional: { kind: whitelistFailureKind(low), detail: sent.text, d3b: true } };
  return null;
}

var RULES = [
  // 1 Adoption date
  { field: 'adoptionDate', test: function (s) {
    // "Adopted on ..." is the adoption date. "Restated effective ..."
    // is the effective date, not the adoption date — do not read it here.
    if (!/adopt(ed|ion date)/i.test(s.text)) return null;
    var d = parseDate(s.text); return d ? { value: d } : null;
  } },
  // 2 Plan anniversary
  { field: 'planAnniversary', test: function (s) {
    // "Plan Year: the 12-month period commencing on July 1" (St. Rose §2(v)),
    // "Plan Year ... commencing February 1" (Blond §1.46). The verb must be
    // the whole word ("begins", not the "begin" of "beginning after
    // December 31", and not "Beginning Date"), and the month follows it.
    var m = s.lower.match(/(?:commencing|begins|starts)\b\s+(?:on\s+)?(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2}|i)\b/i);
    // "February I" is OCR for February 1; s.lower has already lowered it
    // to "i", so the day token must match a lowercase i (the regex needs
    // the /i flag — without it "I" never matched the lowered text).
    if (m) return { value: MONTH_ABBR[MONTHS[m[1]] - 1] + ' ' + (m[2] === 'i' ? 1 : parseInt(m[2], 10)) };
    m = s.lower.match(/plan anniversary date[^.]{0,60}?(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})/i);
    if (m) return { value: MONTH_ABBR[MONTHS[m[1]] - 1] + ' ' + parseInt(m[2], 10) };
    return null;
  } },
  // 3 Groups covered
  { field: 'groupsCovered', test: function (s, ctx) {
    // The sentence must be about coverage/participation. Without this,
    // a top-heavy sentence like "Include all distributions made to Key
    // employees" is read as a groups-covered answer.
    if (!/eligib|participat|cover/i.test(s.lower)) return null;
    // A Hours-of-Service crediting sentence (Blond §15.07, controlled
    // groups) is not a coverage statement.
    if (/hours of service/i.test(s.lower)) return null;
    // Excluded Employee definition: the covered group is everyone else.
    // Blond §1.25 only introduces the class in its own sentence ("shall
    // mean the following class of Employees who are not eligible to
    // participate"); the "not governed by a collective bargaining
    // agreement" clause is in the next sentence.
    if (/excluded employee/i.test(s.lower)) {
      var next = (ctx && ctx.sentences && ctx.sentences[s.index + 1]) || null;
      var defText = s.lower + ' ' + (next ? next.lower : '');
      if (/not governed by (the terms of )?a collective bargaining agreement/i.test(defText)) {
        return { value: 'Bargaining unit employees; excl. non-CBA employees' };
      }
      return null;
    }
    if (/excluded employee/i.test(s.lower)) return null;
    // Only the groups/coverage sentence, not the eligibility sentence
    // ("All non-contract employees who have attained age 21 ...").
    if (/attained age|age 21/i.test(s.lower)) return null;
    if (!/groups? covered|covered/i.test(s.sectionText) && /eligible to participate/i.test(s.lower)) return null;
    // "all" must be a whole word: "shall determine which Employees..."
    // matched "all" inside "shall" and read "Determine which" as a group.
    var m = s.text.match(/\ball\s+([A-Za-z][A-Za-z\- ]{2,60}?)\s+employees/i);
    if (!m) return null;
    if (/determine|which|shall|and all/i.test(m[1])) return null;
    var v = minimise(m[1] + ' employees');
    var ex = s.lower.match(/excluding ([a-z][a-z, \-]{2,60}?)(?:\.|,|;| who)/);
    if (ex) v += '; excl. ' + minimise(ex[1]).replace(/^./, function (c) { return c.toLowerCase(); });
    return { value: v };
  } },
  // 4 Eligibility requirements
  { field: 'eligibilityRequirements', test: function (s, ctx) {
    // Blond §3.01 says "shall become a Participant", not "eligible to
    // participate" — the gate must accept the become-a-Participant wording.
    // St. Rose §3.1 intro: "employed prior to the attainment of age sixty
    // (60), shall become a Participant" — age 60 is a CEILING (must be
    // employed before 60), not the eligibility age (21, in §3.1(b)).
    // An age introduced by "prior to the attainment of" is never the
    // eligibility threshold, so skip such sentences outright.
    if (/prior to (the )?attainment of age|before (attaining|attainment)/i.test(s.lower)) return null;
    if (!/eligible to participate|attain\w* age (21|twenty-one|twenty one)|age 21 (and|or)\b|eligible[^.]{0,50}?attain\w* age (?:21|twenty-one|twenty one)|shall become a participant|become a participant/i.test(s.lower)) return null;
    // Each material condition, with its span in the sentence, so the
    // connector between two conditions is read from the words between
    // them: "and" vs "or" changes who is eligible, and the value must
    // keep it — a summary that flattens OR into AND is a failure. The
    // age is read generally (digits, a number-word, a compound:
    // "twenty-one", "twenty one"); the years and hours come from the
    // shared readers, with spans. All three conditions (age, years,
    // hours) are kept: dropping any one of them changes who is
    // eligible.
    //
    // A condition the sentence states but no reader can resolve is
    // never silently dropped: a word/digit disagreement ("five (6)
    // Hours", "twenty-one (22)") or a number form no reader parses
    // ("one thousand five hundred hours") declines the sentence, so
    // the item reads AMBIGUOUS for the human (the merge records the
    // decline — v0.11.0, requirement 4) instead of a partial value
    // that omits a condition or a missing that pretends the sentence
    // was never found. Within one sentence there is no second
    // candidate for the merge to mark ambiguous, so the decline
    // marker IS the second reading: the sentence itself, with its
    // conflicting numbers, is what the reviewer resolves.
    var age = null, ageSpan = null;
    var ageAt = s.lower.match(/age\s+(?:of\s+)?/);
    if (ageAt) {
      var ageRest = s.lower.slice(ageAt.index + ageAt[0].length);
      var ageNum = ageRest.match(new RegExp('^(' + NUMBER_TOKEN + ')'));
      if (ageNum) {
        var ageVal = numWord(ageNum[1]);
        if (ageVal !== null) {
          // A parenthetical number that disagrees with the form just
          // read ("twenty-one (22)") states two ages: no age is
          // picked, and the sentence is declined below.
          var ageParen = ageRest.slice(ageNum[0].length).match(/^\s*\(\s*([^)]+?)\s*\)/);
          if (ageParen) {
            var pv = numWord(ageParen[1]);
            if (pv !== null && pv !== ageVal) return { declined: true, reason: 'age word/digit disagreement ("' + ageNum[1] + ' (' + ageParen[1] + ')")' };
          }
          age = ageVal;
          ageSpan = { start: ageAt.index + ageAt[0].length, end: ageAt.index + ageAt[0].length + ageNum[0].length };
        }
      }
    }
    // The years must attach to Eligibility (or Participation) Service
    // (v0.11.3, R5-02/1): the unqualified reader took any kind — a
    // "Year of Vesting Service" or "Year of Credited Service" sentence
    // read as an eligibility-service rule, identical to the true
    // Eligibility-Service case. The qualified reader takes only
    // eligibility / participation years (or a bare "Year of Service"
    // in an eligibility sentence); a sentence whose years attach to
    // another named kind declines below (hasUnresolvedYearsPhrase),
    // never silently dropping the condition.
    var yrsM = yearsOfServiceMatch(s.lower, 'eligibility|participation');
    var yrs = (yrsM && yrsM.value !== null && yrsM.value !== undefined) ? yrsM.value : null;
    var yrsKind = 'eligibility';
    if (yrsM) {
      var yrsKindM = s.lower.slice(yrsM.index, yrsM.end).match(/eligibility|participation/i);
      if (yrsKindM) yrsKind = yrsKindM[0].toLowerCase();
    }
    if (yrsM && yrsM.conflict) return { declined: true, reason: 'years-of-service word/digit disagreement' };
    var hrsM = hoursOfServiceMatch(s.lower);
    var hrs = (hrsM && hrsM.value !== null && hrsM.value !== undefined) ? hrsM.value : null;
    if (hrsM && hrsM.conflict) return { declined: true, reason: 'hours word/digit disagreement' };
    // Blond §3.01: eligible on first Entry Date after first Hour of Service.
    if (age === null && yrs === null && hrs === null && /first (earned an )?hour of service/i.test(s.lower)) return { value: '1 hr service' };
    // St. Rose §3.1(b): age 21 + a 12-month period of employment. The
    // fallback carries the span of the "12-month period" phrase, so
    // its connector to the other conditions is read, not assumed.
    var yrsSpan = yrsM ? { start: yrsM.index, end: yrsM.end } : null;
    if (yrs === null && /12-month period|twelve-month period|twelve \(12\) consecutive month period/i.test(s.lower)) {
      var twM = s.lower.match(/12-month period|twelve-month period|twelve \(12\) consecutive month period/i);
      yrs = 1;
      yrsSpan = twM ? { start: twM.index, end: twM.index + twM[0].length } : null;
    }
    // A years/hours phrase the readers could not resolve is a
    // condition stated but not reconstructed: decline, never emit a
    // value without it. (A schedule — "40 hours per week" — is not
    // such a phrase.)
    if (yrs === null && hasUnresolvedYearsPhrase(s.lower)) return { declined: true, reason: 'years phrase stated but not resolved' };
    if (hrs === null && hasUnresolvedHoursPhrase(s.lower)) return { declined: true, reason: 'hours phrase stated but not resolved' };
    if (ctx.nlp) {
      var cm = compMatch(ctx.nlp, s.text, 'age #Value');
      if (cm && age === null) { var n = firstNumber(cm.replace(/age/i, '')); if (n !== null) age = n; }
    }
    if (age === null && yrs === null && hrs === null) return null;
    // The conditions, in canonical order (age, years, hours), with the
    // connector between each pair read from the words between their
    // spans. An explicit "or" (or "and/or") makes the pair
    // disjunctive; anything else is conjunctive — the "with at least
    // 1,000 Hours" qualifier of a year of service is a conjunction,
    // never an alternative. The between-text runs from the end of the
    // earlier span to the start of the later one, whichever order the
    // sentence states the conditions in ("hours before years" still
    // reads its connector: "A or B" is "B or A"). A condition with no
    // span joins with "and": no "or" was evidenced.
    var conds = [];
    if (age !== null) conds.push({ kind: 'age', value: age, label: 'Age ' + age, span: ageSpan });
    if (yrs !== null) conds.push({ kind: 'service', years: yrs, serviceKind: yrsKind, label: yrs + ' yr service', span: yrsSpan });
    if (hrs !== null) conds.push({ kind: 'hours', value: hrs, label: '(' + hrs.toLocaleString('en-US') + ' hrs)', span: hrsM ? { start: hrsM.index, end: hrsM.end } : null });
    function connectorBetween(a, b) {
      if (!a.span || !b.span) return 'and';
      var lo = Math.min(a.span.end, b.span.end), hi = Math.max(a.span.start, b.span.start);
      if (hi <= lo) return 'and';
      return /\bor\b/.test(s.lower.slice(lo, hi)) ? 'or' : 'and';
    }
    var connectors = [];
    for (var ci = 1; ci < conds.length; ci++) connectors.push(connectorBetween(conds[ci - 1], conds[ci]));
    var logic = connectors.length === 0 ? 'and'
      : (connectors.every(function (c) { return c === 'and'; }) ? 'and'
        : (connectors.every(function (c) { return c === 'or'; }) ? 'or' : 'mixed'));
    // Mixed logic whose conditions the sentence states out of
    // canonical order cannot be written as a flat canonical string
    // without changing the grouping: "(age OR hours) AND years" is
    // not "age OR years AND hours". When a third condition's span
    // sits between a canonical-adjacent pair, that pair's connector
    // is not directly evidenced — decline rather than emit a value
    // whose AND/OR grouping is wrong. Pure AND / pure OR groupings
    // are order-free, so they are unaffected.
    if (logic === 'mixed') {
      for (var mi = 1; mi < conds.length; mi++) {
        var pa = conds[mi - 1], pb = conds[mi];
        if (!pa.span || !pb.span) continue;
        var mlo = Math.min(pa.span.end, pb.span.end), mhi = Math.max(pa.span.start, pb.span.start);
        for (var oi = 0; oi < conds.length; oi++) {
          var oc = conds[oi];
          if (oc === pa || oc === pb || !oc.span) continue;
          if (oc.span.start >= mlo && oc.span.end <= mhi) return { declined: true, reason: 'mixed AND/OR grouping cannot be written flat without changing the grouping' };
        }
      }
    }
    var value = conds[0].label;
    for (var vi = 1; vi < conds.length; vi++) value += (connectors[vi - 1] === 'or' ? ' OR ' : '; ') + conds[vi].label;
    return {
      value: value,
      structured: {
        logic: logic,
        materialConditions: conds.map(function (c) {
          return c.kind === 'age' ? { kind: 'age', value: c.value }
            : (c.kind === 'service' ? { kind: 'service', serviceKind: c.serviceKind, years: c.years } : { kind: 'hours', value: c.value });
        }),
        connectors: connectors,
        conditions: conditionPhrases(s.text),
      },
    };
  } },
  // 5 Participation date — the wording class is the provision (defect 2,
  // same as items 7 and 10): "coincident with", "next following" and
  // "coincident with or next following" are three different entry
  // rules, never collapsed into one "1st day of month after
  // eligibility". The value keeps the class verbatim; `structured`
  // carries the classified wording (`wordingClass`) + the phrase as
  // written. A plan that says only "coincident with" does not say
  // "next following", and the scraper must not pretend it does.
  { field: 'participationDate', test: function (s) {
    if (/participat|eligib/i.test(s.lower)) {
      var kind = firstDayRuleKind(s.text);
      if (kind) {
        var wording = kind.cls === 'coincident' ? '1st day of month coincident with eligibility'
          : (kind.cls === 'nextFollowing' ? '1st day of month next following eligibility'
            : '1st day of month coincident with or next following eligibility');
        return { value: wording, structured: { wordingClass: kind.cls, wording: kind.phrase } };
      }
    }
    // Blond §3.01: first Entry Date after first Hour of Service.
    if (/first entry date/i.test(s.lower) && /hour of service|eligible/i.test(s.lower)) {
      return { value: '1st Entry Date after 1st hr service' };
    }
    // St. Rose §3.1(b): entry on the earliest July 1 or January 1.
    if (/earliest july 1 or january 1|earliest january 1 or july 1/i.test(s.lower)) {
      return { value: 'Jan 1 / Jul 1 entry' };
    }
    // "Immediately" as a participation date: the words must be close
    // together and about entry. A break-in-service sentence ("a
    // Participant would be prevented from incurring a One-Year
    // Break-in-Service ... in the immediately following Plan Year",
    // St. Rose §3.3) has "Participant" and "immediately" ~150 chars
    // apart and is about service crediting, not entry — it used to
    // read as "Immediately" and contradict the real entry date.
    if (/participat[^.]{0,60}?immediately|immediately[^.]{0,60}?participat/i.test(s.lower)) {
      // Not a re-entry rule ("become a Participant effective for the Plan
      // Year immediately after...") or an election not to participate,
      // and not a break-in-service crediting sentence.
      if (/immediately after|re-?employ|not to participate|break-in-service|break in service/i.test(s.lower)) return null;
      return { value: 'Immediately' };
    }
    return null;
  } },
  // 6 Normal retirement age/service — defect 1: preserve ALL conditions.
  // "later of age 65 or fifth anniversary of participation" is an
  // alternatives structure (basis + alternatives), never a bare age:
  // the alternatives parser keeps the basis and every alternative, and
  // the full operative sentence is stored as operativeText. A
  // conjunctive "age 65 and 5 years of service" is not alternatives
  // (no "or" / "later of" marker) and reads as before.
  { field: 'normalRetirementAgeService', test: function (s) {
    if (!/normal retirement (age|date)|normal retirement benefit/i.test(s.lower)) return null;
    if (/early|deferred|disability|commences prior/i.test(s.lower) || hasReductionWord(s.lower)) return null;
    // A payment-timing sentence is not the Normal Retirement Age:
    // "no payment shall be made ... prior to the later of his Normal
    // Retirement Age or Age sixty (60)" (Blond §6.09), "Payment of
    // benefits ... shall commence ... no later than ... the Plan Year
    // in which the Participant attains his Normal Retirement Age"
    // (Blond §6.09(a)), "benefit payments will begin not later than
    // the sixtieth (60) day after the latest of ..." (St. Rose §7.2(g)).
    // These sentences state WHEN payment starts, not what the age is.
    if (/no payment shall be made|benefit payments (will|shall) begin|payments? (will|shall) begin|payment of benefits/i.test(s.lower)) return null;
    // A top-heavy minimum sentence ("The minimum Pension for a
    // Participant terminating employment at or after age sixty-five
    // (65) ... payable at his Normal Retirement Date", St. Rose
    // §6.2(b)) states a minimum-benefit age, not the Normal
    // Retirement Age — unless it is itself the definition.
    if (/top-heavy/i.test(s.sectionText) && !/shall mean|\bmeans\b/i.test(s.lower)) return null;
    var alt = parseRetirementAlternatives(s.text);
    if (alt) {
      return { value: retirementAlternativesValue(alt), structured: { basis: alt.basis, alternatives: alt.alternatives, conditions: conditionPhrases(s.text) } };
    }
    var v = ageServiceValue(s);
    if (v) {
      // A bare age is a one-alternative structure, not a bare number:
      // the pipeline's NRA contract is {basis, alternatives,
      // conditions}. A conjunctive "Age 65; 5 yrs service" is not
      // alternatives (age AND service), so it keeps no structured
      // reading rather than a wrong one.
      var vm = v.match(/^Age (\d+)$/);
      if (vm) return { value: v, structured: { basis: 'age', alternatives: [{ kind: 'age', value: parseInt(vm[1], 10), age: parseInt(vm[1], 10) }], conditions: conditionPhrases(s.text) } };
      return { value: v };
    }
    // Word-form age with no digits anywhere ("age sixty-five",
    // "Age sixty five", "age sixtyfive"): read the compound number,
    // never a constant.
    var wm = s.lower.match(/age\s+(?:of\s+)?(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ]?(one|two|three|four|five|six|seven|eight|nine)\b/);
    if (wm) { var wa = numWord(wm[1]) + numWord(wm[2]); return { value: 'Age ' + wa, structured: { basis: 'age', alternatives: [{ kind: 'age', value: wa, age: wa }], conditions: conditionPhrases(s.text) } }; }
    return null;
  } },
  // 7 Normal retirement start date — defect 2: the wording class is
  // preserved, not collapsed. "coincident with", "next following" and
  // "coincident with or next following" are three different provisions:
  // the value keeps the class verbatim ("1st day of month coincident
  // with or next following age 65") and `structured` carries the
  // classified wording (`wordingClass`) + the phrase as written.
  // Direct forms: (a) the NRD DEFINITION and (b) a commencement
  // sentence with a first-day rule. The age is NOT a constant: it is
  // read from the sentence when stated there, else left as "NRA" for
  // the post-pass to fill from item 6 / the NRD definition in the same
  // document. Commencement "on the Normal Retirement Date" with no
  // first-day phrase is NOT a direct hit — the post-pass infers it,
  // flagged, so a direct value and an inferred value never collide
  // into a false ambiguity.
  { field: 'normalRetirementStartDate', test: function (s) {
    if (!/normal retirement/i.test(s.lower)) return null;
    // An early-retirement sentence that merely mentions the Normal
    // Retirement Date is NOT the normal start date: Blond §4.02's early
    // start rule ("... the date he satisfies all of the following
    // requirements: (a) Attained the Age of forty-five (45) ...
    // (d) Is within ten (10) years of his Normal Retirement Date")
    // would otherwise hand item 7 the Early Retirement Age, 45. The
    // NRD definition itself is the exception: it defines the normal
    // date even if the sentence also names an early date.
    var isDefinition = /normal retirement date[^.!?]*\b(shall mean|means)\b/i.test(s.text);
    if (/early retirement/i.test(s.lower) && !isDefinition) return null;
    var kind = firstDayRuleKind(s.text);
    if (!kind) return null;
    var age = ageNumberFromValue(ageServiceValue(s));
    var ref = age !== null ? 'age ' + age : 'NRA';
    var wording = kind.cls === 'coincident' ? '1st day of month coincident with '
      : (kind.cls === 'nextFollowing' ? '1st day of month next following '
        : '1st day of month coincident with or next following ');
    return { value: wording + ref, structured: { wordingClass: kind.cls, wording: kind.phrase } };
  } },
  // 8 Early unreduced — the guard must not read "unreduced" as a
  // reduction (E02): "unreduced" contains "reduced", so a bare
  // /reduced/ test rejects every unreduced sentence before the rule
  // can fire. The trigger is any unreduced phrasing ("unreduced",
  // "without reduction", "no reduction", "not reduced", "subsidized").
  { field: 'earlyUnreducedAgeService', test: function (s) {
    if (!/early retirement/i.test(s.lower) && !/early retirement/i.test(s.sectionText)) return null;
    if (hasReductionWord(s.lower)) return null;
    if (/unreduced|without reduction|no reduction|not reduced|subsidized/i.test(s.lower)) {
      var v = ageServiceValue(s); return v ? { value: v } : null;
    }
    return null;
  } },
  // 9 Early reduced
  { field: 'earlyReducedAgeService', test: function (s) {
    if (!/early retirement/i.test(s.lower) && !/early retirement/i.test(s.sectionText)) return null;
    // A reduction sentence ("reduced by 1/15 … before age 65") is not an
    // eligibility sentence — it would give a false "Age 65" candidate.
    if (/reduced by|reduction/i.test(s.lower)) return null;
    // And an unreduced sentence is not a reduced benefit either: it
    // states no reduction ("unreduced", "without reduction"), so it
    // belongs to item 8, never to item 9.
    if (/unreduced|without reduction|no reduction|not reduced|subsidized/i.test(s.lower)) return null;
    var v = ageServiceValue(s);
    if (v) return { value: v };
    return null;
  } },
  // 10 Early start date — same treatment as item 7 (defect 2): the
  // wording class is preserved verbatim + classified, never collapsed
  // to "after". The ERD definition ('"Early Retirement Date" shall
  // mean the first day of the month coincident with or next following
  // ...') and early-retirement commencement sentences with a first-day
  // rule (Blond §5.02) are direct hits. Commencement "on the Early
  // Retirement Date" with no first-day phrase is inferred by the
  // post-pass, flagged, with the age from item 9 when evidenced.
  { field: 'earlyRetirementStartDate', test: function (s) {
    if (!/early retirement/i.test(s.lower) && !/early retirement/i.test(s.sectionText)) return null;
    var kind = firstDayRuleKind(s.text);
    if (!kind) return null;
    var wording = kind.cls === 'coincident' ? '1st day of month coincident with early retirement'
      : (kind.cls === 'nextFollowing' ? '1st day of month next following early retirement'
        : '1st day of month coincident with or next following early retirement');
    return { value: wording, structured: { wordingClass: kind.cls, wording: kind.phrase } };
  } },
  // 11/12 Deferred vested — the age is never a constant: a
  // years-only reading ("5 yrs service", §6.2(c)) gets its age from
  // the plan's Normal Retirement Age in the post-pass (exactly one
  // evidenced age), never from a hardcoded 65. A deferred-vested
  // sentence with no readable age or service is not a value.
  // A sentence that states a provision only for a top-heavy year
  // ("eligible for a Deferred Vested Pension if ... terminated in a
  // Plan Year in which the Plan is a Top-Heavy Plan", St. Rose
  // §6.2(c)) is the top-heavy minimum rule, not the general
  // deferred-vested rule — a conditional variant is not the general
  // provision (same principle as the top-heavy conditional in
  // SCRAPER_PATTERNS.md: it returns nothing for the general item).
  // Without this guard the top-heavy 2-year rule rivals the general
  // 5-year rule and the field reads ambiguous.
  { field: 'deferredVestedNormalAgeService', test: function (s) {
    if (!/deferred vested/i.test(s.lower)) return null;
    if (/top-heavy|top heavy/i.test(s.lower)) return null;
    var v = ageServiceValue(s);
    if (v) return { value: v };
    return null;
  } },
  { field: 'deferredVestedEarlyAgeService', test: function (s) {
    if (!/deferred vested/i.test(s.lower)) return null;
    if (!/early/i.test(s.lower)) return null;
    if (/top-heavy|top heavy/i.test(s.lower)) return null;
    var v = ageServiceValue(s);
    return v ? { value: v } : null;
  } },
  // 13 Late retirement
  { field: 'lateRetirement', test: function (s) {
    // St. Rose §4.1: payment commences at NRD "or actual Retirement, if later".
    if (/actual retirement, if later/i.test(s.lower)) {
      return { value: 'After age 65; accrues to retirement' };
    }
    var inLateSection = /late retirement|postponed retirement/i.test(s.sectionText);
    if (!/late retirement|postponed retirement/i.test(s.lower) && !inLateSection) return null;
    if (/after (his )?normal retirement (age|date)|after age 65|retires? after/i.test(s.lower)) {
      return { value: 'After age 65; accrues to retirement' };
    }
    if (/postpone/i.test(s.lower)) return { value: 'After age 65; accrues to retirement' };
    if (inLateSection && /continue to accrue|accrue/i.test(s.lower)) {
      return { value: 'After age 65; accrues to retirement' };
    }
    return null;
  } },
  // 14 Disability eligibility
  { field: 'disabilityEligibility', test: function (s) {
    if (!/disability/i.test(s.lower)) return null;
    if (!/eligible|entitled|ten|social security/i.test(s.lower)) return null;
    // Hours-of-service crediting sentences mention disability too ("hours
    // credited during disability leave") — they are not an eligibility rule.
    if (!/eligible|pension|benefit|retirement/i.test(s.lower)) return null;
    // The years in the age-40 branch are labelled "vesting svc" only
    // when they attach to Vesting Service (v0.11.3, R5-02/2): the
    // unqualified reader labelled Credited-Service years "vesting svc"
    // too, byte-identical to the true Vesting-Service case. Years
    // attaching to another kind keep the generic "yrs service" label
    // the non-age branch already uses.
    var yrsVesting = yearsOfServiceValue(s.lower, 'vesting');
    var yrs = yearsOfServiceValue(s.lower);
    // "has attained age 40" in the same sentence (Blond §4.04).
    var am = s.lower.match(/attained age\s+(\d+|forty)/);
    if (am) {
      var a = numWord(am[1]);
      if (a !== null) {
        var yrsLabel = yrsVesting !== null ? yrsVesting + ' yrs vesting svc; ' : (yrs !== null ? yrs + ' yrs service; ' : '');
        return { value: 'Age ' + a + '; ' + yrsLabel + 'Social Security disability' };
      }
    }
    var v = 'Total + permanent disability';
    if (/social security disability/i.test(s.lower)) v += '; Social Security disability';
    if (yrs !== null) v += '; ' + yrs + ' yrs service';
    return { value: v };
  } },
  // 15 Eligibility/participation service — defect 5: the service KIND
  // is the section as well as the sentence. A vesting-service sentence
  // that merely mentions "Eligibility Service" ("Vesting Service shall
  // be credited on the same basis as Eligibility Service") is a
  // vesting-service sentence, not an eligibility-service rule — so the
  // rule fires on a sentence about eligibility/participation service
  // OR in a section headed for it, and the structured reading labels
  // the kind. The hours value is the same either way; the citation
  // and the kind are what change.
  { field: 'eligibilityParticipationService', test: function (s) {
    // sectionText is the whole heading LINE, which often carries the
    // first sentence too ("Section 4.2 Vesting Service. Vesting
    // Service shall be credited on the same basis as Eligibility
    // Service ...") — testing it for "eligibility service" let a
    // vesting-service sentence pass as the eligibility rule. Use the
    // heading title only (up to the first sentence boundary).
    var headingTitle = String(s.sectionText || '').split(/(?<=[.!?])\s+/)[0] || '';
    var aboutEligibility = /eligibility|participation/i.test(s.lower) || /eligibility|participation/i.test(headingTitle);
    if (!aboutEligibility) return null;
    if (!/hours? of service|year of service/i.test(s.lower)) return null;
    // A sentence whose subject is vesting service ("Vesting Service
    // shall be credited ...") is not the eligibility-service rule,
    // even when it names Eligibility Service as its basis — unless
    // the section itself is headed for eligibility service (then the
    // same hours rule governs both kinds).
    if (/^vesting service/i.test(s.lower.trim()) && !/eligibility service/i.test(headingTitle)) return null;
    var h = hoursValue(s);
    return h ? { value: h, structured: { serviceKind: 'eligibility', basis: 'hours', hoursThreshold: parseInt(h.replace(/,/g, ''), 10) || null } } : null;
  } },
  // 16 Vesting service — defect 5: labelled with its kind, and a
  // vesting-service sentence is never read as benefit service or
  // eligibility service elsewhere (the other two rules require their
  // own subject terms).
  { field: 'vestingService', test: function (s) {
    if (!/vesting service/i.test(s.lower)) return null;
    // A benefit-eligibility sentence ("completed ten (10) Years of
    // Vesting Service shall be eligible for an Early Retirement
    // Pension") states a threshold FOR that pension, not what counts
    // as a year of service — the crediting rule is read from
    // definition sentences ("Year of Vesting Service shall mean ...",
    // "Vesting Service shall be credited ..."), never from an
    // eligibility threshold. Without this guard the eligibility
    // sentence rivals the definition and the field reads ambiguous.
    if (/\beligible for\b[^.]{0,60}?\b(early|normal|disability|deferred|late)?\s*(retirement|pension|benefit)/i.test(s.lower)) return null;
    // An eligibility-conditions list ("(b) Completed fifteen (15)
    // Years of Credited Service; or (c) Completed ten (10) Years of
    // Vesting Service") lists alternative thresholds FOR a benefit —
    // the "eligible for" is in the sentence before the list, so the
    // guard above cannot see it. Two or more completed-service
    // thresholds in one sentence is such a list, never the crediting
    // rule: refuse it, so neither threshold rivals the definition.
    var thresholds = (s.lower.match(/completed[^.]{0,60}?years? of (?:eligibility |participation |credited |vesting |benefit )?service/gi) || []).length;
    if (thresholds >= 2) return null;
    // A schedule sentence ("20 percent vested with 3 years of Vesting
    // Service", "100 percent vested after five Years of Vesting
    // Service", "zero percent vested with less than 5 years") states
    // the vested percentage by years — it is read by the schedule
    // rule, not as the service-crediting rule.
    if (/(?:%|percent)[^.]{0,20}?vested/i.test(s.lower)) return null;
    var h = hoursValue(s);
    if (h) return { value: h, structured: { serviceKind: 'vesting', basis: 'hours', hoursThreshold: parseInt(h.replace(/,/g, ''), 10) || null } };
    // The years reading must come from a definition/crediting
    // sentence ("Year of Vesting Service shall mean ...", "Vesting
    // Service shall be credited ...", "credited with ... Years of
    // Vesting Service") — never from a threshold a participant must
    // satisfy or had ("had at least ten (10) Years of Vesting
    // Service" in a grandfather clause, Blond §7.02(d)). A threshold
    // is not the crediting rule: hours thresholds agree with the
    // definition by construction (the same 1,000-hour standard), but
    // a years threshold (10) rivals the hours definition and reads
    // ambiguous. The definition language is what separates them.
    if (!/\bshall mean\b|\bmeans\b|\bshall be credited\b|\bcredited with\b|\bis credited\b|\bcredit\w*\b|\bmeasured\b/i.test(s.lower)) return null;
    // The years must attach to Vesting Service: "fifteen (15) Years
    // of Credited Service" in the same sentence is credited-service
    // years, not vesting years.
    var vy = yearsOfServiceValue(s.lower, 'vesting');
    if (vy !== null) return { value: vy + ' yrs vesting svc', structured: { serviceKind: 'vesting', basis: 'years', years: vy } };
    return null;
  } },
  // 16b Vesting service — "Vested Percentage, based on completed years of
  // Service" (St. Rose §5.4): vesting is measured in completed years.
  { field: 'vestingService', test: function (s) {
    if (/vested percentage/i.test(s.lower) && /based on completed years of service/i.test(s.lower)) {
      return { value: 'Completed yrs of Service' };
    }
    return null;
  } },
  // 17 Benefit service — defect 5: labelled with its kind. A
  // benefit-service sentence is never read as vesting service (rule
  // 16 requires the words "vesting service") or as eligibility
  // service (rule 15 requires an eligibility/participation subject).
  { field: 'benefitService', test: function (s) {
    // St. Rose §3.2(b): Service accrues "in completed years and months
    // with any fractional part of a month rounded to the next higher
    // whole month".
    if (/completed years and months/i.test(s.lower) && /accrue service|service for all periods/i.test(s.lower)) {
      return { value: 'Yrs + completed mos; fractions rounded up', structured: { serviceKind: 'benefit', basis: 'completedYearsMonths' } };
    }
    if (!/benefit service|credited service/i.test(s.lower)) return null;
    if (/years and (completed )?months|years and fractions/i.test(s.lower)) {
      return { value: 'Yrs + fractions, as participant', structured: { serviceKind: 'benefit', basis: 'yearsFractions' } };
    }
    if (/based on hours/i.test(s.lower)) { var h = hoursValue(s); return h ? { value: h, structured: { serviceKind: 'benefit', basis: 'hours', hoursThreshold: parseInt(h.replace(/,/g, ''), 10) || null } } : null; }
    return null;
  } },
  // 18 Other service
  { field: 'otherService', test: function (s) {
    if (/no other (type of )?service/i.test(s.lower)) return { value: 'None' };
    if (/years? of participation/i.test(s.lower)) return { value: 'Years of Participation' };
    return null;
  } },
  // 19 Accrued benefit formula — defect 3: the COMPLETE formula.
  // parseBenefitFormula reads every percent tier (including tiered
  // covered-compensation formulas), the compensation base, the service
  // multiplier, service caps, divisors, the SSF vs accrual-factor
  // distinction, and the PIA offset — as structured data, with the
  // full operative text kept. The unit-benefit table form and the
  // compromise shape stay as fallbacks.
  { field: 'accruedBenefitFormula', test: function (s, ctx) {
    var p = parseBenefitFormula(s.text);
    if (p) return { value: benefitFormulaValue(p), structured: p };
    // unit-benefit table form (Blond): "Unit Benefit ... $42.00" per period
    if (/unit benefit/i.test(s.lower)) {
      var dollars = (s.text.match(/\$\s*[\d,]+(?:\.\d{2})?/g) || []);
      if (dollars.length) return { value: 'Unit benefit ' + dollars[0] + ' per yr credited svc (table)', structured: { form: 'unitBenefit', unitBenefit: parseFloat(dollars[0].replace(/[$,]/g, '')) } };
    }
    // compromise shape: #Value percent of average compensation
    if (ctx.nlp) {
      var cm = compMatch(ctx.nlp, s.text, '#Value percent of average compensation');
      if (cm) {
        var p2 = firstNumber(cm);
        if (p2 !== null) return { value: p2 + '% × avg comp × benefit svc', structured: { tiers: [{ percent: p2, compensationBase: 'avgComp', qualifier: null }], service: { kind: 'benefit', basis: 'multipliedBy' }, serviceMaxYears: null, divisor: null, ssf: null, accrualFactor: null, piaOffset: null, conditions: [] } };
      }
    }
    return null;
  } },
  // 20 Accrual factor — defect 3: an accrual factor is not a short
  // service factor. A sentence about the short service factor never
  // reads as the accrual factor, and the formula percent-per-year is
  // the accrual factor only when the formula states it.
  { field: 'accrualFactor', test: function (s) {
    if (!/accrual factor|accrued benefit/i.test(s.lower)) return null;
    if (/short service factor/i.test(s.lower)) return null;
    var pm = matchPercent(s.lower, 'per year');
    if (pm) return { value: pm.percent + '% per yr benefit svc', structured: { percent: pm.percent, perYear: true } };
    pm = matchPercent(s.lower, 'of\\s+(?:average\\s+)?(?:monthly\\s+)?compensation');
    if (pm) return { value: pm.percent + '% per yr benefit svc', structured: { percent: pm.percent, perYear: true } };
    return null;
  } },
  // 20b Accrual factor — the benefit-formula sentence itself ("1% of Average
  // Monthly Compensation multiplied by years of Service", St. Rose §5.1):
  // the percent in the formula IS the accrual factor.
  { field: 'accrualFactor', test: function (s) {
    if (!/normal retirement pension|amount of benefit|retirement benefit/i.test(s.sectionText)) return null;
    if (/short service factor/i.test(s.lower)) return null;
    var m = s.lower.match(new RegExp('(?:\\(\\s*)?((?:\\d+(?:\\.\\d+)?)|' + WORD_PERCENT_ALT + ')\\s*(?:%|percent)\\)?\\s+of\\s+(?:his\\s+|her\\s+|the\\s+)?(?:average\\s+)?(?:monthly\\s+)?compensation\\s+multiplied by\\s+(?:his\\s+|her\\s+|the\\s+)?(?:years? of\\s+)?(?:benefit\\s+)?service', 'i'));
    if (m) { var pct = /^\d/.test(m[1]) ? parseFloat(m[1]) : numWord(m[1]); if (pct !== null) return { value: pct + '% per yr benefit svc', structured: { percent: pct, perYear: true } }; }
    return null;
  } },
  // 21 Short service factor — defect 3: the SSF is its own factor, not
  // the accrual factor and not the 415 maximum-pension fraction. An
  // explicit "short service factor" term with a stated fraction reads
  // as the SSF ("SSF: svc-at-NRD/20"); the §6.1 maximum-pension
  // fraction ("fewer than ten (10) years ... denominator is ten
  // (10)") keeps its existing pro-rata reading.
  { field: 'shortServiceFactor', test: function (s) {
    var ssfTerm = /short service factor/i.test(s.lower);
    if (ssfTerm) {
      var dm = s.lower.match(/divided by\s+(\d+|twenty|thirty)/) || s.lower.match(/denominator (?:is|=)\s+(\d+|twenty|thirty)/);
      if (dm) return { value: 'SSF: svc-at-NRD/' + numWord(dm[1]), structured: { kind: 'ssf', numerator: 'serviceAtNRD', denominator: numWord(dm[1]) } };
      // Bare term only (e.g. a section heading with no fraction):
      // not evidence of the factor. Never write "SSF per plan".
      return null;
    }
    // St. Rose §6.1: "a fraction, of which the numerator is his Service
    // and the denominator is ten (10)" — preceded by "less than ten (10)
    // years of Service" in the same sentence.
    var m = s.lower.match(/(?:less|fewer) than\s+(\d+|ten)\s*(?:\(\d+\))?\s*years? of service[^.]{0,200}?numerator[^.]{0,60}?denominator is\s+(?:ten|\d+)/);
    if (m) {
      var d = s.lower.match(/denominator is\s+(ten|\d+)/);
      return { value: 'Pro-rata <' + numWord(m[1]) + ' yrs: benefit × svc/' + numWord(d[1]) };
    }
    // "fewer than 10 years of Service ... divided by 10" — the St. Rose
    // / demo phrasing, which never says "short service".
    m = s.lower.match(/fewer than\s+(\d+|ten)\s*(?:\(\d+\))?\s*years? of service[^.]{0,80}?divided by\s+(\d+|ten)/);
    if (m) return { value: 'Pro-rata <' + numWord(m[1]) + ' yrs: benefit × svc/' + numWord(m[2]) };
    if (!/short service|pro-rata|prorated|pro rated/i.test(s.lower)) return null;
    m = s.lower.match(/service divided by\s+(\d+|ten)/);
    if (m) return { value: 'Pro-rata <' + numWord(m[1]) + ' yrs: benefit × svc/' + numWord(m[1]) };
    m = s.lower.match(/reduced by\s+(\d+)\s*\/\s*(\d+)/);
    if (m) return { value: 'Pro-rata: benefit × ' + m[1] + '/' + m[2] };
    // A bare "pro-rata" mention (trustee expenses, asset allocation) is not
    // a short-service factor — require benefit context.
    if (/pro-rata|prorated/i.test(s.lower) && /accrued benefit|benefit|pension/i.test(s.lower)) return { value: 'Pro-rata for short svc' };
    return null;
  } },
  // 22 Compensation used
  { field: 'compensationUsed', test: function (s) {
    if (!/compensation/i.test(s.lower)) return null;
    if (!/base pay|excluding|excludes/i.test(s.lower)) return null;
    var m = s.text.match(/base pay[;,]?\s*excluding ([a-z, ]+?)(?:\.|;|$)/i);
    if (m) return { value: 'Base pay; excl. ' + minimise(m[1]) };
    return { value: 'Base pay' };
  } },
  // 23 Average compensation — defect 6: parseAverageCompensation
  // keeps the averaging period, the selection period, the
  // consecutive-year requirement, the divisor, exclusions, the
  // less-than-period rule and the partial-year rule (rules §D) as
  // structured data, with the full operative text kept.
  { field: 'averageCompensation', test: function (s) {
    if (!/average (monthly )?compensation/i.test(s.lower)) return null;
    var p = parseAverageCompensation(s.text);
    if (p) return { value: averageCompensationValue(p), structured: p };
    return null;
  } },
  // (The definition form — Blond §1.10: "Average Monthly Compensation
  // shall mean Average Annual Compensation divided by twelve (12)" —
  // is the same parser: a divisor with no averaging period is a
  // definition. The unit-benefit formula does not use average comp,
  // but the plan defines it, so the definition is the R5 value.)
  { field: 'coveredCompensationIntegrated', test: function (s) {
    if (!/covered compensation/i.test(s.lower)) return null;
    var m = s.text.match(/\$\s*[\d,]+/);
    if (m) return { value: 'Covered comp ' + m[0] };
    if (/in excess of covered compensation/i.test(s.lower)) return { value: 'Avg comp up to covered comp + excess' };
    return null;
  } },
  // 25 PIA offset
  { field: 'piaOffset', test: function (s) {
    if (!/primary insurance amount|pia offset/i.test(s.lower)) return null;
    var m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/);
    if (m) return { value: 'Offset: PIA, ' + m[1] + '%' };
    return { value: 'Offset: PIA' };
  } },
  // 26-31 Cash balance — N/A when the plan is not cash balance
  { field: 'cashBalanceInitialBalance', na: true, test: function (s) {
    if (/not a cash balance plan|no cash balance/i.test(s.lower)) return { value: 'N/A' };
    if (/cash balance|hypothetical account/i.test(s.lower) && /initial|opening|starting balance/i.test(s.lower)) {
      var m = s.text.match(/\$\s*[\d,]+(?:\.\d{2})?/);
      return { value: m ? 'Opening balance ' + m[0] : 'Opening balance per plan' };
    }
    return null;
  } },
  { field: 'cashBalanceBenefitCredit', na: true, test: function (s) {
    if (/not a cash balance plan|no cash balance/i.test(s.lower)) return { value: 'N/A' };
    if (/cash balance|hypothetical account/i.test(s.lower) && /(pay|benefit) credit/i.test(s.lower)) {
      var m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(?:average\s+)?compensation/);
      return { value: m ? 'Benefit credit ' + m[1] + '% of comp' : 'Benefit credit per plan' };
    }
    return null;
  } },
  { field: 'cashBalanceInterestCredit', na: true, test: function (s) {
    if (/not a cash balance plan|no cash balance/i.test(s.lower)) return { value: 'N/A' };
    if (/interest credit/i.test(s.lower)) {
      var m = s.lower.match(/(treasury|prime|corporate bond|30-year|fixed)\s+[^.]{0,40}?(\d+(?:\.\d+)?)\s*(?:%|percent)/);
      if (m) return { value: 'Interest credit: ' + minimise(m[0]) };
      return { value: 'Interest credit per plan' };
    }
    return null;
  } },
  { field: 'cashBalanceInterestTiming', na: true, test: function (s) {
    if (/not a cash balance plan|no cash balance/i.test(s.lower)) return { value: 'N/A' };
    if (/interest credit/i.test(s.lower) && /(annually|monthly|quarterly|daily)/i.test(s.lower)) {
      var m = s.lower.match(/(annually|monthly|quarterly|daily)/);
      return { value: 'Interest credited ' + m[1] };
    }
    return null;
  } },
  { field: 'cashBalanceAnnuityConversionFactor', na: true, test: function (s) {
    if (/not a cash balance plan|no cash balance/i.test(s.lower)) return { value: 'N/A' };
    if (/annuity conversion factor/i.test(s.lower)) {
      var m = s.lower.match(/factor (?:of |is )?(\d+(?:\.\d+)?)/);
      return { value: m ? 'Conversion factor ' + m[1] : 'Conversion factor per plan' };
    }
    return null;
  } },
  { field: 'cashBalanceAnnuityConversionMethod', na: true, test: function (s) {
    if (/not a cash balance plan|no cash balance/i.test(s.lower)) return { value: 'N/A' };
    if (/annuity conversion/i.test(s.lower) && /method|using|based on/i.test(s.lower)) {
      return { value: 'Conversion per plan equiv. basis' };
    }
    return null;
  } },
  // 32-34 Supplemental benefits
  { field: 'supplementalEligibility', na: true, test: function (s) {
    if (/no supplemental benefit/i.test(s.lower)) return { value: 'N/A' };
    if (/supplemental benefit|qualified social security supplement|qsupp/i.test(s.lower) && /eligib/i.test(s.lower)) {
      var m = s.lower.match(/age\s+(\d+|sixty-two|sixty-five)/);
      return { value: m ? 'Age ' + numWord(m[1]) + '; Social Security' : 'Supplemental benefit per plan' };
    }
    return null;
  } },
  { field: 'supplementalAmount', na: true, test: function (s) {
    if (/no supplemental benefit/i.test(s.lower)) return { value: 'N/A' };
    if (/supplemental benefit|qsupp/i.test(s.lower)) {
      var m = s.text.match(/\$\s*[\d,]+(?:\.\d{2})?\s*(?:per month|\/month)?/);
      if (m) return { value: 'Supplement ' + m[0] + '/mo' };
      m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of/);
      if (m) return { value: 'Supplement ' + m[1] + '%' };
    }
    return null;
  } },
  { field: 'supplementalDuration', na: true, test: function (s) {
    if (/no supplemental benefit/i.test(s.lower)) return { value: 'N/A' };
    if (/supplemental benefit|qsupp/i.test(s.lower) && /(until|through|to age|for)\s/i.test(s.lower)) {
      var m = s.lower.match(/until (?:age\s+)?(\d+|sixty-two|sixty-five)/);
      if (m) return { value: 'To age ' + numWord(m[1]) };
      return { value: 'Per plan' };
    }
    return null;
  } },
  // 35 Normal single form
  { field: 'normalSingleForm', test: function (s) {
    if (/single life annuity/i.test(s.lower)) {
      if (/three.{0,10}years certain|3 years certain/i.test(s.lower)) return { value: '3-yr certain + life annuity' };
      return { value: 'Single life annuity; monthly for life' };
    }
    // St. Rose §5.1: "Pension, payable for three (3) years certain and life
    // thereafter" — no "single life annuity" phrase in that sentence.
    if (/three\s*\(?3\)?\s*years certain and life thereafter/i.test(s.lower)) {
      return { value: '3-yr certain + life annuity' };
    }
    // Blond §6.01: Normal Form is "an annuity which provides monthly
    // payments ... continuing for his lifetime" (not "annuity for the life
    // of the Participant" — that wording does not occur in Blond).
    if (/normal form/i.test(s.lower) && /annuity which provides monthly payments/i.test(s.lower) && /continuing for his lifetime/i.test(s.lower)) {
      return { value: 'Single life annuity; monthly for life' };
    }
    if (/normal form/i.test(s.lower) && /annuity for the life of the participant/i.test(s.lower)) {
      return { value: 'Single life annuity; monthly for life' };
    }
    if (/normal form.*single/i.test(s.lower)) return { value: 'Single life annuity; monthly for life' };
    return null;
  } },
  // 36 Normal married form — the survivor percentage is read ONLY
  // when the plan states it (qjsaPercent). A bare "Qualified Joint
  // and Survivor Annuity" with no percentage is not a 50% survivor
  // annuity: no percentage is inferred, for the QJSA or (defect 7)
  // for the QPSA. Waiver, election, notification, QDRO and required-
  // distribution sentences that merely name the QJSA are not the
  // form: only a sentence stating the survivor percentage, or the
  // definition sentence when no sentence in the document states one,
  // owns this field.
  { field: 'normalMarriedForm', test: function (s, ctx) {
    if (/qualified joint and survivor annuity/i.test(s.lower)) {
      var pct = qjsaPercent(s.text);
      if (pct !== null) return { value: 'Qualified joint + ' + pct + '% survivor annuity', structured: { survivorPercent: pct, form: 'QJSA' } };
      if (!/shall mean|\bmeans\b/i.test(s.lower)) return null;
      if (!/survivor/i.test(s.lower)) return null;
      if (ctx && ctx.sentences) {
        for (var i = 0; i < ctx.sentences.length; i++) {
          if (qjsaPercent(ctx.sentences[i].text) !== null) return null;
        }
      }
      return { value: 'Qualified joint + survivor annuity; % not stated', structured: { survivorPercent: null, form: 'QJSA' } };
    }
    return null;
  } },
  // 37 Form conversion basis
  { field: 'formConversionBasis', test: function (s) {
    if (/actuarial (equivalent|equivalence)/i.test(s.lower) && (/form|conversion|basis/i.test(s.lower))) {
      var m = s.text.match(/(UP-1984|Unisex Pension 1984|1983 GAM|RP-2000|applicable mortality)[^.]{0,40}?(\d+(?:\.\d+)?)\s*(?:%|percent)/i);
      if (m) return { value: 'Actuarial equiv.; ' + m[1].replace('Unisex Pension 1984', 'UP-1984') + ', ' + m[2] + '%' };
      return { value: 'Actuarial equiv.; plan rate + mortality' };
    }
    return null;
  } },
  // 38 Early retirement adjustment — defect 4: parseReductionSegments
  // reads every reduction segment (exact fractions, periods, groups,
  // subsidized) instead of one phrasing. 1/180 is kept as 1/180, never
  // rounded and never confused with 1/120.
  { field: 'earlyRetirementAdjustment', test: function (s) {
    if (!/early retirement/i.test(s.lower) && !/reduced/i.test(s.lower) && !/early retirement/i.test(s.sectionText)) return null;
    var segs = parseReductionSegments(s.text);
    if (segs.length) return { value: reductionSegmentsValue(segs), structured: { adjustments: segs } };
    return null;
  } },
  // 39 Late retirement adjustment
  { field: 'lateRetirementAdjustment', test: function (s) {
    var inLateSection = /late retirement|postponed retirement/i.test(s.sectionText);
    if (!/late retirement|postponed retirement/i.test(s.lower) && !inLateSection) return null;
    if (/actuarial (equivalent|increase)/i.test(s.lower)) return { value: 'Actuarial increase per mo deferral after 65' };
    if (inLateSection && /actuarial equivalent/i.test(s.lower)) return { value: 'Actuarial increase per mo deferral after 65' };
    return null;
  } },
  // 40 Suspension of benefits
  { field: 'suspensionOfBenefits', test: function (s) {
    // St. Rose §3.4 never says "suspend": "works more than forty (40) hours
    // per month ... no Pension payments shall be made".
    if (/no pension payments shall be made/i.test(s.lower)) {
      var h = s.lower.match(/more than (\d+|forty)\s*(?:\(\d+\))?\s+hours? per month/);
      if (h) return { value: 'Suspended in re-employment >' + numWord(h[1]) + ' hrs/mo' };
      return { value: 'Suspended in re-employment' };
    }
    if (!/suspend/i.test(s.lower)) return null;
    var m = s.lower.match(/(\d+|forty)\s+or more hours? per month/);
    if (m) return { value: 'Suspended in re-employment ≥' + numWord(m[1]) + ' hrs/mo; notice required' };
    if (/re-employment|reemployment/i.test(s.lower)) return { value: 'Suspended in re-employment; notice required' };
    return null;
  } },
  // 41 Disability benefit
  { field: 'disabilityBenefit', test: function (s) {
    if (!/disability/i.test(s.lower)) return null;
    if (/accrued benefit/i.test(s.lower) && !/eligib/i.test(s.lower)) {
      return { value: 'Accrued benefit at disability; unreduced' };
    }
    return null;
  } },
  // 42 Pre-retirement death — defect 7: the QPSA percentage is read
  // ONLY when the source states it for the QPSA itself. The old rule
  // wrote "50% accrued benefit" for every QPSA sentence — that 50%
  // was the QJSA survivor percentage (St. Rose §5(e), Blond §1.48),
  // not a QPSA percentage: both sample plans define the QPSA by
  // reference to the QJSA the spouse would have received, and neither
  // states a QPSA percentage of its own. A QPSA with no stated
  // percentage reads "QPSA for spouse; % not stated in plan" — never
  // the QJSA's number. A pre-retirement lump-sum death benefit is a
  // separate benefit in the same section (rules §J), read as such.
  { field: 'preRetirementDeathBenefit', test: function (s, ctx) {
    if (/qualified pre-retirement survivor annuity|qpsa/i.test(s.lower)) {
      var q = parseQpsa(s.text);
      if (q && q.percentStated) return { value: qpsaValue(q), structured: q };
      // No percentage in this sentence: claim "% not stated" only
      // when no QPSA sentence in the document states one — a stated
      // percentage elsewhere owns this field, and a "% not stated"
      // reading is not a rival value.
      if (ctx && ctx.sentences) {
        for (var i = 0; i < ctx.sentences.length; i++) {
          var oq = parseQpsa(ctx.sentences[i].text);
          if (oq && oq.percentStated) return null;
        }
      }
      return { value: 'QPSA for spouse; % not stated in plan', structured: { percent: null, percentStated: false, spouse: true, lumpSum: null, conditions: [] } };
    }
    // A pre-retirement lump-sum death benefit (rules §J: note BOTH the
    // QPSA and the pre-retirement lump sum). It is not a QPSA and
    // carries no QPSA percentage. Guards: pre-retirement only (a
    // "dies after the commencement" benefit is post-retirement); not
    // a Committee-directed cash-out of vested interest; and when the
    // document also states a QPSA, the lump sum is read WITH it by
    // the section block rule, not as a rival value here.
    if (/pre-retirement.*death|death benefit/i.test(s.lower) && /spouse|beneficiary/i.test(s.lower) && /lump sum/i.test(s.lower)) {
      if (/after the commencement|after retirement|post-retirement/i.test(s.lower)) return null;
      if (/committee may direct|actuarial equivalent of the (entire )?vested/i.test(s.lower)) return null;
      if (!/pre-retirement|dies before|before retirement|before (his|her|the) annuity starting date/i.test(s.lower)) return null;
      if (ctx && ctx.sentences && ctx.sentences.some(function (x) { return /qualified pre-retirement survivor annuity|qpsa/i.test(x.lower); })) return null;
      var lm = s.text.match(/\$\s*[\d,]+(?:\.\d{2})?/);
      return { value: 'Pre-retirement lump-sum death benefit' + (lm ? ' ' + lm[0] : '') + ' for spouse', structured: { percent: null, percentStated: false, spouse: true, lumpSum: { stated: true, amount: lm ? lm[0] : null }, conditions: conditionPhrases(s.text) } };
    }
    // The generic branch must not fire on optional-form elections or
    // required-distribution sentences (§7.02/§7.04 in Blond), which mention
    // death benefits but do not state the pre-retirement benefit. §7.04
    // says "entire Vested Accrued Benefit", not "entire death benefit".
    if (/optional form|required distribution|entire/i.test(s.lower)) return null;
    if (/pre-retirement.*death|death benefit/i.test(s.lower) && /spouse/i.test(s.lower)) {
      return { value: 'Pre-retirement death benefit for spouse', structured: { percent: null, percentStated: false, spouse: true, lumpSum: null, conditions: conditionPhrases(s.text) } };
    }
    return null;
  } },
  // 43 Post-retirement death
  { field: 'postRetirementDeathBenefit', test: function (s) {
    // Blond §6.03(c): Joint and Survivor Annuity with 50/75/100% survivor.
    if (/joint and survivor/i.test(s.lower) && /fifty.*seventy-five.*one hundred|50.*75.*100/i.test(s.lower)) {
      return { value: 'Survivor annuity 50/75/100% per elected form' };
    }
    if (!/death benefit|survivor benefit/i.test(s.lower)) return null;
    if (/after the commencement|post-retirement|after retirement/i.test(s.lower)) {
      return { value: 'Survivor benefit per elected form, if any' };
    }
    return null;
  } },
  { field: 'vestingScheduleDeferred', test: function (s) {
    if (!/vest(ing|ed)/i.test(s.lower)) return null;
    if (/five-year cliff|five year cliff/i.test(s.lower)) return { value: '5-yr cliff: 0% <5 yrs; 100% at 5 yrs' };
    var m = s.lower.match(/less than\s+(\d+|ten)\s*(?:years? of (?:vesting )?service)?[^.]{0,30}?0\s*%\s*[^.]{0,60}?(\d+|ten)\s+or more[^.]{0,30}?100\s*%/);
    if (m) return { value: numWord(m[1]) + '-yr cliff: 0% <' + numWord(m[1]) + ' yrs; 100% at ' + numWord(m[2]) + ' yrs' };
    m = s.lower.match(/less than\s+(\d+|four)\s*[^.]{0,20}?0\s*%/);
    if (m) {
      // graded table: "Less than 4 0% / 4 40 / 5 50 ... 10 or more 100" — the
      // sentence carries the first row only; the full table is read by the
      // table rule below. Here return the cliff floor only if 100% is in it.
      var full = s.lower.match(/(\d+)\s+or more[^.]{0,20}?100\s*%/);
      if (full) return { value: 'Graded: 0% <' + numWord(m[1]) + ' yrs; 100% at ' + numWord(full[1]) + ' yrs' };
    }
    if (/100 percent vested after (five|ten)/i.test(s.lower)) {
      var y = s.lower.match(/100 percent vested after (five|ten)/)[1];
      return { value: numWord(y) + '-yr cliff: 0% <' + numWord(y) + ' yrs; 100% at ' + numWord(y) + ' yrs' };
    }
    // Prose graded schedule ("0 percent vested with less than 3 years
    // ..., 20 percent vested with 3 years ..., 100 percent vested with
    // 7 or more years") — structured rows, like the table form.
    var prose = vestingProseSchedule(s.text);
    if (prose) {
      var v = vestingTableToValue(prose.map(function (r) { return [r.years, r.percent]; }));
      if (v) return { value: v, structured: { kind: prose.length === 2 ? 'cliff' : 'graded', fullVestingYears: prose[prose.length - 1].years, schedule: prose } };
    }
    return null;
  } },
  // 45 Cash-out
  { field: 'cashOutDeferred', test: function (s) {
    if (!/cash-out|cash out|lump sum/i.test(s.lower)) return null;
    var m = s.text.match(/\$\s*([\d,]+)/);
    if (m && /or less|not (?:greater|more) than|does not exceed|less than/i.test(s.lower)) {
      return { value: 'Lump sum ≤$' + m[1] };
    }
    return null;
  } },
  // 46 One-year break in service
  { field: 'oneYearBreakInService', test: function (s) {
    if (!/one year break in service|one-year break/i.test(s.lower) && !/one year break in service/i.test(s.sectionText)) return null;
    var m = s.lower.match(/not completed more than\s+((?:five hundred|one thousand|[\d,]+)(?:\s*\(\d+\))?)\s+hours?/);
    if (m) { var n = numWord(m[1]); if (n !== null) return { value: 'Break after plan yr <' + n.toLocaleString('en-US') + ' hrs' }; }
    m = s.lower.match(/less than\s+((?:five hundred|one thousand|[\d,]+)(?:\s*\(\d+\))?)\s+hours?/);
    if (m) { var n2 = numWord(m[1]); if (n2 !== null) return { value: 'Break after plan yr <' + n2.toLocaleString('en-US') + ' hrs' }; }
    return null;
  } },
  // 47 Transfer provisions
  { field: 'transferProvisions', test: function (s) {
    if (/no transfers?/i.test(s.lower)) return { value: 'No transfers in/out' };
    // Anti-alienation ("transfer, assignment, pledge..."), plan mergers,
    // and trustee transfers of the trust fund are not participant transfer
    // provisions.
    if (/alienation|assignment|merger|consolidation|trust fund|trustee|deferred compensation/i.test(s.lower)) return null;
    if (/transfer/i.test(s.lower) && /service|benefit/i.test(s.lower)) {
      return { value: 'Transfers per plan' };
    }
    return null;
  } },
  // 48-50 Mandatory EEC — defect 8: mandatory, voluntary and employer
  // contributions are three different things, and a discontinued
  // contribution is still a provision (rules §§M/N: complete even if
  // discontinued). "Mandatory Participant Contributions" is the same
  // provision under its plan name. An employer-contribution sentence
  // never reads as an employee contribution: the term gate requires
  // "mandatory ... contributions" (employee or participant), and a
  // bare "failure to make mandatory employee contributions" reference
  // is not a provision (it needs a rate, a "shall contribute"
  // statement, or a discontinuance).
  { field: 'mandatoryEECContributions', na: true, test: function (s) {
    // A question on an IRS form is not a plan provision.
    if (/\?/.test(s.text)) return null;
    if (/no mandatory (employee |participant )?contributions?/i.test(s.lower)) return { value: 'N/A' };
    if (/no contributions are required/i.test(s.lower)) return { value: 'N/A' };
    var p = parseEmployeeContributions(s.text, 'mandatory');
    if (!p) return null;
    if (p.neverRequired) return { value: 'N/A' };
    // A rate, a "shall contribute" statement, or a discontinuance is
    // a provision; a bare reference ("failure to make mandatory
    // employee contributions") is not.
    if (p.rate !== null || p.discontinued || /shall contribute|are required/i.test(s.lower)) {
      return { value: employeeContributionsValue(p), structured: p };
    }
    return null;
  } },
  { field: 'mandatoryEECInterest', na: true, test: function (s) {
    // A question on an IRS form is not a plan provision.
    if (/\?/.test(s.text)) return null;
    if (/no mandatory (employee |participant )?contributions?/i.test(s.lower)) return { value: 'N/A' };
    if (/no contributions are required/i.test(s.lower)) return { value: 'N/A' };
    if (/mandatory (employee |participant )?contributions?/i.test(s.lower) && /interest/i.test(s.lower)) {
      var im = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/);
      return { value: im ? 'Interest on EEC ' + im[1] + '%' : 'Interest on EEC per plan', structured: { kind: 'mandatory', rate: im ? parseFloat(im[1]) : null, interest: true, discontinued: false, discontinuedDate: null, remainsAtDopt: false, neverRequired: false, refund: false, conditions: [] } };
    }
    return null;
  } },
  { field: 'mandatoryEECWithdrawn', na: true, test: function (s) {
    // A question on an IRS form is not a plan provision.
    if (/\?/.test(s.text)) return null;
    if (/no mandatory (employee |participant )?contributions?/i.test(s.lower)) return { value: 'N/A' };
    if (/no contributions are required/i.test(s.lower)) return { value: 'N/A' };
    // A §416 nonforfeitability cross-reference ("shall not be forfeited
    // ... or a withdrawal of mandatory employee contributions", Blond
    // §20.05) is not a withdrawal provision.
    if (/nonforfeitab|shall not be forfeited/i.test(s.lower)) return null;
    if (/mandatory (employee |participant )?contributions?/i.test(s.lower) && /withdraw|refund/i.test(s.lower)) {
      var p = parseEmployeeContributions(s.text, 'mandatory');
      var v = 'EEC withdrawn: refund per plan';
      if (p && p.discontinued) v += '; discontinued' + (p.discontinuedDate ? ' ' + p.discontinuedDate : '');
      return { value: v, structured: p || { kind: 'mandatory', rate: null, discontinued: false, discontinuedDate: null, remainsAtDopt: false, neverRequired: false, refund: true, interest: false, conditions: [] } };
    }
    return null;
  } },
  // 51 Voluntary EEC — defect 8: voluntary is not mandatory, and a
  // discontinued voluntary contribution is a provision with a date
  // ("Voluntary employee contributions were discontinued effective
  // January 1, 1990; balances remain"), not "No voluntary EEC".
  // "Voluntary Contributions by Participants" is the same provision
  // under its plan name. An employer-contribution sentence never
  // reads as a voluntary employee contribution.
  { field: 'voluntaryEEC', test: function (s) {
    // A question on an IRS form is not a plan provision.
    if (/\?/.test(s.text)) return null;
    var p = parseEmployeeContributions(s.text, 'voluntary');
    if (!p) return null;
    if (p.discontinued) return { value: employeeContributionsValue(p), structured: p };
    if (p.neverRequired) return { value: 'No voluntary EEC', structured: p };
    // The permission verbs, in noun or verb form: "Voluntary
    // Contributions are permitted", "Employees may contribute
    // voluntarily", "a Participant may elect to make Voluntary
    // Contributions". An employer-contribution sentence never reaches
    // here (parseEmployeeContributions refuses it).
    if (/permitted|allowed|may (be )?made|may (elect to )?(make|contribute)|may elect|are eligible|contribute voluntarily/i.test(s.lower)) {
      return { value: p.rate !== null ? 'Voluntary EEC ' + p.rate + '% of comp' : 'Voluntary EEC per plan', structured: p };
    }
    return null;
  } },
  // 52 Top-heavy
  { field: 'topHeavy', test: function (s) {
    if (!/top-heavy/i.test(s.lower)) return null;
    // "shall not be considered a Top-Heavy Plan for any Plan Year in which
    // [the aggregation group] is not Top-Heavy" is a conditional exclusion,
    // not a determination that the plan was not top-heavy.
    if (/shall not be considered a top-heavy plan/i.test(s.lower)) return null;
    if (/was not top-heavy|is not top-heavy|never top-heavy|not top-heavy in any/i.test(s.lower)) return { value: 'Not top-heavy' };
    // "The Plan will be considered a Top-Heavy Plan for the Plan Year
    // if ... [the 60% test] ..." (St. Rose §6.2(a)): the determination
    // itself — the 60% test in the same sentence decides. No earlier
    // branch matched it: it is neither "is or becomes" nor "is
    // Top-Heavy if" (the words are "considered a Top-Heavy Plan for
    // the Plan Year if"), and it must sit AFTER the "shall not be
    // considered" exclusion above, which fires on the companion
    // sentence ("...shall not be considered a Top-Heavy Plan for any
    // Plan Year in which [the aggregation group] is not Top-Heavy").
    if (/will be considered a top-heavy plan/i.test(s.lower)) return { value: 'If 60% test met' };
    // "If this Plan is or becomes Top-Heavy" (Blond §20.01, St. Rose §6.2):
    // a conditional provision, not a determination — the 60% test decides.
    if (/is or becomes top-heavy/i.test(s.lower)) return { value: 'If 60% test met' };
    // "this Plan is Top-Heavy if any of the following conditions apply"
    // (Blond §20.02(j)) is the definition — the 60% test decides.
    if (/is top-heavy if|top-heavy if any/i.test(s.lower)) return { value: 'If 60% test met' };
    // "For any Plan Year in which this Plan is Top-Heavy, the following
    // vesting schedule shall automatically apply" (Blond §20.06) is a
    // conditional ("IF top-heavy, THEN this schedule"), not a
    // determination that the plan was top-heavy.
    if (/for any plan year in which/i.test(s.lower)) return null;
    if (/plan is top-heavy/i.test(s.lower)) return { value: 'Top-heavy' };
    return null;
  } },
  // 53-57 Top-heavy details
  { field: 'topHeavyMinimumAppliesToKey', na: true, test: function (s) {
    // Blond §20.03 / St. Rose §6.2(b): the minimum is for Non-Key Employees.
    if (/top-heavy minimum/i.test(s.lower) && /non-key employee/i.test(s.lower)) {
      return { value: 'Non-key only' };
    }
    if (/top-heavy minimum benefit/i.test(s.lower) && /key employees?/i.test(s.lower)) {
      return { value: /in addition to non-key/i.test(s.lower) ? 'Yes, key + non-key' : 'Key employees only' };
    }
    return null;
  } },
  { field: 'topHeavyService', na: true, test: function (s) {
    if (/top-heavy service/i.test(s.lower)) {
      var h = hoursValue(s);
      return { value: h || 'Top-heavy svc per plan' };
    }
    return null;
  } },
  { field: 'topHeavyAverageCompensation', na: true, test: function (s) {
    if (/top-heavy average compensation/i.test(s.lower)) return { value: 'Top-heavy avg comp per plan' };
    return null;
  } },
  { field: 'topHeavyMinimumFormula', na: true, test: function (s) {
    if (/top-heavy minimum benefit/i.test(s.lower)) {
      var pm = matchPercent(s.lower, 'of');
      return { value: pm ? 'Top-heavy min ' + pm.percent + '%' : 'Top-heavy min per plan' };
    }
    return null;
  } },
  { field: 'topHeavyVesting', na: true, test: function (s) {
    if (/top-heavy vesting/i.test(s.lower)) return { value: 'Top-heavy vesting per plan' };
    return null;
  } },
  // 58 Default actuarial equivalence — shared value reader, also used
  // by the §1.02 / §2.1 block rule below: mortality table + set-back
  // (digits or words, with an optional parenthetical digit: "set back
  // two (2) years") + interest rate. The definition lives in the
  // definitions article/section (St. Rose §2.1(b), Blond §1.02).
  // Two traps, both found on the app-extracted text: (a) the defined
  // term is written "Actuarial (or Actuarially) Equivalent" — a
  // parenthetical sits between the words, so a plain /actuarial
  // (equivalent|equivalence)/ never matches; (b) OCR splits the word
  // ("Actuarial Equiva lent", §6.1). And the §6.1 sentence ("Actuarial
  // Equivalent of the Dollar Limitation ... with 5% interest") is the
  // 415-limit equivalence, not the plan default — it used to win and
  // report a generic value with the wrong section.
  { field: 'defaultActuarialEquivalence', test: function (s) {
    if (!/actuarial\s+(?:\([^)]*\)\s*)?equiva\s*len/i.test(s.lower)) return null;
    // §19.02/§20.02 sentences are the 415-limit actuarial equivalence,
    // not the plan's default (§1.02) — the block rule owns this field.
    if (s.section === '19.02' || s.section === '20.02') return null;
    // A pointer to the definition ("based on the mortality table
    // described in Section 2.1(b)") or to the Dollar Limitation is not
    // the definition itself.
    if (/dollar limitation|maximum pension|described in section|solely for the purposes of/i.test(s.lower)) return null;
    var v = actuarialEquivalenceValue(s.text);
    return v ? { value: v } : null;
  } },
  // 59 Consensual lump sum
  { field: 'consensualLumpSum', test: function (s) {
    if (!/lump sum/i.test(s.lower)) return null;
    if (/spousal consent|consent of (his|her|the) spouse/i.test(s.lower)) {
      return { value: 'Lump sum with spousal consent' };
    }
    var m = s.text.match(/\$\s*([\d,]+)/);
    // A cash-out threshold sentence is not a consensual lump-sum election:
    // require an election or consent in the same sentence.
    if (m && /elect|consent/i.test(s.lower) && /or less|not (?:greater|more) than/i.test(s.lower)) return { value: 'Lump sum ≤$' + m[1] + ', or with spousal consent' };
    return null;
  } },
  // 60 Additional provisions of note
  { field: 'additionalProvisions', test: function (s) {
    if (/accruals? (were )?frozen|benefit accruals? (were )?frozen|accrued benefit shall be frozen|accrual.*ceased/i.test(s.lower)) {
      var d = parseDate(s.text);
      return { value: 'Accruals frozen' + (d ? ' ' + d : '') };
    }
    if (/dollar limitation/i.test(s.lower) && /lesser of/i.test(s.lower)) {
      var dl = s.text.match(/\$\s*[\d,]+/);
      if (dl) return { value: '415 max ' + dl[0] + '/mo' };
      return null;
    }
    if (/no cost-of-living|no cola/i.test(s.lower)) return { value: 'No COLA' };
    return null;
  } },
  // 61 Majority owners
  { field: 'majorityOwners', test: function (s) {
    if (!/majority owner/i.test(s.lower)) return null;
    if (/no majority owners?|none/i.test(s.lower)) return { value: 'None' };
    return { value: 'Per plan' };
  } },
];

// Parse one vesting-table row line ("Less than 4  0%", "5  50", "10 or more  100").
// OCR digit fixes scoped to the row: "so" for 50, "8O" for 80 — only here,
// never in prose, and only where the row already parses as years + percent.
function vestingTableRow(line) {
  var l = String(line).trim()
    .replace(/\bso\b/gi, '50')
    .replace(/\b8O\b/g, '80').replace(/\b9O\b/g, '90').replace(/\b7O\b/g, '70');
  var m = l.match(/^(?:less than\s+)?(\d+|ten|five|fifty)\s*(?:or more)?\s+(\d+)\s*%?$/i);
  if (!m) return null;
  return [numWord(m[1]), parseInt(m[2], 10)];
}

// --- block rules ---------------------------------------------------------
// Sentence rules cannot see provisions that are (a) split across lines in a
// list, (b) stated in a table, or (c) only meaningful inside one operative
// section. Block rules search a section-scoped slice of the cleaned text
// instead. Each run(text, ctx) returns {value, section, note} or null.
// A block candidate BEATS sentence candidates for the same field (it is the
// more precise reading); see the assembly step in scrapePlanText.
var BLOCK_RULES = [
  // 19 Accrued benefit formula — section block (defect 3): the
  // formula can span sentences (tiers, divisor, cap in separate
  // sentences of the same section), so the whole operative section
  // is parsed, not one sentence. The unit-benefit table form stays
  // with its own block rule below. The block is cut at the next
  // "Section N.N" line as well as at the next bare-number heading,
  // so a following section (accrual factor, short service) cannot
  // leak its numbers into the formula.
  { field: 'accruedBenefitFormula', run: function (text) {
    var blocks = sectionBlocks(text, [/5\.01\s+normal retirement/i, /5\.1\s+normal retirement/i, /5\.1\s+amount of/i]);
    if (!blocks.length) return null;
    var results = [];
    blocks.forEach(function (blk) {
      var b = blk.text;
      if (/unit benefit/i.test(b)) return;
      var p = parseBenefitFormula(flat(b));
      if (!p) return;
      var sec = (b.match(/^\s*(\d+\.\d+)/) || [])[1] || '5.1';
      results.push({ value: benefitFormulaValue(p), section: sec, sourceText: flat(b).slice(0, 600), structured: p });
    });
    if (!results.length) return null;
    // Two restatements that disagree are a conflict, not a tiered
    // formula: decline so the sentence rules surface it as ambiguous.
    if (results.some(function (r) { return r.value !== results[0].value; })) return null;
    return results[0];
  } },
  // 38 Early retirement adjustment — section block (defect 4): the
  // adjustment can state separate factors for separate groups (or a
  // subsidized factor) in different sentences of the same section, so
  // the whole operative section is parsed for segments.
  { field: 'earlyRetirementAdjustment', run: function (text) {
    var blocks = sectionBlocks(text, [/5\.02\s+early retirement/i, /5\.2\s+early/i]);
    if (!blocks.length) return null;
    var results = [];
    blocks.forEach(function (blk) {
      var b = blk.text;
      var segs = parseReductionSegments(flat(b));
      if (!segs.length) return;
      var sec = (b.match(/^\s*(\d+\.\d+)/) || [])[1] || '5.02';
      var sents = flat(b).split(/(?<=[.!?])\s+/).filter(function (s) { return /reduc|1\/\d+|percent per|unreduced|subsidized/i.test(s); });
      results.push({ value: reductionSegmentsValue(segs), section: sec, sourceText: sents.join(' ').slice(0, 600), structured: { adjustments: segs } });
    });
    if (!results.length) return null;
    if (results.some(function (r) { return r.value !== results[0].value; })) return null;
    return results[0];
  } },
  // 23 Average compensation — definition-section block (defect 6):
  // the definition can state the averaging period in one sentence
  // and exclusions / the less-than-period rule / partial-year
  // annualization in the next, so the whole definition section is
  // parsed. A divisor with no averaging period is a definition
  // (Blond §1.10).
  { field: 'averageCompensation', run: function (text) {
    var blocks = sectionBlocks(text, [/1\.10\s+["']?average/i, /5\.3\s+average/i]);
    if (!blocks.length) return null;
    var results = [];
    blocks.forEach(function (blk) {
      var b = blk.text;
      var p = parseAverageCompensation(flat(b));
      if (!p) return;
      var sec = (b.match(/^\s*(\d+\.\d+)/) || [])[1] || null;
      results.push({ value: averageCompensationValue(p), section: sec, sourceText: flat(b).slice(0, 600), structured: p });
    });
    if (!results.length) return null;
    if (results.some(function (r) { return r.value !== results[0].value; })) return null;
    return results[0];
  } },
  // 42 Pre-retirement death benefit — section block (defect 7): the
  // QPSA percentage, when stated, may sit in a different sentence of
  // the section than the QPSA mention. The percentage is taken ONLY
  // from a QPSA sentence in the section — never from a QJSA
  // cross-reference sentence ("equal to the amounts which would be
  // payable as a survivor annuity under the Qualified Joint and
  // Survivor Annuity"), and never from another section.
  { field: 'preRetirementDeathBenefit', run: function (text) {
    var blocks = sectionBlocks(text, [/7\.02\s+qualified pre-retirement/i, /7\.01\s+pre-retirement death/i, /7\.1\s+pre-retirement/i]);
    if (!blocks.length) return null;
    var results = [];
    blocks.forEach(function (blk) {
      var b = blk.text;
      var fb = flat(b);
      var q = parseQpsa(fb);
      if (!q) return;
      var pctStated = null;
      fb.split(/(?<=[.!?])\s+/).forEach(function (s) {
        if (!/qpsa|qualified pre-retirement survivor annuity/i.test(s)) return;
        // Parenthetical digit percent ("fifty percent (50%) of the
        // Participant's Accrued Benefit"): the digits sit in parens
        // after the word percent, so the plain pattern misses it.
        var pm = s.match(/\(\s*(\d+(?:\.\d+)?)\s*%\s*\)\s+of\s+(?:the\s+)?(?:participant'?s\s+)?(?:accrued benefit|vested accrued benefit)/i);
        if (pm) { pctStated = parseFloat(pm[1]); return; }
        // Digits or words ("50 percent of ...", "fifty percent of
        // ..."): the same general percent reader as parseQpsa — a
        // percent written only in words, with no parenthetical
        // digits, is still a stated percent. Never the QJSA's number:
        // the percent must be followed by "of ... Accrued Benefit".
        var pm2 = matchPercent(s, 'of\\s+(?:the\\s+)?(?:participant\'?s\\s+)?(?:accrued benefit|vested accrued benefit)');
        if (pm2) { pctStated = pm2.percent; return; }
        var eq = s.match(/(?:equal to|amount equal to)\s+/i);
        if (eq) { var pm3 = matchPercent(s.slice(eq.index + eq[0].length), ''); if (pm3) pctStated = pm3.percent; }
      });
      q.percent = pctStated; q.percentStated = pctStated !== null;
      var sec = (b.match(/^\s*(\d+\.\d+)/) || [])[1] || '7.02';
      var sents = fb.split(/(?<=[.!?])\s+/).filter(function (s) { return /qpsa|qualified pre-retirement survivor annuity|lump sum death benefit/i.test(s); });
      results.push({ value: qpsaValue(q), section: sec, sourceText: sents.join(' ').slice(0, 600), structured: q });
    });
    if (!results.length) return null;
    if (results.some(function (r) { return r.value !== results[0].value; })) return null;
    return results[0];
  } },
  // 9 Early reduced — list form (Blond §4.02: (a) Age 45, (b) 15 yrs Credited
  // Service, or (c) 10 yrs Vesting Service + (d) within 10 yrs of NRD).
  // Any section headed for early retirement, not only §4.02 (v0.11.3,
  // R5-02/3): a plan numbering it §3.2 gets the same reading — but
  // only for a LIST-form section (see the list-form guard below): a
  // single-sentence section is the sentence rule's job (it owns the
  // unreduced / reduction guards), and a block reading must never
  // override them. The numbered patterns stay first, so a §4.02 still
  // wins its own block when both numberings exist in one document.
  // The section the block actually carries is reported — §3.2 reports
  // "3.2", never the hardcoded "4.02".
  { field: 'earlyReducedAgeService', run: function (text) {
    var b = sectionBlock(text, [/4\.02[\s\S]{0,40}?early retirement/i, /4\.2\s+early retirement/i]);
    var generalised = false;
    if (!b) {
      b = sectionBlock(text, [/\d+\.\d+\s+early retirement/i]);
      generalised = !!b;
    }
    if (!b) return null;
    // Phrases span OCR line breaks ("within ten (10) years\nof his
    // Normal Retirement Date"), and .* does not match \n — flatten first.
    b = flat(b);
    var secM = b.match(/^\s*(?:section\s+)?(\d+\.\d+)/i);
    var sec = secM ? secM[1] : '4.02';
    var age = null, yrs = [];
    var am = b.match(/age\s+(?:of\s+)?(\d+|forty-five|fifty-five)/i);
    if (am) age = numWord(am[1]);
    if (age === null) {
      var bm = b.match(/(fifty-fifth|fifty fifth|forty-fifth|forty fifth)\s*\(?\d+\)?\s*birthday/i);
      if (bm) age = bm[1].indexOf('fifty') === 0 ? 55 : 45;
      else {
        var bm2 = b.match(/\((\d+)\)\s*birthday/i);
        if (bm2) age = parseInt(bm2[1], 10);
      }
    }
    // Collect every "N Years of X Service" in the block with its kind,
    // in the shared NUMBER_TOKEN reader (v0.11.3, R5-02/4): word-form
    // years ("thirty (30)") read as 30 — the old hardcoded
    // (\d+|fifteen|ten) dropped them entirely. Plain "Service" counts
    // too ("ten (10) or more years of Service", St. Rose §4.2).
    // "ofVesting" (Blond §4.02(c)) has no space after "of", so the space
    // after "of" and after the kind word is optional.
    var collected = collectServiceAlternatives(b);
    collected.forEach(function (y) { yrs.push({ n: y.n, kind: y.kind }); });
    if (generalised) {
      // List-form only: two or more service alternatives, or (a)/(b)
      // list markers. Anything else is a single-sentence section —
      // the sentence rule reads it (or deliberately declines it:
      // an unreduced sentence belongs to item 8, a "reduced by"
      // sentence is not an eligibility sentence at all).
      if (yrs.length < 2 && !/\(a\)[^.]{0,80}?\(b\)/i.test(b)) return null;
    }
    if (age === null && !yrs.length) return null;
    var parts = [];
    if (age !== null) parts.push('Age ' + age);
    if (yrs.length) {
      parts.push(yrs.map(serviceAlternativeLabel).join(', or '));
    }
    if (/within (ten|10).*years? of (his )?normal retirement date/i.test(b)) parts.push('within 10 yrs of NRD');
    return { value: parts.join('; '), section: sec, sourceText: blockQuote(b, [/age\s+(?:of\s+)?(?:\d+|forty-five|fifty-five)/i, /years?\s+of\s*(?:credited\s+|vesting\s+|benefit\s+)?service/i, /within (ten|10).*normal retirement date/i]) };
  } },
  // 14 Disability eligibility — block form (Blond §4.04, St. Rose §4.3).
  { field: 'disabilityEligibility', run: function (text) {
    var b = sectionBlock(text, [/4\.04[\s\S]{0,40}?disability/i, /4\.3\s+disability/i, /4\.04\s+disability/i]);
    if (!b) return null;
    b = flat(b);
    var age = null, yrs = null;
    var am = b.match(/attained age\s+(\d+|forty)/i);
    if (am) age = numWord(am[1]);
    var ym = b.match(/(\d+|ten)\s*(?:\(\d+\))?\s*(?:or more\s+)?years? of (?:credited |vesting |benefit )?service/i);
    if (ym) yrs = numWord(ym[1]);
    if (age === null && yrs === null && !/social security disability/i.test(b)) return null;
    var parts = [];
    if (age !== null) parts.push('Age ' + age);
    if (yrs !== null) parts.push(yrs + ' yrs service');
    if (/social security disability/i.test(b)) parts.push('Social Security disability');
    return { value: parts.join('; '), section: '4.04', sourceText: blockQuote(b, [/attained age/i, /years? of (?:credited |vesting |benefit )?service/i, /social security disability/i]) };
  } },
  // 12 Deferred vested early — St. Rose §5.4 ("within the ten-year (10)
  // period preceding his Normal Retirement Date ... ten (10) years of
  // Service"), Blond §8.04 (terminated before Early Retirement Age, met the
  // §4.02 requirements, may elect on attaining Early Retirement Age).
  { field: 'deferredVestedEarlyAgeService', run: function (text) {
    var b = sectionBlock(text, [/5\.4\s+deferred/i, /8\.04\s+distribution of vested/i]);
    if (!b) return null;
    // Blond §8.04 in the app-extracted text breaks the phrase across
    // lines ("eligible\nto elect an Early Retirement Benefit upon
    // attainment\nof his Early Retirement Age") — the literal spaces in
    // the pattern never matched. Flatten first.
    b = flat(b);
    if (/within the ten-year \(10\) period preceding/i.test(b)) {
      return { value: 'Within 10 yrs of NRD; 10 yrs service', section: '5.4', sourceText: blockQuote(b, [/within the ten-year/i, /ten \(10\) years of service/i]) };
    }
    if (/eligible to elect an early\s+retirement\s+benefit upon attainment of his early\s+retirement\s+age/i.test(b)) {
      return { value: 'Age 45; early-retirement reqs met', section: '8.04', sourceText: blockQuote(b, [/eligible to elect an early\s+retirement\s+benefit/i, /early\s+retirement\s+age/i]) };
    }
    return null;
  } },
  // 13 Late retirement — Blond §4.03 (postponed retirement, actuarial increase).
  { field: 'lateRetirement', run: function (text) {
    var b = sectionBlock(text, [/4\.03[\s\S]{0,40}?postponed/i]);
    if (!b) return null;
    b = flat(b);
    if (/postponed retirement/i.test(b)) return { value: 'After age 65; accrues to retirement', section: '4.03', sourceText: blockQuote(b, [/postponed retirement/i]) };
    return null;
  } },
  // 17 Benefit service — Blond §1.58 hours table (1,800 hrs = 1 yr, etc.).
  // The table comes in two forms: row form (pdftotext: "1,800 or More 1
  // Year ...") and column form (app extractor: the hours column, then
  // the values column — "1,800 or More 1,350 to 1,799 ... I Year 3/4
  // Year 1/2 Year"). Read the hours entries and the year-values as two
  // ordered lists and pair them by index, so both forms read the same.
  { field: 'benefitService', run: function (text) {
    var b = sectionBlock(text, [/1\.58[\s\S]{0,60}?year\s+of\s+credited\s+service/i]);
    if (!b) return null;
    var bf = flat(b);
    // Hours entries, in order: "1,800 or More", "1,350 to 1,799",
    // "1,000 to 1,349" (OCR "l,OOOto 1,349" is rejoined by cleanText to
    // "1,000to 1,349", so the space before "to" is optional), "Less
    // than 1,000".
    var hours = [];
    var hm = bf.match(/([\d,]+)\s+or more|([\d,]+)\s*to\s+([\d,]+)|less than\s+([\d,]+)/gi) || [];
    hm.forEach(function (h) {
      var mm = h.match(/([\d,]+)\s+or more|([\d,]+)\s*to\s+([\d,]+)|less than\s+([\d,]+)/i);
      if (mm) hours.push(mm[1] || mm[2] || mm[4]);
    });
    // Year-values, in order: "1 Year", "3/4 Year", "1/2 Year" (OCR "I"
    // for "1"). A trailing bare "0" row ("Less than 1,000 ... 0") has
    // no year-value and is not paired — same as the row-form reading.
    var values = [];
    var vm = bf.match(/(\d+\/\d+|1|I)\s*years?/gi) || [];
    vm.forEach(function (v) {
      var mm = v.match(/(\d+\/\d+|1|I)\s*years?/i);
      if (mm) values.push(mm[1] === 'I' ? '1' : mm[1]);
    });
    var n = Math.min(hours.length, values.length);
    if (n < 2) return null;
    var parts = [];
    for (var i = 0; i < n; i++) parts.push(hours[i] + ' hrs = ' + values[i] + ' yr');
    return { value: parts.join('; '), section: '1.58', sourceText: bf.slice(0, 600) };
  } },
  // 19 Unit-benefit table — Blond §5.01: first and last table amounts +
  // 30-year maximum. Only the first row carries a "$" (later rows are bare
  // numbers like "2/6/82 - 2/5/83 54.00"), so read the last number on each
  // table row.
  { field: 'accruedBenefitFormula', run: function (text) {
    var b = sectionBlock(text, [/5\.01\s+normal retirement/i]);
    if (!b || !/unit benefit/i.test(b)) return null;
    var rows = [];
    b.split(/\n/).forEach(function (line) {
    var m = line.match(/^\s*(?:hire to [\d\/]+|[\d\/]+ - [\d\/]+|[\d\/]+ - and after)\s+\$?\s*([\d,]+\.\d{2})\s*$/i);
      if (m) rows.push(m[1]);
    });
    if (rows.length < 2) return null;
    var max = b.match(/(?:maximum of|in excess of)\s+(thirty|30)\s*(?:\(?\s*30?\s*\)?)?\s*years?/i);
    return {
      value: 'Unit benefit $' + rows[0] + '–$' + rows[rows.length - 1] +
        ' per yr credited svc; max ' + (max ? '30' : '?') + ' yrs',
      section: '5.01',
      sourceText: b.split(/\n/).filter(function (line) {
        return /^\s*(?:hire to [\d\/]+|[\d\/]+ - [\d\/]+|[\d\/]+ - and after)\s+\$?\s*[\d,]+\.\d{2}\s*$/i.test(line) ||
          /(?:maximum of|in excess of)\s+(thirty|30)\s*(?:\(?\s*30?\s*\)?)?\s*years?/i.test(line);
      }).join(' ').slice(0, 600),
    };
  } },
  // 20 Accrual factor — unit-benefit plan: the unit-benefit table IS the
  // accrual (Blond §5.01: $42.00–$222.00 per year of Credited Service).
  { field: 'accrualFactor', run: function (text) {
    var b = sectionBlock(text, [/5\.01\s+normal retirement/i]);
    if (!b || !/unit benefit/i.test(b)) return null;
    var rows = [];
    b.split(/\n/).forEach(function (line) {
      var m = line.match(/^\s*(?:hire to [\d\/]+|[\d\/]+ - [\d\/]+|[\d\/]+ - and after)\s+\$?\s*([\d,]+\.\d{2})\s*$/i);
      if (m) rows.push(m[1]);
    });
    if (rows.length < 2) return null;
    return { value: 'Unit benefit $' + rows[0] + '–$' + rows[rows.length - 1] + ' per yr credited svc', section: '5.01', sourceText: b.split(/\n/).filter(function (line) { return /^\s*(?:hire to [\d\/]+|[\d\/]+ - [\d\/]+|[\d\/]+ - and after)\s+\$?\s*[\d,]+\.\d{2}\s*$/i.test(line); }).join(' ').slice(0, 600) };
  } },
  // 58 Default actuarial equivalence — Blond §1.02 states the definition
  // in the main sentence but the mortality table and interest only in the
  // (a)–(d) sub-items below it, so the sentence rule never sees them.
  // Generalised: any mortality table + set-back (words or digits) +
  // interest rate, in any definition section — §1.02 (Blond) or the (b)
  // sub-item of a §2.1 definitions section (St. Rose). The block
  // candidate beats sentence candidates, so a wrong block value would
  // hide the right sentence value; the shared reader returns null
  // unless table + rate are both present.
  { field: 'defaultActuarialEquivalence', run: function (text) {
    var b = sectionBlock(text, [/1\.02\s+["']?actuarial equivalent/i]);
    if (b) {
      var v = actuarialEquivalenceValue(flat(b));
      if (v) return { value: v, section: '1.02', sourceText: blockQuote(b, [/mortality/i, /interest/i, /actuarial equivalent/i]) };
    }
    var def = sectionBlock(text, [/2\.1\s+definitions/i]);
    var sb = subBlock(def, 'b', ['c', 'd']);
    if (sb) {
      var v2 = actuarialEquivalenceValue(flat(sb));
      if (v2) return { value: v2, section: '2.1', sourceText: blockQuote(sb, [/mortality/i, /interest/i, /actuarial equivalent/i]) };
    }
    return null;
  } },
  // "Annual Compensation taken into account for any year shall not exceed
  // two hundred thousand dollars ($200,000)".
  { field: 'compensationUsed', run: function (text) {
    var b = sectionBlock(text, [/19\.01\s+special definitions/i]);
    if (!b) return null;
    var cap = b.match(/\$\s*200,000/);
    if (!cap) return null;
    return { value: '415 comp; max $200,000/yr', section: '19.01', sourceText: blockQuote(b, [/\$200,000|two hundred thousand/i]) };
  } },
  // 45 Cash-out — Blond §6.04: two thresholds ($1,000 early, $5,000
  // normal/postponed/death). The sentence rule can only see one $ at a time.
  // The amounts are spelled out ("not greater than one thousand dollars
  // ($1,000)"), so the pattern allows words between "than" and the $.
  { field: 'cashOutDeferred', run: function (text) {
    var b = sectionBlock(text, [/6\.04[\s\S]{0,40}?payment of small amounts/i]);
    if (!b) return null;
    b = flat(b);
    var early = b.match(/not greater than[^.]{0,80}?\(\$([\d,]+)\)[^.]{0,120}?early retirement/i);
    var normal = b.match(/not greater than[^.]{0,80}?\(\$([\d,]+)\)[^.]{0,120}?(?:normal|postponed)/i);
    if (!early && !normal) return null;
    var parts = [];
    if (early) parts.push('≤$' + early[1] + ' early');
    if (normal) parts.push('≤$' + normal[1] + ' normal/postponed/death');
    return { value: 'Lump sum ' + parts.join('; '), section: '6.04', sourceText: blockQuote(b, [/not greater than[^.]{0,80}?\(\$/i]) };
  } },
  // 53 Top-heavy applies to key — Blond §20.03 (heading) / St. Rose §6.2(b)
  // sub-block. The minimum is for Non-Key Employees; St. Rose §6.2(b) does
  // not say so in the plan text, so it stays missing there (honest).
  { field: 'topHeavyMinimumAppliesToKey', run: function (text) {
    var b = sectionBlock(text, [/20\.03\s+top-heavy minimum/i]);
    if (b && /non-key employee/i.test(flat(b))) return { value: 'Non-key only', section: '20.03', sourceText: blockQuote(b, [/non-key employee/i]) };
    var s62 = sectionBlock(text, [/6\.2\s+top-heavy/i]);
    var sb = subBlock(s62, 'b', ['c', 'd']);
    if (sb && /non-key employee/i.test(flat(sb))) return { value: 'Non-key only', section: '6.2', sourceText: blockQuote(sb, [/non-key employee/i]) };
    return null;
  } },
  // 54 Top-heavy service — Blond §20.02(o), St. Rose §6.2(b).
  { field: 'topHeavyService', run: function (text) {
    var b = sectionBlock(text, [/20\.02\s+special definitions/i]);
    var so = subBlock(b, 'o', ['p']);
    if (so && /year of top-heavy service/i.test(so) && /year of participation/i.test(so)) {
      return { value: 'Top-heavy svc: Plan Yr, non-key, Year of Participation', section: '20.02', sourceText: flat(so).slice(0, 600) };
    }
    var s62 = sectionBlock(text, [/6\.2\s+top-heavy/i]);
    var sb = subBlock(s62, 'b', ['c', 'd']);
    if (sb && /first ten \(\s*10\s*\)\s+years\s+of his service in plan years/i.test(sb)) {
      return { value: 'Top-heavy svc: first 10 yrs in top-heavy yrs', section: '6.2', sourceText: flat(sb).slice(0, 600) };
    }
    return null;
  } },
  // 55 Top-heavy average compensation — Blond §20.02(k), St. Rose §6.2(b).
  { field: 'topHeavyAverageCompensation', run: function (text) {
    var b = sectionBlock(text, [/20\.02\s+special definitions/i]);
    var sk = subBlock(b, 'k', ['l', 'm']);
    // "one-twelfth (1112th) of\n the average" and "five (5)\n consecutive
    // Plan Years" — OCR line breaks sit inside the phrases, so the spaces
    // in the patterns must be \s+.
    if (sk && /one-twelfth[^.]{0,30}?of\s+the\s+average/i.test(sk) && /five \(5\)\s+consecutive\s+plan\s+years/i.test(sk)) {
      return { value: 'Avg monthly: highest 5 consecutive yrs / 12', section: '20.02', sourceText: flat(sk).slice(0, 600) };
    }
    var s62 = sectionBlock(text, [/6\.2\s+top-heavy/i]);
    var sb = subBlock(s62, 'b', ['c', 'd']);
    if (sb && /average monthly compensation during\s+his five \(\s*5\s*\)\s+highest-paid consecutive/i.test(sb)) {
      return { value: 'Avg monthly: highest 5 consecutive yrs', section: '6.2', sourceText: flat(sb).slice(0, 600) };
    }
    return null;
  } },
  // 56 Top-heavy minimum formula — Blond §20.03, St. Rose §6.2(b):
  // "2% ... multiplied times Years of Top-Heavy Service; or 20% ...".
  { field: 'topHeavyMinimumFormula', run: function (text) {
    var b = sectionBlock(text, [/20\.03\s+top-heavy minimum/i]);
    var sb = b;
    if (!b) {
      var s62 = sectionBlock(text, [/6\.2\s+top-heavy/i]);
      sb = subBlock(s62, 'b', ['c', 'd']);
    }
    if (!sb) return null;
    sb = flat(sb);
    var pct = sb.match(/(two|2)\s*(?:percent|%)[^.]{0,120}?multiplied[^.]{0,80}?years of top-heavy service/i) ||
      sb.match(/(two|2)\s*(?:percent|%)[^.]{0,120}?average monthly compensation[^.]{0,140}?first ten/i);
    if (!pct) return null;
    var cap = sb.match(/(twenty|20)\s*(?:percent|%)[^.]{0,60}?average monthly compensation/i);
    return {
      value: 'Top-heavy min 2% × avg monthly comp × top-heavy svc' + (cap ? '; max 20%' : ''),
      section: b ? '20.03' : '6.2',
      sourceText: flat(sb).slice(0, 600),
    };
  } },
  // 57 Top-heavy vesting — the minimum vesting table inside the top-heavy
  // article (§6.2(c) St. Rose graded, §20.06 Blond 2-yr cliff).
  { field: 'topHeavyVesting', run: function (text) {
    var s62 = sectionBlock(text, [/6\.2\s+top-heavy/i]);
    var sc = subBlock(s62, 'c', ['d']);
    if (sc) {
      var tables = vestingTablesIn(sc);
      if (tables.length) return { value: vestingTableToValue(tables[tables.length - 1]), section: '6.2', sourceText: sc.split('\n').filter(function (l) { return /less than|\d+\s*%|\d+\s+or more/i.test(l); }).join(' ').slice(0, 600) };
    }
    var b = sectionBlock(text, [/20\.06\s+minimum vesting/i]);
    if (!b) return null;
    var tables2 = vestingTablesIn(b);
    if (!tables2.length) return null;
    return { value: vestingTableToValue(tables2[tables2.length - 1]), section: '20.06', sourceText: b.split('\n').filter(function (l) { return /less than|\d+\s*%|\d+\s+or more/i.test(l); }).join(' ').slice(0, 600) };
  } },
  // 43 Post-retirement death benefit — Blond §6.03(c): the (c) item's
  // heading ("Joint and Survivor Annuity:") is split off as its own
  // sentence, so the sentence rule's "joint and survivor" gate never sees
  // the 50/75/100 percentages. Read the §6.03 block instead.
  { field: 'postRetirementDeathBenefit', run: function (text) {
    var b = sectionBlock(text, [/6\.03\s+optional forms/i]);
    if (!b) return null;
    // "fifty percent (50%), seventy-five percent (75%) or\none hundred
    // percent (100%)" — the phrase spans an OCR line break, so .* (which
    // does not match \n) fails; use [^.] windows instead.
    if (/fifty[^.]{0,120}?seventy-five[^.]{0,120}?one hundred/i.test(b) && /spouse/i.test(b)) {
      return { value: 'Survivor annuity 50/75/100% per elected form', section: '6.03', sourceText: blockQuote(b, [/fifty[^.]{0,120}?seventy-five[^.]{0,120}?one hundred/i, /spouse/i]) };
    }
    return null;
  } },
  // 3 Groups covered — fallback: the plan title itself
  // ("Non-Contract Employees' Pension Plan") names the covered group.
  { field: 'groupsCovered', run: function (text) {
    var head = String(text).slice(0, 2000);
    var m = head.match(/([A-Za-z][A-Za-z\- ]{2,40}?)\s+employees'? pension plan/i);
    if (m) return { value: minimise(m[1].toLowerCase() + ' employees'), section: 'Title', sourceText: m[0] };
    return null;
  } },
  // 44 Vesting schedule — scoped to the operative section so the top-heavy
  // minimum table in the same document cannot pollute it (St. Rose §6.2(c)
  // vs §5.4; Blond §20.06 vs §8.02). Defect 5: the schedule is kept as
  // structured rows (years -> percent) in `structured`, and the table
  // lines are kept as the operative text.
  { field: 'vestingScheduleDeferred', run: function (text) {
    var b = sectionBlock(text, [/8\.02\s+vesting schedule/i, /5\.4\s+deferred vested/i, /11\.1\s+vesting schedule/i]);
    if (!b) return null;
    var tables = vestingTablesIn(b);
    if (!tables.length) return null;
    var rows = tables[tables.length - 1];
    var v = vestingTableToValue(rows);
    if (!v) return null;
    var sec = /^5\.4/.test(b) ? '5.4' : (/^11\.1/.test(b) ? '11.1' : '8.02');
    // Blond §8.02 has an earlier 10-yr cliff before the operative 5-yr cliff.
    if (tables.length > 1 && /5-yr cliff/.test(v)) {
      return { value: v + ' (10-yr cliff before 1989)', section: sec, sourceText: b.split('\n').filter(function (l) { return /less than|\d+\s*%|\d+\s+or more/i.test(l); }).join(' ').slice(0, 600), structured: { kind: 'cliff', fullVestingYears: 5, schedule: rows.map(function (r) { return { years: r[0], percent: r[1] }; }) } };
    }
    return { value: v, section: sec, sourceText: b.split('\n').filter(function (l) { return /less than|\d+\s*%|\d+\s+or more/i.test(l); }).join(' ').slice(0, 600), structured: { kind: rows.length === 2 ? 'cliff' : 'graded', fullVestingYears: rows[rows.length - 1][0], schedule: rows.map(function (r) { return { years: r[0], percent: r[1] }; }) } };
  } },
];

// Vesting schedule table rule: reads a schedule table spread over
// several lines ("Less than 4  0% / 4  40 / 5  50 ... 10 or more  100").
// A document can hold SEVERAL tables (operative schedule, an earlier
// schedule, a top-heavy minimum schedule): tables are split into blocks
// of consecutive rows and the LAST block wins — it is the operative one
// (e.g. Blond §8.02: 10-yr cliff, then 5-yr cliff for service after
// 1988).
//
// Tables arrive in three shapes, and the reader handles all three by
// tokenising lines into year-values and percentage-values in order and
// pairing them by index:
//   (a) row form (pdftotext): "Less than 4  0%" — one row per line.
//   (b) column form (app extractor before the y-sort, .docx tables):
//       the years column first, then the percentages column.
//   (c) jumbled form (app extractor after the y-sort, St. Rose §5.4):
//       the OCR layer puts two rows on one baseline ("5 6 so",
//       "7 70 80 90"), so a line can hold several years and several
//       percentages at once.
// A bare number is a year unless it carries a % sign, is the word "so"
// (OCR for 50), is over 30 (no vesting schedule runs past 30 years),
// or the table so far is owed percentages (more years than percentages
// collected — the % column of a split table). A line is table-like only
// if, after removing year-expressions, %-values and header words,
// nothing alphanumeric is left — so prose, dates and dollar amounts
// can never be mistaken for table rows. Page-number lines are skipped
// without ending a table (a table may span pages).
function vestingTableValue(text) {
  var tables = vestingTablesIn(text);
  if (!tables.length) return null;
  return vestingTableToValue(tables[tables.length - 1]);
}
function vestingTablesIn(text) {
  var lines = String(text).split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
  var tables = [], years = [], pcts = [];
  function flush() {
    if (years.length >= 2 && years.length === pcts.length) {
      tables.push(years.map(function (y, i) { return [y, pcts[i]]; }));
    }
    years = []; pcts = [];
  }
  lines.forEach(function (rawLine) {
    var line = rawLine
      .replace(/\bso\b/gi, '50')
      .replace(/\b8O\b/g, '80').replace(/\b9O\b/g, '90').replace(/\b7O\b/g, '70');
    // Page markers ("- 13 -", "20-5") are never table rows. A bare
    // number alone ("4") IS a table value while a table is in progress
    // (the % column of a split table); only outside a table is it read
    // as a page number.
    if (/^\s*-\s*\d{1,3}\s*-\s*$/.test(line) || /^\s*\d{1,3}-\d{1,2}\s*$/.test(line)) return;
    if (/^\s*\d{1,3}\s*$/.test(line) && years.length === 0 && pcts.length === 0) return;
    // Header lines ("Number of Completed Years of Service", "Vested
    // Percentage") carry no numbers; they neither start nor end a table.
    var noHeaders = line.replace(/number of completed|years of service|vested|percentage|·/gi, '').trim();
    if (!noHeaders) return;
    // Table-like only: nothing alphanumeric left after removing
    // year-expressions, %-values and bare numbers (a trailing
    // "( d)" subsection marker is tolerated). A "$", "/" or letters
    // left over means prose, a date or a dollar table — end the table.
    var rest = noHeaders
      .replace(/\(\s*[a-zA-Z]\s*\)/g, '')
      .replace(/less than\s+(ten|five|fifty|\d+)/gi, '')
      .replace(/(ten|five|fifty|\d+)\s+or more/gi, '')
      .replace(/\d+\s*%/g, '')
      .replace(/\b(ten|five|fifty|\d+)\b/g, '');
    if (/[A-Za-z0-9]/.test(rest)) { flush(); return; }
    // Tokenise the line left to right. The year alternative must not
    // swallow the digits of a percentage ("0%" must read as a % token,
    // not a bare year 0) and must not match a prefix of a longer number
    // ("10" inside "100%") — hence the (?!\d) and (?!...) guards.
    // ("so" was already rewritten to 50 above, so it tokenises as a
    // bare 50 and the >30 rule below reads it as a percentage.)
    var tokens = [];
    var re = /(less than\s+)?(ten|five|fifty|\d+)(?!\d)(\s+or more)?(?!\s*%)|(\d+)\s*%/gi, m;
    while ((m = re.exec(line)) !== null) {
      if (m[4] !== undefined) tokens.push({ kind: 'pct', n: parseInt(m[4], 10) });
      else tokens.push({ kind: (m[1] || m[3]) ? 'year' : 'bare', n: numWord(m[2]) });
    }
    if (!tokens.length) { flush(); return; }
    // Two passes. Pass 1 takes the unambiguous tokens: %-marked values,
    // year-expressions ("Less than 4", "10 or more"), and bare numbers
    // over 30 (no vesting schedule runs past 30 years). Pass 2 takes
    // the remaining bare numbers (30 or under): they are years — unless
    // they are too big to be the next year in the sequence (years step
    // by one in a vesting schedule), in which case they are percentages.
    // That one rule separates the two hard cases: a lone "20" after
    // years [2, 2] is the 20% for year 2, while a lone "4" after year
    // [4] is the next year's row. A single pass gets this wrong: in
    // "5 6 so" the "6" looks "owed" the moment "5" is counted as a
    // year, before "so" is seen.
    var lineHasYear = false, lineHasPct = false;
    tokens.forEach(function (t) {
      if (t.kind === 'year') { years.push(t.n); lineHasYear = true; }
      else if (t.kind === 'pct') { pcts.push(t.n); lineHasPct = true; }
      else if (t.n > 30) { pcts.push(t.n); lineHasPct = true; }
    });
    tokens.forEach(function (t) {
      if (t.kind !== 'bare' || t.n > 30) return;
      if (years.length > 0 && t.n > years[years.length - 1] + 1) pcts.push(t.n);
      else years.push(t.n);
    });
  });
  flush();
  return tables.filter(function (tb) {
    return tb.length >= 2 && tb[0][1] === 0 && tb[tb.length - 1][1] === 100;
  });
}
function vestingTableToValue(rows) {
  if (!rows || rows.length < 2) return null;
  var first = rows[0], last = rows[rows.length - 1];
  if (first[1] !== 0 || last[1] !== 100) return null;
  if (rows.length === 2) {
    return last[0] + '-yr cliff: 0% <' + last[0] + ' yrs; 100% at ' + last[0] + ' yrs';
  }
  var steps = rows.slice(1, -1).map(function (r) { return r[1] + '% at ' + r[0] + ' yrs'; });
  return 'Graded: 0% <' + first[0] + ' yrs' + (steps.length ? '; ' + steps.join('; ') : '') + '; 100% at ' + last[0] + ' yrs';
}

// Sub-block: text inside a lettered subsection, e.g. "(b)" of §6.2, up to
// the next lettered subsection. Plan subsections are lettered on their own
// lines ("6.2" heading, then "(a)", "(b)", "(c)"...), so a search for the
// literal string "6.2(b)" only finds cross-references ("in accordance with
// section 6.2(b)") — never the subsection itself. Prefer a "(b)" that
// starts a line (the subsection heading); a mid-line "(b)" is usually a
// cross-reference inside the previous subsection.
function subBlock(block, label, nextLabels) {
  if (!block) return null;
  var re = new RegExp('\\n\\s*\\(\\s*' + label + '\\s*\\)');
  var m = block.match(re) || block.match(new RegExp('\\(\\s*' + label + '\\s*\\)'));
  if (!m) return null;
  var rest = block.slice(m.index + m[0].length);
  var end = rest.length;
  (nextLabels || []).forEach(function (nl) {
    var nm = rest.match(new RegExp('\\n\\s*\\(\\s*' + nl + '\\s*\\)')) ||
      rest.match(new RegExp('\\(\\s*' + nl + '\\s*\\)'));
    if (nm && nm.index < end) end = nm.index;
  });
  return rest.slice(0, end);
}

// Collapse all whitespace (including OCR line breaks) to single spaces:
// block rules match phrases, and a phrase split across an OCR line break
// ("eligible\nto elect", "set back\nthree years") otherwise fails a
// literal-space pattern. Line-based rules (tables) must NOT use flat() —
// they need the line breaks.
function flat(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

// Operative excerpt of a block, for a block rule's sourceText (v0.8.0):
// the sentences of the (already flattened) block that match one of the
// given patterns — the sentences the value was read from — joined and
// capped at 600 chars. Falls back to the head of the block when no
// sentence matches, so a block rule never returns a value with no
// supporting text. The text is verbatim from the plan, never composed.
function blockQuote(b, res) {
  var fb = flat(b);
  var sents = fb.split(/(?<=[.!?])\s+/).filter(function (s) {
    return (res || []).some(function (re) { return re.test(s); });
  });
  var q = sents.join(' ').slice(0, 600);
  return q || fb.slice(0, 600);
}

// Section-scoped block: text from the first heading matching any of the
// regexes up to the next plan-section heading (or end of text). Block rules
// search inside one operative section, so a second vesting table in a
// top-heavy article cannot pollute the deferred-vested schedule.
// sectionBlock.lastIndex is the char offset of the block in the text
// (or -1 when no heading matched): the assembly uses it to give a
// block candidate its REAL page number (see pageAtOffset).
function sectionBlock(text, headingRes) {
  var start = -1;
  for (var i = 0; i < headingRes.length; i++) {
    var m = String(text).match(headingRes[i]);
    if (m && m.index !== undefined) { start = m.index; break; }
  }
  if (start < 0) { sectionBlock.lastIndex = -1; return null; }
  var rest = String(text).slice(start);
  // A "Section 6.08" cross-reference mid-sentence is NOT a heading — only
  // a line-start section number ("4.02 Early Retirement") or ARTICLE ends
  // a block. (Blond §4.02 was cut at "as specified in Section 5.02".) The
  // regex must NOT be case-insensitive: with /i, [A-Z] matches lowercase,
  // so a wrapped cross-reference like "under Section\n6.08 and then..."
  // cut Blond §8.04 after its first sentence, and mixed-case "Article IV"
  // cross-references cut blocks too.
  var next = rest.slice(1).search(/\n\s*(?:ARTICLE\s+[IVXLCDM]+|\d+\.\d+\s+[A-Z]|§\s*\d+\.\d+)/);
  if (next > 0) rest = rest.slice(0, next + 1);
  // A "Section N.N" line-start heading ends a block too — the same cut
  // sectionBlocks already makes (v0.11.3, R5-02/3): without it a
  // "Section 3.2 Early Retirement" block runs past "Section 3.3" to
  // the end of the document and reads later sections' ages ("at age
  // 65" in §3.3) as its own. A mid-sentence "Section 6.08"
  // cross-reference has no line break before it, so it never cuts.
  var cut = rest.search(/\n\s*Section\s+\d+\.\d+/);
  if (cut > 0) rest = rest.slice(0, cut);
  sectionBlock.lastIndex = start;
  return rest;
}

// All blocks for a heading pattern (v0.8.0): a plan may restate a
// section (two §5.1s, e.g. an amendment appended after the original).
// A block rule that read only the first would hide the restatement.
// Returns every matching block in document order, each cut at the next
// line-start heading ("Section N.N" as well as a bare-number heading).
// Sets sectionBlock.lastIndex to the first block's start, for the
// page lookup. Block rules parse every block; restatements that
// disagree decline (return null) so the sentence rules surface the
// conflict as ambiguous.
function sectionBlocks(text, headingRes) {
  var starts = [];
  headingRes.forEach(function (re) {
    var rx = new RegExp(re.source, re.flags.indexOf('g') < 0 ? re.flags + 'g' : re.flags);
    var m;
    while ((m = rx.exec(String(text))) !== null) {
      if (starts.indexOf(m.index) < 0) starts.push(m.index);
      if (m[0].length === 0) rx.lastIndex++;
    }
  });
  starts.sort(function (a, b) { return a - b; });
  var blocks = starts.map(function (start) {
    var rest = String(text).slice(start);
    var next = rest.slice(1).search(/\n\s*(?:ARTICLE\s+[IVXLCDM]+|\d+\.\d+\s+[A-Z]|§\s*\d+\.\d+)/);
    if (next > 0) rest = rest.slice(0, next + 1);
    var cut = rest.search(/\n\s*Section\s+\d+\.\d+/);
    if (cut > 0) rest = rest.slice(0, cut);
    return { text: rest, index: start };
  });
  sectionBlock.lastIndex = blocks.length ? blocks[0].index : -1;
  return blocks;
}

function scrapePlanText(text, opts) {
  opts = opts || {};
  var docName = opts.documentName || 'Document';
  var docIndex = opts.docIndex || 0;
  var nlp = opts.nlp || null;
  var docCode = 'D' + (docIndex + 1);
  var cleaned = cleanText(text);
  // Register the PBGC lexicon with compromise when available.
  if (nlp) {
    try {
      var lex = (typeof globalThis !== 'undefined' && globalThis.PBGC_LEXICON) ? globalThis.PBGC_LEXICON.PBGC_WORDS : null;
      if (lex && nlp.addWords) nlp.addWords(lex);
    } catch (e) { /* lexicon is best-effort */ }
  }
  // Paragraph joining (the central recall fix): OCR plan text wraps a
  // provision over many short lines, so splitting line-by-line used to
  // shred each provision into fragments (age on one line, years on the
  // next). Lines are now joined into paragraphs — a paragraph ends at a
  // blank line, a heading, or a table row — and sentences are split from
  // the paragraph. Table rows (vesting / unit-benefit tables) stay separate
  // so the table rule can read them. Page-number / page-code lines are
  // skipped.
  var sentences = [];
  var section = null, sectionText = '', idx = 0;
  var paragraphs = [];
  var curPara = null;
  // Page tracking (v0.8.0): the PDF extractor joins pages with a
  // form-feed line ("\n\f\n"). The first page is opts.firstPage
  // (extractPdf's firstTextPage, default 1); each \f starts the next
  // page. Text with no \f at all (pasted text, .docx, .txt) has no
  // pages, so page stays null — never fabricated.
  var page = cleaned.indexOf('\f') >= 0 ? (opts.firstPage || 1) : null;
  function flushPara() { if (curPara && curPara.text.trim()) paragraphs.push(curPara); curPara = null; }
  cleaned.split('\n').forEach(function (line) {
    // The form-feed page-break line must be checked BEFORE the blank
    // check: String.trim() strips \f, so a "\f" line looks blank.
    if (/^\f/.test(line)) { flushPara(); if (page !== null) page = page + 1; return; }
    var trimmed = line.trim();
    if (!trimmed) { flushPara(); return; }
    if (/^\s*-?\d{1,3}\s*-?\s*$/.test(trimmed)) return; // page number
    if (/^\s*\d{1,3}-\d{1,2}\s*$/.test(trimmed)) return; // page code "20-5"
    var h = headingSection(line);
    if (h) {
      flushPara();
      section = h;
      sectionText = trimmed;
      var rest = trimmed;
      if (/^ARTICLE\s+(?:[IVXLCDM]+|\d+)\b[^.!?]*$/.test(rest)) rest = '';
      else {
        rest = rest.replace(/^\s*(?:§|Section|Sec\.?)\s*\d+\.\d+(?:\.\d+)*\s*/i, '')
          .replace(/^\s*\d+\.\d+\s+/, '');
      }
      curPara = { text: rest, section: section, sectionText: sectionText, page: page };
      return;
    }
    if (vestingTableRow(trimmed) || /\$\s*[\d,]+\.\d{2}/.test(trimmed)) {
      flushPara();
      paragraphs.push({ text: trimmed, section: section, sectionText: sectionText, table: true, page: page });
      return;
    }
    if (!curPara) curPara = { text: '', section: section, sectionText: sectionText, page: page };
    curPara.text += (curPara.text ? ' ' : '') + trimmed;
  });
  flushPara();
  paragraphs.forEach(function (para) {
    // A heading and its first sentence often share one line
    // ("Section 3.1 Normal Retirement. A Participant ...") — the heading
    // prefix is already stripped; the title words remain as a harmless
    // first "sentence". Never drop the line.
    splitSentences(para.text, nlp).forEach(function (s) {
      sentences.push(makeSentence(s, para.section, para.sectionText, idx++, para.page));
    });
  });
  var candidates = {}; // field -> [{value, sentence}]
  var declined = {}; // field -> {sentence, reason}: a rule recognised the
  // provision's sentence but could not resolve it (word/digit
  // disagreement, an unparseable number form, ungroupable AND/OR).
  // The merge emits such a field as ambiguous, never as a partial
  // value and never as missing — the provision WAS found. A present
  // value from another sentence still wins over a decline (see the
  // assembly below). Any rule may decline this way; only the
  // eligibility rule does so today (v0.11.0, requirement 4).
  var naHits = {}; // field -> {sentence, basis, auditText} (explicit "no such provision" sentence, or a document-search N/A)
  var conditionalRemoval = {}; // field -> {sentence, conditional, auditText}:
  // a removal sentence whose denial is conditional (exception,
  // population scope, or cap) — ambiguous at assembly, never N/A, and
  // never a minted naBasis. A present value from another sentence
  // still wins (see the assembly below).
  // Explicit-removal pre-pass (E02): a sentence that states the plan
  // provides no such provision records an explicit N/A for exactly
  // the provision its longest phrase names — before any rule runs,
  // so a later explicit N/A rule for the same field cannot overwrite
  // it with a weaker reading. A present value in the same document
  // still wins at assembly (candidates beat naHits).
  sentences.forEach(function (sent) {
    var removed = explicitRemovalField(sent);
    if (!removed) return;
    var removedField = typeof removed === 'string' ? removed : removed.field;
    if (removed && typeof removed === 'object' && removed.conditional) {
      if (!conditionalRemoval[removedField]) conditionalRemoval[removedField] = {
        sentence: sent,
        conditional: removed.conditional,
        auditText: docCode + (sent.section ? ' §' + sent.section : '') + ' s' + (sent.index + 1) + ': ' + sent.text,
      };
      return;
    }
    if (naHits[removedField]) return;
    naHits[removedField] = {
      sentence: sent,
      basis: { kind: 'explicit', text: sent.text, section: sent.section || null, documentTypeEstablished: true },
      auditText: docCode + (sent.section ? ' §' + sent.section : '') + ' s' + (sent.index + 1) + ': ' + sent.text,
    };
  });
  RULES.forEach(function (rule) {
    sentences.forEach(function (sent) {
      var r = null;
      try { r = rule.test(sent, { nlp: nlp, sentences: sentences, text: cleaned }); } catch (e) { r = null; }
      if (!r) return;
      // A rule DECLINES a sentence it recognises but cannot resolve:
      // the provision was found, its content conflicts or cannot be
      // reconstructed, so no value is picked. Record the first decline
      // per field; the assembly emits it as ambiguous (never missing,
      // never a partial value). A present value from another sentence
      // still wins — a decline is not a candidate and never outranks
      // a resolved reading.
      if (r.declined === true) {
        if (!declined[rule.field]) declined[rule.field] = { sentence: sent, reason: r.reason || 'unresolvable condition' };
        return;
      }
      if (r.value === 'N/A' && rule.na) {
        // D3: the same tail inspection as the explicit-removal
        // pre-pass — a conditional denial is ambiguous, never N/A.
        // No match span is known here, so the whole sentence is read.
        // D3b: the head (text before the removal verb) is read too.
        var cond = conditionalDenial(sent.lower || '', sent.lower || '', removalHead(sent.lower || ''));
        if (cond) {
          if (!conditionalRemoval[rule.field]) conditionalRemoval[rule.field] = {
            sentence: sent,
            conditional: cond,
            auditText: docCode + (sent.section ? ' §' + sent.section : '') + ' s' + (sent.index + 1) + ': ' + sent.text,
          };
          return;
        }
        // D3c: a removal sentence is an explicit N/A ONLY when the
        // whole sentence matches one of the whitelist forms. The
        // whitelist is parameterised by the field's removal phrases
        // (EXPLICIT_REMOVAL); a field with no phrases there (cash
        // balance, mandatory EEC, top-heavy details) keeps its
        // field-specific N/A reading — its N/A sentences are
        // definitional negations ("is not a Cash Balance Plan", "no
        // contributions are required"), not removal sentences — and
        // a sentence with no removal verb at all is not a removal
        // sentence either: the rule's own reading stands. The word
        // list above stays as the second check.
        if (removalVerbPresent(sent.lower || '') && !removalWhitelistForField(sent.lower || '', rule.field)) {
          if (!conditionalRemoval[rule.field]) conditionalRemoval[rule.field] = {
            sentence: sent,
            conditional: { kind: whitelistFailureKind(sent.lower || ''), detail: sent.text, d3b: true },
            auditText: docCode + (sent.section ? ' §' + sent.section : '') + ' s' + (sent.index + 1) + ': ' + sent.text,
          };
          return;
        }
        // An explicit "no such provision" sentence IS affirmative
        // evidence — but only when the sentence is kept. The basis is
        // the sentence itself (text + section), recorded on naBasis so
        // the final-publication gate can check it; the old code threw
        // the sentence away and left a bare audit line.
        if (!naHits[rule.field]) naHits[rule.field] = {
          sentence: sent,
          basis: { kind: 'explicit', text: sent.text, section: sent.section || null, documentTypeEstablished: true },
          auditText: docCode + (sent.section ? ' §' + sent.section : '') + ' s' + (sent.index + 1) + ': ' + sent.text,
        };
        return;
      }
      if (!candidates[rule.field]) candidates[rule.field] = [];
      candidates[rule.field].push({ value: r.value, note: r.note || null, sentence: sent, sourceText: r.sourceText || null, structured: r.structured || null });
    });
  });
  // Block rules (section-scoped) — they beat sentence candidates.
  // A block rule may carry its own operative excerpt (sourceText) and
  // structured reading; otherwise the assembly falls back to the
  // section's sentences for the operative text and the page.
  var blockCandidates = {};
  BLOCK_RULES.forEach(function (rule) {
    var r = null;
    // Reset the block offset before each rule: a rule that calls no
    // sectionBlock (e.g. the groups-covered title rule) must not
    // inherit the previous rule's offset.
    sectionBlock.lastIndex = -1;
    try { r = rule.run(cleaned, { nlp: nlp, sentences: sentences, text: cleaned }); } catch (e) { r = null; }
    if (!r || !r.value) return;
    var off = sectionBlock.lastIndex;
    if (r.section === 'Title') off = 0; // the plan title is on page 1
    blockCandidates[rule.field] = {
      value: r.value, note: r.note || null,
      sentence: makeSentence('', r.section || null, '', 0),
      sourceText: r.sourceText || null, structured: r.structured || null,
      offset: off >= 0 ? off : null,
    };
  });
  // Vesting table rule, scoped to the operative section (block rule above);
  // whole-text fallback for documents without a recognisable section.
  if (!blockCandidates.vestingScheduleDeferred) {
    var vt = vestingTableValue(cleaned);
    if (vt) {
      if (!candidates.vestingScheduleDeferred) candidates.vestingScheduleDeferred = [];
      candidates.vestingScheduleDeferred.push({ value: vt, note: null, sentence: sentences[0] || makeSentence('', null, 0) });
    }
  }
  // --- start-date post-pass (items 7 and 10) ---
  // (a) Derive the age from the plan. A direct item-7 value may carry a
  // bare "NRA" (the NRD definition states the rule but not the age — the
  // age lives in the NRA definition, Blond §1.37 / St. Rose §2(q)).
  // Replace it with the age from item 6's candidates (or the block
  // candidate for item 9), or from an NRA definition sentence, when
  // exactly one age is evidenced in the document. The age is never a
  // constant: a plan with NRA 62 must read 62. Conflicting ages mean no
  // substitution — "NRA" stays, for the human to resolve.
  // (b) Inference. If the plan states benefits commence ON the (Normal /
  // Early) Retirement Date but no first-day-of-month rule exists
  // anywhere, infer the start date from the commencement + the
  // definition. An inferred value is flagged in the note and the audit
  // ("inferred from D1 §x sN") so the human reviewer sees it is an
  // inference, not a quotation — and it never invents an age: the age
  // comes only from the definition or item 6 / 9 in the same document.
  // The inference runs only when NO direct candidate exists, so a direct
  // value and an inferred value can never collide into a false ambiguity.
  function distinctAges(field) {
    var ages = [];
    function take(v) {
      var a = ageNumberFromValue(v);
      if (a !== null && ages.indexOf(a) < 0) ages.push(a);
    }
    (candidates[field] || []).forEach(function (c) { take(c.value); });
    if (blockCandidates[field]) take(blockCandidates[field].value);
    return ages;
  }
  function ageFromDefinition(dateRe) {
    for (var i = 0; i < sentences.length; i++) {
      var s = sentences[i];
      if (!dateRe.test(s.lower)) continue;
      if (!/shall mean|means|birthday|attainment of age/i.test(s.lower)) continue;
      var a = ageNumberFromValue(ageServiceValue(s));
      if (a !== null) return a;
    }
    return null;
  }
  function resolveRetirementAge(field, dateRe) {
    var ages = distinctAges(field);
    if (ages.length === 1) return ages[0];
    if (ages.length > 1) return null; // conflicting ages: do not pick one
    return ageFromDefinition(dateRe);
  }
  var nraAge = resolveRetirementAge('normalRetirementAgeService', /normal retirement (age|date)/);
  var eraAge = resolveRetirementAge('earlyReducedAgeService', /early retirement (age|date)/);
  if (nraAge !== null && candidates.normalRetirementStartDate) {
    candidates.normalRetirementStartDate.forEach(function (c) {
      c.value = String(c.value).replace(/\bNRA\b/g, 'age ' + nraAge);
    });
  }
  // Deferred-vested normal retirement (item 11): a years-only reading
  // ("5 yrs service") gets its age from the plan's Normal Retirement
  // Age — exactly one evidenced age in the document — never from a
  // constant. With no single evidenced age the value stays years-only
  // for the human to resolve.
  if (nraAge !== null && candidates.deferredVestedNormalAgeService) {
    candidates.deferredVestedNormalAgeService.forEach(function (c) {
      if (c.value.indexOf('Age') < 0) c.value = 'Age ' + nraAge + '; ' + c.value;
    });
  }
  // Deferred-vested normal retirement (item 11), inference: when the
  // document states deferred-vested benefits but no age or service
  // for them, the pension commences at Normal Retirement Age — the
  // plan's own NRA, never a constant. Flagged as inferred, with the
  // deferred-vested sentence as its audit trail.
  if (!candidates.deferredVestedNormalAgeService && nraAge !== null) {
    for (var di = 0; di < sentences.length; di++) {
      // A top-heavy-conditioned sentence is the top-heavy minimum
      // rule, not the general deferred-vested rule (see the item-11
      // rule guard above) — never the inference's evidence either.
      if (/deferred vested/i.test(sentences[di].lower) && !/top-heavy|top heavy/i.test(sentences[di].lower)) {
        candidates.deferredVestedNormalAgeService = [{
          value: 'Age ' + nraAge,
          note: 'Inferred: deferred vested pension commences at Normal Retirement Age; the plan states no separate deferred-vested age.',
          sentence: sentences[di],
          audit: ['inferred from ' + docCode + (sentences[di].section ? ' §' + sentences[di].section : '') + ' s' + (sentences[di].index + 1)],
        }];
        break;
      }
    }
  }
  function findStartDateEvidence(dateRe) {
    var i, s;
    // The definition itself first ("Normal Retirement Date shall mean ...").
    for (i = 0; i < sentences.length; i++) {
      s = sentences[i];
      if (!dateRe.test(s.lower)) continue;
      if (/shall mean|means/i.test(s.lower)) return s;
    }
    // Then a commencement sentence naming the date ("Payment ... shall
    // commence as of his Normal Retirement Date"). Disability / death /
    // survivor commencement is not a retirement start date.
    for (i = 0; i < sentences.length; i++) {
      s = sentences[i];
      if (!dateRe.test(s.lower)) continue;
      if (!/commence|payable as of|effective (on|as of)|shall begin|will begin/i.test(s.lower)) continue;
      if (/disability|death|survivor|beneficiary/i.test(s.lower)) continue;
      return s;
    }
    return null;
  }
  function inferStartDate(field, dateRe, age, onLabel) {
    if ((candidates[field] && candidates[field].length) || blockCandidates[field]) return;
    var ev = findStartDateEvidence(dateRe);
    if (!ev) return;
    var code = docCode + (ev.section ? ' §' + ev.section : '') + ' s' + (ev.index + 1);
    candidates[field] = [{
      value: 'On ' + onLabel + (age !== null ? ' (age ' + age + ')' : ''),
      note: 'Inferred: benefits commence on the ' + onLabel + '; no first-day-of-month rule stated in the plan.',
      sentence: ev,
      audit: ['inferred from ' + code],
    }];
  }
  inferStartDate('normalRetirementStartDate', /normal retirement date/, nraAge, 'Normal Retirement Date');
  inferStartDate('earlyRetirementStartDate', /early retirement date/, eraAge, 'Early Retirement Date');
  // Document-level N/A: when a whole provision GROUP is absent from
  // the document, the honest answer is notApplicable, not missing —
  // but ONLY on two conditions, both enforced here at the root (P0-3):
  // (1) the document must be a FULL plan document or restatement.
  // Amendment silence is never N/A (REVIEW_VALIDATION §A): an
  // amendment states only what it changes, so its silence proves
  // nothing about the plan. When the document type is not established
  // the claim is still recorded, but its basis is marked insufficient
  // (documentTypeEstablished: false) — the reconciliation layer
  // downgrades it and the final gate blocks it until a reviewer
  // confirms the document type. (2) No RELATED term may appear
  // anywhere in the document: a provision named differently ("after-
  // tax contributions" for voluntary employee contributions, any
  // "lump sum" for a participant-elected lump sum, any "transfer"
  // for a transfer provision) means the provision may exist under
  // another name — the honest answer is missing, for the human to
  // judge, never N/A. The related term must NAME THE PROVISION
  // itself — a bare stem anywhere in the document does not count.
  // A bare word in unrelated boilerplate proves nothing: "majority"
  // in "reaching the age of majority" is not a majority owner,
  // "voluntary" in "voluntary or involuntary" (anti-alienation) is
  // not a voluntary contribution, "integration" in a Form 5300
  // question is not an integrated formula, "supplemental" in
  // "supplemental application form" is not a supplemental benefit,
  // "lump sum" in an actuarial-equivalence definition or an
  // automatic cash-out is not a participant-elected lump sum, and
  // "re-employment" in a re-employment definition is not a
  // suspension provision. Each guard below is therefore a provision
  // phrase (two or more content words naming the provision), never
  // a bare stem. The basis records exactly which terms were
  // searched, so the claim is checkable.
  var docLower = cleaned.toLowerCase();
  var docType = (opts && opts.documentType) ? String(opts.documentType).toLowerCase() : null;
  var isFullDoc = docType !== null && ['full plan document', 'restatement', 'adoption agreement', 'prototype plan document'].indexOf(docType) >= 0;
  var isPartialDoc = docType !== null && ['amendment', 'spd', 'avr', 'cba', 'minutes', 'other'].indexOf(docType) >= 0;
  // Related terms are tested against statements only, never questions:
  // a question asks whether a provision exists ("does the plan allow
  // voluntary deductible employee contributions?", Form 5300 Q13) —
  // it never states the provision. The provision phrase in a question
  // therefore does not block the N/A; the exact-name trigger above
  // still runs on the full text, so a question naming the provision
  // exactly still yields missing for the human to judge.
  var docStatementsLower = sentences.filter(function (s) {
    // A question ends with "?" — sometimes followed by a stray "."
    // in OCR text ("...contributions? ."), so the trailing punctuation
    // after the "?" is ignored.
    return !/\?\s*[.!?]?\s*$/.test(String(s.text || '').trim());
  }).map(function (s) { return s.text; }).join('\n').toLowerCase();
  function docNa(field, auditText, searchTerms, relatedTerms) {
    if (candidates[field] || blockCandidates[field] || naHits[field]) return;
    if (isPartialDoc) return;
    if (relatedTerms && relatedTerms.test(docStatementsLower)) return;
    var basisText = 'D1: no provision — ' + auditText.slice(4) + ' (full-document search for ' + searchTerms + ' — none found' +
      (isFullDoc ? '' : '; document type not established — confirm this is a full plan document before relying on this N/A') + ')';
    naHits[field] = {
      sentence: makeSentence('', null, '', 0),
      basis: { kind: 'documentSearch', text: basisText, section: null, documentTypeEstablished: isFullDoc },
      auditText: basisText,
    };
  }
  // "cash balances" in a trustee investment power (Blond §15.07(f): "keep
  // such portion of the Trust Fund in cash or cash balances") is not a
  // cash-balance plan — the trigger needs plan/account/benefit context.
  if (!/\bcash balance (plan|account|benefit)\b|\bcash-balance\b|hypothetical account/i.test(docLower)) {
    ['cashBalanceInitialBalance', 'cashBalanceBenefitCredit', 'cashBalanceInterestCredit',
     'cashBalanceInterestTiming', 'cashBalanceAnnuityConversionFactor',
     'cashBalanceAnnuityConversionMethod'].forEach(function (f) { docNa(f, 'D1: no cash-balance provision', "'cash balance plan', 'cash-balance', 'hypothetical account'", /\bcash balance\b|\bhypothetical\b|\bpay credit\b|\binterest credit\b/i); });
  }
  if (!/supplemental benefit|qsupp/i.test(docLower)) {
    // "Social Security supplement" in Blond §11.01 is a 415 restriction,
    // not a supplemental benefit provision — it does not block N/A.
    // Bare "supplemental" does not block either: St. Rose carries a
    // "supplemental application form" (Form 5300 title), not a
    // supplemental benefit. Only the provision phrase counts.
    ['supplementalEligibility', 'supplementalAmount', 'supplementalDuration'].forEach(function (f) { docNa(f, 'D1: no supplemental-benefit provision', "'supplemental benefit', 'QSUPP'", /\bsupplemental benefit\b|\bqsupp\b/i); });
  }
  // "integration" in St. Rose is a Form 5300 question ("is this plan
  // integrated with social security?"), and in Blond it is a
  // controlled-group sentence ("more than one qualified retirement
  // plan that is integrated with social security", "in each such
  // integrated plan") — about other plans in the group, not this
  // plan's benefit formula. Only a statement that THIS plan is
  // integrated, or that the integrated formula/benefit is this
  // plan's, blocks the N/A.
  if (!/covered compensation/i.test(docLower)) docNa('coveredCompensationIntegrated', 'D1: no covered compensation', "'covered compensation'", /\bcovered comp(ensation)?\b|\b(this|the) plan is integrat\w*\b|\bthe integrated (retirement )?(benefit|formula|plan)\b/i);
  if (!/primary insurance amount|pia offset/i.test(docLower)) docNa('piaOffset', 'D1: no PIA offset', "'primary insurance amount', 'PIA offset'", /\bpia\b|\bsocial security\b[^.]{0,40}\boffset\b|\boffset\b[^.]{0,40}\bsocial security\b/i);
  // "majority" alone is the age of majority ("reaching majority") or a
  // majority vote — not a majority owner. Only the owner phrase counts.
  if (!/majority owner/i.test(docLower)) docNa('majorityOwners', 'D1: no majority-owner names', "'majority owner'", /\bmajority (owner|shareholder|stockholder)\b/i);
  // "re-employment" alone is a definition (§1.51 "re-employment
  // commencement date"), not a suspension provision. A suspension
  // phrase counts — unless it is a cross-reference to the Code
  // ("suspension of benefits under Code section 411(a)(3)(B)",
  // Blond vesting protection), which cites the statute, not a
  // provision of this plan.
  if (!/suspend/i.test(docLower)) docNa('suspensionOfBenefits', 'D1: no suspension provision', "'suspend'", /\bsuspension of (benefits?|pensions?|payments?)\b(?!\s+under\s+(code|irc)\b)/i);
  // "no reduction" must be about the RETIREMENT benefit, not about
  // vested benefits generally: Blond §20.06 says "no reduction in
  // vested benefits may occur in the event the Plan's status as
  // Top-Heavy changes" — a top-heavy vesting protection, not an
  // unreduced early retirement benefit. The reduction-free phrase
  // therefore counts only with "early" / "retire..." within 50
  // characters either side (the section heading counts: it is the
  // sentence before, joined by a line break).
  if (!/\bunreduced\b/i.test(docLower)) docNa('earlyUnreducedAgeService', 'D1: no unreduced early retirement', "'unreduced'", /\b(early|retire\w*)\b[^.]{0,50}?\b(without reduction|no reduction|subsidized)\b|\b(without reduction|no reduction|subsidized)\b[^.]{0,50}?\b(early|retire\w*)\b/i);
  // "voluntary" alone is anti-alienation boilerplate ("voluntary or
  // involuntary" assignment) or withholding ("voluntary withholding")
  // — not a voluntary contribution. The provision phrase needs
  // "contribution" near "voluntary", or an after-tax / participant
  // contribution naming.
  if (!/voluntary (employee )?contributions?/i.test(docLower)) docNa('voluntaryEEC', 'D1: no voluntary EEC provision', "'voluntary (employee) contributions'", /\bvoluntar\w*\b[^.]{0,60}?contribution|\bcontribution[^.]{0,60}?\bvoluntar\w*\b|\bafter-tax\b|\bafter tax\b|\bparticipant contribution/i);
  if (!/short service/i.test(docLower)) docNa('shortServiceFactor', 'D1: no short-service factor', "'short service'", /\bssf\b/i);
  // A lump sum mentioned as a payment form or an automatic cash-out
  // is not a participant-elected ("consensual") lump sum: St. Rose
  // §2(b) states lump-sum equivalence, Blond §6.04 states an
  // automatic cash-out — neither is an election. A beneficiary's
  // election is not the participant's either: Blond §6.04 lets "a
  // beneficiary or surviving spouse ... elect to receive his benefits
  // as a single lump sum payment" — a death-benefit form, not the
  // participant's consensual lump sum. A CAPPED lump sum ("provides
  // no lump sum in excess of $5,000") still names lump sums the plan
  // pays, so it blocks the N/A too — the participant-elected lump
  // sum may exist under the cap, for the human to judge. Only a
  // lump-sum option / election, or a PARTICIPANT's election of a
  // lump sum, blocks the N/A (v0.8.0).
  if (!/elect (a )?lump sum|lump sum.*elect/i.test(docLower)) docNa('consensualLumpSum', 'D1: no consensual lump-sum election', "'elect a lump sum', 'lump sum election'", /\blump[ -]sum (option|election)\b|\blump[ -]sum\b[^.]{0,30}?\b(in excess of|greater than|exceeding|more than|above)\b|\b(participant|employee)\b[^.]{0,25}?\belect\w*\b[^.]{0,45}?\blump[ -]sum\b|\blump[ -]sum\b[^.]{0,45}?\belect\w*\b[^.]{0,25}?\bby (a |the )?(participant|employee)\b/i);
  if (!/transfer of (service|benefits|employment)|transfer.*participant/i.test(docLower) && !/no transfers?/i.test(docLower)) {
    docNa('transferProvisions', 'D1: no participant transfer provision', "'transfer of service/benefits', 'no transfers'", /\btransfer\w*\b/i);
  }
  if (!/other service/i.test(docLower) && !/years? of participation/i.test(docLower)) {
    // No other service type is defined: the R5 row is "None".
    if (!candidates.otherService && !blockCandidates.otherService) {
      blockCandidates.otherService = { value: 'None', note: null, sentence: makeSentence('', null, '', 0) };
    }
  }
  var provisions = {};
  var fields = [];
  RULES.forEach(function (r) { if (fields.indexOf(r.field) < 0) fields.push(r.field); });
  // Block winners carry no sentence text of their own: fall back to
  // the operative section's sentences for the quote and the page.
  // Section numbers compare NUMERICALLY per dotted part ("4.02" is
  // "4.2", "20.02" is "20.2"): a block rule hardcodes one spelling
  // and the document uses the other, and the fallback must still find
  // the section's sentences. Non-numeric labels ("Art V", "Title")
  // compare exactly. (v0.8.0)
  function sameSection(a, b) {
    if (a === b) return true;
    if (!a || !b) return false;
    if (!/^\d+(\.\d+)*$/.test(a) || !/^\d+(\.\d+)*$/.test(b)) return false;
    var pa = a.split('.').map(function (x) { return parseInt(x, 10); });
    var pb = b.split('.').map(function (x) { return parseInt(x, 10); });
    if (pa.length !== pb.length) return false;
    for (var i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) return false;
    return true;
  }
  function sectionSentencesText(section) {
    if (!section) return null;
    var parts = [];
    for (var i = 0; i < sentences.length && parts.join(' ').length < 600; i++) {
      if (sameSection(sentences[i].section, section) && sentences[i].text) parts.push(sentences[i].text);
    }
    return parts.length ? parts.join(' ').slice(0, 600) : null;
  }
  function sectionPage(section) {
    if (!section) return null;
    for (var i = 0; i < sentences.length; i++) {
      if (sameSection(sentences[i].section, section) && sentences[i].page !== null && sentences[i].page !== undefined) return sentences[i].page;
    }
    return null;
  }
  // Page of a char offset in the cleaned text: the first page is
  // opts.firstPage, each form-feed line starts the next page. Null
  // when the text has no page breaks (pasted text, .docx, .txt).
  function pageAtOffset(off) {
    if (off === null || off === undefined || cleaned.indexOf('\f') < 0) return null;
    var count = 0, pos = -1;
    while ((pos = cleaned.indexOf('\f', pos + 1)) >= 0 && pos < off) count++;
    return (opts.firstPage || 1) + count;
  }
  fields.forEach(function (field) {
    var cands = candidates[field] || [];
    var code = function (sent) {
      return docCode + (sent.section ? ' §' + sent.section : '') + ' s' + (sent.index + 1);
    };
    // A block candidate replaces sentence candidates for the same field:
    // the section-scoped reading is the more precise one. This must run
    // BEFORE the empty check, or a field with only a block candidate reads
    // as missing.
    if (blockCandidates[field]) cands = [blockCandidates[field]];
    // EEC modifiers (defect 8): a discontinuance-only sentence
    // ("Mandatory Participant Contributions were discontinued effective
    // January 1, 2005; amounts contributed before that date remain
    // credited") is a modifier of the rated contribution, not a rival
    // value. Fold it into the single rated candidate and rebuild the
    // value, so the provision reads once with its rate, its date and
    // its remaining balances — never as a false conflict.
    if ((field === 'mandatoryEECContributions' || field === 'voluntaryEEC') && cands.length > 1) {
      var rated = cands.filter(function (c) { return c.structured && c.structured.rate !== null && c.structured.rate !== undefined; });
      var mods = cands.filter(function (c) { return c.structured && (c.structured.rate === null || c.structured.rate === undefined) && (c.structured.discontinued || c.structured.remainsAtDopt); });
      if (rated.length === 1 && mods.length) {
        var merged = Object.assign({}, rated[0].structured);
        mods.forEach(function (m) {
          if (m.structured.discontinued) { merged.discontinued = true; if (m.structured.discontinuedDate) merged.discontinuedDate = m.structured.discontinuedDate; }
          if (m.structured.remainsAtDopt) merged.remainsAtDopt = true;
          if (m.structured.refund) merged.refund = true;
        });
        var others = cands.filter(function (c) { return rated.indexOf(c) < 0 && mods.indexOf(c) < 0; });
        cands = [{ value: employeeContributionsValue(merged), note: rated[0].note, sentence: rated[0].sentence, sourceText: rated[0].sourceText, structured: merged }].concat(others);
      }
    }
    if (cands.length === 0) {
      // A declined sentence (see the RULES loop above): the provision
      // was found but its conditions conflict or cannot be
      // reconstructed. Ambiguous, with the sentence as the citation
      // and the reason in the note — the reviewer reads the sentence,
      // not a guessed value. A decline outranks a document-search N/A
      // (the provision's wording was found, so "no provision" is the
      // weaker reading) but never outranks a present value, which is
      // handled above.
      var dec = declined[field];
      if (dec) {
        var decPg = dec.sentence.page;
        if ((decPg === null || decPg === undefined) && dec.sentence.section) decPg = sectionPage(dec.sentence.section);
        provisions[field] = { status: 'ambiguous', value: null,
          citation: { document: docName, page: (decPg === undefined || decPg === null) ? null : decPg,
            section: dec.sentence.section, text: dec.sentence.text,
            imageViewerDocumentNumber: opts.imageViewerDocumentNumber || null,
            effectiveDate: opts.effectiveDate || null },
          note: dec.reason + ' — no value picked; review the sentence.',
          audit: [code(dec.sentence) + ': ' + dec.reason],
          sourceText: dec.sentence.text, operativeText: dec.sentence.text, normalized: null };
        return;
      }
      var condRem = conditionalRemoval[field];
      if (condRem) {
        // D3: a conditional denial (exception, population scope, or
        // cap) is ambiguous, never N/A — no naBasis is minted, so the
        // pipeline cannot treat it as evidenced absence. A decline
        // still outranks it (checked above); a present value still
        // outranks it (cands.length > 0 skips this branch).
        var condPg = condRem.sentence.page;
        if ((condPg === null || condPg === undefined) && condRem.sentence.section) condPg = sectionPage(condRem.sentence.section);
        provisions[field] = { status: 'ambiguous', value: null,
          citation: { document: docName, page: (condPg === undefined || condPg === null) ? null : condPg,
            section: condRem.sentence.section, text: condRem.sentence.text,
            imageViewerDocumentNumber: opts.imageViewerDocumentNumber || null,
            effectiveDate: opts.effectiveDate || null },
          note: (condRem.conditional && condRem.conditional.d3b)
            ? 'removal language with an exception or a population limit — review the sentence.'
            : 'Conditional removal (' + condRem.conditional.kind + '): ' + condRem.conditional.detail + ' — review the sentence; no N/A basis.',
          audit: [code(condRem.sentence) + ': conditional removal — ' + condRem.conditional.kind],
          sourceText: condRem.sentence.text, operativeText: condRem.sentence.text, normalized: null };
        return;
      }
      if (naHits[field]) {
        // An N/A answer is only as good as its basis. An explicit
        // sentence ("The Plan is not a Cash Balance Plan") carries
        // its text, section and citation; a document-search N/A
        // carries the search statement, and — when the document type
        // is established — affirmativeEvidence so reconciliation
        // treats it as evidenced. A document-search N/A whose
        // document type is NOT established carries NO
        // affirmativeEvidence and NO operative text: reconciliation
        // downgrades it (the governing rule carries forward, or the
        // item falls back to missing) and the final-publication gate
        // blocks it until a reviewer confirms the document type.
        var hit = naHits[field];
        var explicit = hit.basis && hit.basis.kind === 'explicit';
        var established = hit.basis && hit.basis.documentTypeEstablished === true;
        var hitPg = hit.sentence.page;
        if ((hitPg === null || hitPg === undefined) && hit.sentence.section) hitPg = sectionPage(hit.sentence.section);
        provisions[field] = { status: 'notApplicable', value: 'N/A',
          citation: explicit ? { document: docName, page: (hitPg === undefined || hitPg === null) ? null : hitPg,
            section: hit.sentence.section, text: hit.sentence.text,
            imageViewerDocumentNumber: opts.imageViewerDocumentNumber || null,
            effectiveDate: opts.effectiveDate || null } : null, note: null,
          audit: [hit.auditText || (docCode + ': no provision')],
          sourceText: explicit ? hit.sentence.text : null,
          operativeText: explicit ? hit.sentence.text : (established ? hit.basis.text : null),
          normalized: (explicit || established) ? { affirmativeEvidence: explicit ? hit.sentence.text : hit.basis.text } : null,
          naBasis: hit.basis || null };
      } else {
        provisions[field] = { status: 'missing', value: null, citation: null, note: null, audit: ['stub: no text read'], sourceText: null, operativeText: null, normalized: null };
      }
      return;
    }
    var distinct = [];
    cands.forEach(function (c) {
      // Collapse candidates where one value is a prefix/substring of another
      // ("Total + permanent disability" vs "Total + permanent disability;
      // Social Security disability") — keep the LONGEST, not the first.
      var i = -1;
      for (var k = 0; k < distinct.length; k++) {
        var d = distinct[k];
        if (d === c.value || d.indexOf(c.value) >= 0 || c.value.indexOf(d) >= 0) { i = k; break; }
      }
      if (i < 0) distinct.push(c.value);
      else if (c.value.length > distinct[i].length) distinct[i] = c.value;
    });
    // If several candidates collapsed to one distinct value, keep the
    // longest candidate carrying it (it has the fullest reading). On a
    // tie, prefer a candidate with a section citation over a section-less
    // one (definitions before any detected heading cite only a sentence).
    if (distinct.length === 1) {
      var longest = cands[0];
      cands.forEach(function (c) {
        if (c.value === distinct[0] && (c.value.length > longest.value.length ||
          (c.value.length === longest.value.length && !longest.sentence.section && c.sentence.section))) longest = c;
      });
      cands = [longest];
    }
    var first = cands[0];
    // The operative text is the supporting quote: the winning
    // sentence, the block rule's excerpt, or the operative section's
    // sentences. The citation carries the REAL page (from the PDF
    // page-break markers; null for .docx / pasted text, never
    // fabricated), the section, the quote, the Image Viewer document
    // number and the effective date when the caller supplies them.
    var srcText = first.sourceText || first.sentence.text || null;
    if (!srcText && first.sentence.section) srcText = sectionSentencesText(first.sentence.section);
    var pg = first.sentence.page;
    if ((pg === null || pg === undefined) && first.offset !== undefined && first.offset !== null) pg = pageAtOffset(first.offset);
    if ((pg === null || pg === undefined) && first.sentence.section) pg = sectionPage(first.sentence.section);
    var cit = {
      document: docName, page: (pg === undefined || pg === null) ? null : pg,
      section: first.sentence.section, text: srcText,
      imageViewerDocumentNumber: opts.imageViewerDocumentNumber || null,
      effectiveDate: opts.effectiveDate || null,
    };
    if (distinct.length === 1) {
      provisions[field] = { status: 'present', value: first.value, citation: cit, note: first.note || null, audit: first.audit || [code(first.sentence)], sourceText: srcText, operativeText: srcText, normalized: first.structured || null };
    } else {
      provisions[field] = {
        status: 'ambiguous', value: first.value,
        citation: cit,
        note: distinct.slice(0, 2).join(' vs ') + ' — disagree; R1 Interpretations of Note.',
        audit: cands.slice(0, 2).map(function (c) { return (c.audit && c.audit[0]) || code(c.sentence); }),
        sourceText: srcText, operativeText: srcText, normalized: first.structured || null,
      };
    }
  });
  var found = fields.filter(function (f) { return provisions[f].status === 'present'; }).length;
  var amb = fields.filter(function (f) { return provisions[f].status === 'ambiguous'; }).length;
  var na = fields.filter(function (f) { return provisions[f].status === 'notApplicable'; }).length;
  var missing = fields.filter(function (f) { return provisions[f].status === 'missing'; }).length;
  return {
    provisions: provisions,
    stats: { sentences: sentences.length, present: found, ambiguous: amb, notApplicable: na, missing: missing },
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    scrapePlanText: scrapePlanText, minimise: minimise, parseDate: parseDate,
    firstNumber: firstNumber, numWord: numWord, RULES: RULES,
    vestingTableValue: vestingTableValue, cleanText: cleanText,
    vestingTablesIn: vestingTablesIn, sectionBlock: sectionBlock,
    parseRetirementAlternatives: parseRetirementAlternatives,
    retirementAlternativesValue: retirementAlternativesValue,
    parseBenefitFormula: parseBenefitFormula, benefitFormulaValue: benefitFormulaValue,
    parseReductionSegments: parseReductionSegments, reductionSegmentsValue: reductionSegmentsValue,
    parseAverageCompensation: parseAverageCompensation, averageCompensationValue: averageCompensationValue,
    parseQpsa: parseQpsa, qpsaValue: qpsaValue,
    parseEmployeeContributions: parseEmployeeContributions, employeeContributionsValue: employeeContributionsValue,
    vestingScheduleRows: vestingScheduleRows, conditionPhrases: conditionPhrases,
    wordFraction: wordFraction, firstDayRuleKind: firstDayRuleKind, qjsaPercent: qjsaPercent,
    sectionBlocks: sectionBlocks, vestingProseSchedule: vestingProseSchedule,
    hasDocumentedNaBasis: hasDocumentedNaBasis,
    yearsOfServiceValue: yearsOfServiceValue, hoursOfServiceNumber: hoursOfServiceNumber,
    yearsOfServiceMatch: yearsOfServiceMatch, hoursOfServiceMatch: hoursOfServiceMatch,
    ordinalWordValue: ordinalWordValue,
    matchPercent: matchPercent, readPercent: readPercent, hasReductionWord: hasReductionWord,
  };
}
if (typeof globalThis !== 'undefined') {
  globalThis.R5Scrape = {
    scrapePlanText: scrapePlanText, minimise: minimise, parseDate: parseDate,
    firstNumber: firstNumber, numWord: numWord, vestingTableValue: vestingTableValue,
    cleanText: cleanText, vestingTablesIn: vestingTablesIn, sectionBlock: sectionBlock,
    subBlock: subBlock,
    parseRetirementAlternatives: parseRetirementAlternatives,
    retirementAlternativesValue: retirementAlternativesValue,
    parseBenefitFormula: parseBenefitFormula, benefitFormulaValue: benefitFormulaValue,
    parseReductionSegments: parseReductionSegments, reductionSegmentsValue: reductionSegmentsValue,
    parseAverageCompensation: parseAverageCompensation, averageCompensationValue: averageCompensationValue,
    parseQpsa: parseQpsa, qpsaValue: qpsaValue,
    parseEmployeeContributions: parseEmployeeContributions, employeeContributionsValue: employeeContributionsValue,
    vestingScheduleRows: vestingScheduleRows, conditionPhrases: conditionPhrases,
    wordFraction: wordFraction, firstDayRuleKind: firstDayRuleKind, qjsaPercent: qjsaPercent,
    sectionBlocks: sectionBlocks, vestingProseSchedule: vestingProseSchedule,
    hasDocumentedNaBasis: hasDocumentedNaBasis,
    yearsOfServiceValue: yearsOfServiceValue, hoursOfServiceNumber: hoursOfServiceNumber,
    yearsOfServiceMatch: yearsOfServiceMatch, hoursOfServiceMatch: hoursOfServiceMatch,
    ordinalWordValue: ordinalWordValue,
    matchPercent: matchPercent, readPercent: readPercent, hasReductionWord: hasReductionWord,
  };
}
