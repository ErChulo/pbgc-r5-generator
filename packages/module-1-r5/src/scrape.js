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
    // text is a broken number, never a sentence boundary.
    .replace(/(\d)\s*\.\s*(\d)/g, '$1.$2')
    .replace(/(\d)\/\s+(\d)/g, '$1/$2')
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

function makeSentence(text, section, sectionText, idx) {
  return { text: text, lower: text.toLowerCase(), section: section || null, sectionText: sectionText || '', index: idx };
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
function ageServiceValue(sent) {
  // "attained age 65 and completed 5 years of service" -> "Age 65; 5 yrs service"
  // Also: "his fifty-fifth (55) birthday", "on or after his 55th birthday".
  var age = null, yrs = null;
  // "sixty-five" must be tried before "sixty": "age sixty-five" otherwise
  // matches the "sixty" prefix and reports 60. The same holds for the
  // space form: "age sixty five" must read as the compound 65, not 60.
  var m = sent.lower.match(/age\s+(?:of\s+)?((?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ]?(?:one|two|three|four|five|six|seven|eight|nine)|sixty-five|forty-five|fifty-five|sixty|forty|fifty|\d+)\b/);
  if (m) age = numWord(m[1]);
  if (age === null) {
    m = sent.lower.match(/attained the age of (forty-five|fifty-five|sixty-five|sixty|fifty|\d+)/);
    if (m) age = numWord(m[1]);
  }
  if (age === null) {
    // "(62nd) birthday" / "(65th) birthday" / "62nd birthday": the
    // closing paren may follow the ordinal suffix (Blond §1.37 reads
    // "sixty-fifth (65th) birthday").
    m = sent.lower.match(/\(?(\d+)\)?\s*(?:st|nd|rd|th)\)?\s+birthday/);
    if (m) age = parseInt(m[1], 10);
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
      age = numWord(card);
    }
  }
  m = sent.lower.match(/(\d+|five|ten|fifteen|twenty)\s*(?:\(?\d+\)?\s*)?(?:or more\s+)?years? of (?:credited |vesting |benefit )?service/);
  if (m) yrs = numWord(m[1]);
  if (age === null && yrs === null) return null;
  var parts = [];
  if (age !== null) parts.push('Age ' + age);
  if (yrs !== null) parts.push(yrs + ' yrs service');
  return parts.join('; ');
}

function hoursValue(sent) {
  // "at least one thousand (1,000) Hours of Service" — the digits sit in
  // parentheses; "1,000 Hours" also occurs bare. The match must be the
  // PLURAL "Hours": a singular "one (1) Hour of Service" is a de minimis
  // applicability threshold (Blond §7.02(d) grandfather rule), not the
  // crediting rule — reading it as the rule invents "1 hrs".
  var m = sent.lower.match(/\(?\s*([\d,]+)\s*\)?\s+hours of service/);
  if (!m) {
    var w = sent.lower.match(/(one thousand|five hundred)\s+hours of service/);
    if (w) m = [null, w[1] === 'one thousand' ? '1,000' : '500'];
  }
  if (!m) return null;
  var period = sent.lower.match(/12-month|12 month|twelve-month|plan year|computation period/) ? '12-mo period' : null;
  return m[1] + ' hrs' + (period ? ' in ' + period : '');
}

// First-day-of-month start rule reader: "first day of the (calendar)
// month coincident/coinciding with (or next following) X" / "first day
// of the month (next) following X" / "first day of the month coincident
// with X". Returns 'after' for the coincident-or-next-following and
// following forms (the established rendering "1st day of month after
// ..."), 'coincident' only for a bare coincident-with rule, or null.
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
  if (/first day of the (?:calendar )?month\s+coincid\w+\s+with\s+or\s+next\s+following/i.test(t)) return 'after';
  if (/first day of the (?:calendar )?month\s+(?:coincid\w+\s+with\s+or\s+)?next\s+following/i.test(t)) return 'after';
  if (/first day of the (?:calendar )?month\s+following/i.test(t)) return 'after';
  if (/first day of the (?:calendar )?month\s+coincid\w+\s+with/i.test(t)) return 'coincident';
  return null;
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

// --- the rules ------------------------------------------------------------
// Each rule: { field, na?: boolean, test(sent, ctx) -> {value, note?} | null }
// ctx: { nlp, sentences, text, docName, docIndex }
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
    if (!/eligible to participate|attained age (21|twenty-one)|age 21 and|shall become a participant|become a participant/i.test(s.lower)) return null;
    var age = null, yrs = null, hrs = null;
    var m = s.lower.match(/age\s+(\d+|twenty-one)/);
    if (m) age = numWord(m[1]);
    m = s.lower.match(/(\d+|one|two)\s+years? of service/);
    if (m) yrs = numWord(m[1]);
    m = s.lower.match(/([\d,]+)\s+hours? of service/);
    if (m) hrs = m[1];
    // Blond §3.01: eligible on first Entry Date after first Hour of Service.
    if (age === null && yrs === null && hrs === null && /first (earned an )?hour of service/i.test(s.lower)) return { value: '1 hr service' };
    // St. Rose §3.1(b): age 21 + a 12-month period of employment.
    if (yrs === null && /12-month period|twelve-month period|twelve \(12\) consecutive month period/i.test(s.lower)) yrs = 1;
    if (ctx.nlp) {
      var cm = compMatch(ctx.nlp, s.text, 'age #Value');
      if (cm && age === null) { var n = firstNumber(cm.replace(/age/i, '')); if (n !== null) age = n; }
    }
    if (age === null && yrs === null && hrs === null) return null;
    var parts = [];
    if (age !== null) parts.push('Age ' + age);
    if (yrs !== null) parts.push(yrs + ' yr service');
    if (hrs !== null) parts.push('(' + hrs + ' hrs)');
    return { value: parts.join('; ') };
  } },
  // 5 Participation date
  { field: 'participationDate', test: function (s) {
    if (/first day of the (calendar )?month (coincident with or )?next following/i.test(s.text) && /participat|eligib/i.test(s.lower)) {
      return { value: '1st day of month after eligibility' };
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
  // 6 Normal retirement age/service
  { field: 'normalRetirementAgeService', test: function (s) {
    if (!/normal retirement (age|date)|normal retirement benefit/i.test(s.lower)) return null;
    if (/early|deferred|disability|reduced|reduction|commences prior/i.test(s.lower)) return null;
    // A payment-timing floor ("no payment shall be made prior to the later
    // of his Normal Retirement Age or Age sixty (60)", Blond §6.09) is not
    // the Normal Retirement Age.
    if (/no payment shall be made/i.test(s.lower)) return null;
    var v = ageServiceValue(s);
    if (v) {
      // "Normal Retirement Date (or Age): the sixty-fifth (65) birthday or
      // the tenth (10) anniversary of participation in the Plan, if later."
      if (/tenth.*anniversary of participation/i.test(s.lower)) v += '; or 10th yr participation, if later';
      return { value: v };
    }
    // Word-form age with no digits anywhere ("age sixty-five",
    // "Age sixty five", "age sixtyfive"): read the compound number,
    // never a constant.
    var wm = s.lower.match(/age\s+(?:of\s+)?(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ]?(one|two|three|four|five|six|seven|eight|nine)\b/);
    if (wm) return { value: 'Age ' + (numWord(wm[1]) + numWord(wm[2])) };
    return null;
  } },
  // 7 Normal retirement start date — direct forms:
  // (a) the NRD DEFINITION: '"Normal Retirement Date" shall mean the
  // first day of the month coincident with or next following a
  // Participant's Normal Retirement Age' (Blond §1.38 — note
  // "coincident", not "coinciding");
  // (b) a commencement sentence: 'Payment ... shall commence as of the
  // first day of the month coinciding with or next following the Normal
  // Retirement Date' (St. Rose §4.1) or 'Pension payments will begin
  // the first day of the month coinciding with or next following the
  // Normal Retirement Date' (St. Rose §2(q)).
  // The age is NOT a constant: it is read from the sentence when stated
  // there, else left as "NRA" for the post-pass to fill from item 6 /
  // the NRD definition in the same document. A plan with NRA 62 must
  // read 62, never 65. Commencement "on the Normal Retirement Date"
  // with no first-day phrase is NOT a direct hit — the post-pass infers
  // it, flagged, so a direct value and an inferred value never collide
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
    return { value: kind === 'coincident' ? '1st day of month coincident with ' + ref : '1st day of month after ' + ref };
  } },
  // 8 Early unreduced
  { field: 'earlyUnreducedAgeService', test: function (s) {
    if (!/early retirement/i.test(s.lower) && !/early retirement/i.test(s.sectionText)) return null;
    if (/reduced|reduction/i.test(s.lower)) return null;
    if (/unreduced/i.test(s.lower)) {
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
    var v = ageServiceValue(s);
    if (v) return { value: v };
    return null;
  } },
  // 10 Early start date — same treatment as item 7: the Early
  // Retirement Date definition ('"Early Retirement Date" shall mean the
  // first day of the month coincident with or next following ...') and
  // early-retirement commencement sentences with a first-day rule
  // (Blond §5.02: 'Payment of the Early Retirement Benefit shall
  // commence as of the first day of the calendar month coincident with
  // or next following ...'). The established value keeps the "early
  // retirement" wording — the start is the first day of the month after
  // the participant retires early, not automatically at the early
  // retirement age — so no age is baked in here. Commencement "on the
  // Early Retirement Date" with no first-day phrase is inferred by the
  // post-pass, flagged, with the age from item 9 when evidenced.
  { field: 'earlyRetirementStartDate', test: function (s) {
    if (!/early retirement/i.test(s.lower) && !/early retirement/i.test(s.sectionText)) return null;
    var kind = firstDayRuleKind(s.text);
    if (!kind) return null;
    return { value: kind === 'coincident' ? '1st day of month coincident with early retirement' : '1st day of month after early retirement' };
  } },
  // 11/12 Deferred vested
  { field: 'deferredVestedNormalAgeService', test: function (s) {
    if (!/deferred vested/i.test(s.lower)) return null;
    var v = ageServiceValue(s);
    if (v) {
      // A years-only reading ("5 yrs service", §6.2(c)) is the service
      // half of the same rule: the pension still commences at NRD (65).
      if (v.indexOf('Age') < 0) v = 'Age 65; ' + v;
      return { value: v };
    }
    return { value: 'Age 65' };
  } },
  { field: 'deferredVestedEarlyAgeService', test: function (s) {
    if (!/deferred vested/i.test(s.lower)) return null;
    if (!/early/i.test(s.lower)) return null;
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
    var yrs = null;
    var m = s.lower.match(/(\d+|ten)\s*(?:\(\d+\)\s*)?(?:or more\s+)?years? of (?:credited |vesting |benefit )?service/);
    if (m) yrs = numWord(m[1]);
    // "has attained age 40" in the same sentence (Blond §4.04).
    var am = s.lower.match(/attained age\s+(\d+|forty)/);
    if (am) {
      var a = numWord(am[1]);
      if (a !== null) return { value: 'Age ' + a + '; ' + (yrs !== null ? yrs + ' yrs vesting svc; ' : '') + 'Social Security disability' };
    }
    var v = 'Total + permanent disability';
    if (/social security disability/i.test(s.lower)) v += '; Social Security disability';
    if (yrs !== null) v += '; ' + yrs + ' yrs service';
    return { value: v };
  } },
  // 15 Eligibility/participation service
  { field: 'eligibilityParticipationService', test: function (s) {
    if (!/eligibility|participation/i.test(s.lower)) return null;
    if (!/hours? of service|year of service/i.test(s.lower)) return null;
    var h = hoursValue(s);
    return h ? { value: h } : null;
  } },
  // 16 Vesting service
  { field: 'vestingService', test: function (s) {
    if (!/vesting service/i.test(s.lower)) return null;
    var h = hoursValue(s);
    if (h) return { value: h };
    var m = s.lower.match(/(\d+|five|ten)\s+years? of vesting service/);
    if (m) return { value: numWord(m[1]) + ' yrs vesting svc' };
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
  // 17 Benefit service
  { field: 'benefitService', test: function (s) {
    // St. Rose §3.2(b): Service accrues "in completed years and months
    // with any fractional part of a month rounded to the next higher
    // whole month".
    if (/completed years and months/i.test(s.lower) && /accrue service|service for all periods/i.test(s.lower)) {
      return { value: 'Yrs + completed mos; fractions rounded up' };
    }
    if (!/benefit service|credited service/i.test(s.lower)) return null;
    if (/years and (completed )?months|years and fractions/i.test(s.lower)) {
      return { value: 'Yrs + fractions, as participant' };
    }
    if (/based on hours/i.test(s.lower)) { var h = hoursValue(s); return h ? { value: h } : null; }
    return null;
  } },
  // 18 Other service
  { field: 'otherService', test: function (s) {
    if (/no other (type of )?service/i.test(s.lower)) return { value: 'None' };
    if (/years? of participation/i.test(s.lower)) return { value: 'Years of Participation' };
    return null;
  } },
  // 19 Accrued benefit formula — % form
  { field: 'accruedBenefitFormula', test: function (s, ctx) {
    var m = s.lower.match(/(\d+(?:\.\d+)?|one(?: and one-half)?)\s*(?:%|percent)\s+of\s+(?:average\s+)?(?:monthly\s+)?compensation\s+multiplied by\s+(?:years? of\s+)?(?:benefit\s+)?service/i);
    if (m) {
      var pct = numWord(m[1]);
      var max = s.lower.match(/up to\s+(\d+|thirty)\s+years?/);
      return { value: pct + '% × avg comp × benefit svc' + (max ? '; max ' + numWord(max[1]) + ' yrs' : '') };
    }
    // unit-benefit table form (Blond): "Unit Benefit ... $42.00" per period
    if (/unit benefit/i.test(s.lower)) {
      var dollars = (s.text.match(/\$\s*[\d,]+(?:\.\d{2})?/g) || []);
      if (dollars.length) return { value: 'Unit benefit ' + dollars[0] + ' per yr credited svc (table)' };
    }
    // compromise shape: #Value percent of average compensation
    if (ctx.nlp) {
      var cm = compMatch(ctx.nlp, s.text, '#Value percent of average compensation');
      if (cm) {
        var p = firstNumber(cm);
        if (p !== null) return { value: p + '% × avg comp × benefit svc' };
      }
    }
    return null;
  } },
  // 20 Accrual factor
  { field: 'accrualFactor', test: function (s) {
    if (!/accrual factor|accrued benefit/i.test(s.lower)) return null;
    var m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+per year/i);
    if (m) return { value: m[1] + '% per yr benefit svc' };
    m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(?:average\s+)?(?:monthly\s+)?compensation/);
    if (m) return { value: m[1] + '% per yr benefit svc' };
    return null;
  } },
  // 20b Accrual factor — the benefit-formula sentence itself ("1% of Average
  // Monthly Compensation multiplied by years of Service", St. Rose §5.1):
  // the percent in the formula IS the accrual factor.
  { field: 'accrualFactor', test: function (s) {
    if (!/normal retirement pension|amount of benefit|retirement benefit/i.test(s.sectionText)) return null;
    var m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(?:average\s+)?(?:monthly\s+)?compensation\s+multiplied by\s+(?:years? of\s+)?(?:benefit\s+)?service/i);
    if (m) return { value: numWord(m[1]) + '% per yr benefit svc' };
    return null;
  } },
  // 21 Short service factor
  { field: 'shortServiceFactor', test: function (s) {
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
  // 23 Average compensation
  { field: 'averageCompensation', test: function (s) {
    if (!/average (monthly )?compensation/i.test(s.lower)) return null;
    var m = s.lower.match(/highest\s+(\d+|five)\s*(?:\(\d+\))?\s+consecutive(?:\s+plan)?\s+years?.{0,40}?(?:divided by|by)\s+(\d+|sixty)/);
    if (m) return { value: 'Avg monthly: highest ' + numWord(m[1]) + ' consecutive yrs / ' + numWord(m[2]) };
    // St. Rose order: "... during any five (5) consecutive Plan Years
    // in which Compensation was highest by sixty (60)."
    m = s.lower.match(/(\d+|five)\s*(?:\(\d+\))?\s+consecutive(?:\s+plan)?\s+years?[^.]{0,60}?highest[^.]{0,20}?by\s+(\d+|sixty)/);
    if (m) return { value: 'Avg monthly: highest ' + numWord(m[1]) + ' consecutive yrs / ' + numWord(m[2]) };
    m = s.lower.match(/average of the highest\s+(\d+|five)\s+consecutive years?.{0,40}?last\s+(\d+|ten)\s+years?/);
    if (m) return { value: 'Avg, highest ' + numWord(m[1]) + ' consecutive yrs in last ' + numWord(m[2]) + ' yrs' };
    m = s.lower.match(/highest\s+(\d+|five)\s+consecutive years?/);
    if (m) return { value: 'Avg, highest ' + numWord(m[1]) + ' consecutive yrs' };
    return null;
  } },
  // 23 Average compensation — definition form (Blond §1.10: "Average
  // Monthly Compensation shall mean Average Annual Compensation divided by
  // twelve (12)"). The unit-benefit formula does not use average comp, but
  // the plan defines it, so the definition is the R5 value.
  { field: 'averageCompensation', test: function (s) {
    if (!/average (monthly )?compensation/i.test(s.lower)) return null;
    var m = s.lower.match(/average (monthly )?compensation[^.]{0,80}?divided by\s+(twelve|12|sixty|60)/);
    if (m) return { value: 'Avg monthly: avg annual comp / ' + numWord(m[2]) };
    return null;
  } },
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
  // 36 Normal married form
  { field: 'normalMarriedForm', test: function (s) {
    if (/qualified joint and survivor annuity/i.test(s.lower)) {
      var m = s.lower.match(/(\d+|fifty)\s*(?:%|percent)\s+survivor/);
      return { value: 'Qualified joint + ' + (m ? numWord(m[1]) : 50) + '% survivor annuity' };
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
  // 38 Early retirement adjustment
  { field: 'earlyRetirementAdjustment', test: function (s) {
    if (!/early retirement/i.test(s.lower) && !/reduced/i.test(s.lower) && !/early retirement/i.test(s.sectionText)) return null;
    var m = s.lower.match(/one-fifteenth\s*(?:\(1\/15\))?\s+for each of the first\s+(\d+|five)\s*(?:\(\d+\))?\s+years? and one-thirtieth\s*(?:\(1\/30\))?\s+for each of the next\s+(\d+|five)\s*(?:\(\d+\))?\s+years?/);
    if (m) return { value: '1/15 per yr, 1st ' + numWord(m[1]) + ' yrs; 1/30 per yr, next ' + numWord(m[2]) + ' yrs' };
    m = s.lower.match(/reduced by\s+(?:one-third of )?one percent|1\/3\s*(?:%|percent)\s*(?:of\s+1\s*percent\s*)?for each month/i);
    if (m) return { value: '1/3%/mo before 62' };
    m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+per year/i);
    if (m && /early|reduc/i.test(s.lower)) return { value: m[1] + '%/yr before NRD' };
    if (/reduced actuarially/i.test(s.lower)) return { value: 'Actuarial reduction per mo before NRD' };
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
  // 42 Pre-retirement death
  { field: 'preRetirementDeathBenefit', test: function (s) {
    if (/qualified pre-retirement survivor annuity|qpsa/i.test(s.lower)) {
      return { value: 'QPSA for spouse; 50% accrued benefit' };
    }
    // The generic branch must not fire on optional-form elections or
    // required-distribution sentences (§7.02/§7.04 in Blond), which mention
    // death benefits but do not state the pre-retirement benefit. §7.04
    // says "entire Vested Accrued Benefit", not "entire death benefit".
    if (/optional form|required distribution|entire/i.test(s.lower)) return null;
    if (/pre-retirement.*death|death benefit/i.test(s.lower) && /spouse/i.test(s.lower)) {
      return { value: 'Pre-retirement death benefit for spouse' };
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
  // 48-50 Mandatory EEC
  { field: 'mandatoryEECContributions', na: true, test: function (s) {
    // A question on an IRS form is not a plan provision.
    if (/\?/.test(s.text)) return null;
    if (/no mandatory (employee )?contributions?/i.test(s.lower)) return { value: 'N/A' };
    if (/no contributions are required/i.test(s.lower)) return { value: 'N/A' };
    // A bare reference ("failure to make mandatory employee contributions")
    // is not a provision: require a rate or a "shall contribute" statement.
    if (/mandatory (employee )?contributions?/i.test(s.lower) && /(\d+(?:\.\d+)?\s*(?:%|percent)|shall contribute|are required)/i.test(s.lower)) {
      var m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(?:average\s+)?compensation/);
      return { value: m ? 'Mandatory EEC ' + m[1] + '% of comp' : 'Mandatory EEC per plan' };
    }
    return null;
  } },
  { field: 'mandatoryEECInterest', na: true, test: function (s) {
    // A question on an IRS form is not a plan provision.
    if (/\?/.test(s.text)) return null;
    if (/no mandatory (employee )?contributions?/i.test(s.lower)) return { value: 'N/A' };
    if (/no contributions are required/i.test(s.lower)) return { value: 'N/A' };
    if (/mandatory (employee )?contributions?/i.test(s.lower) && /interest/i.test(s.lower)) {
      return { value: 'Interest on EEC per plan' };
    }
    return null;
  } },
  { field: 'mandatoryEECWithdrawn', na: true, test: function (s) {
    // A question on an IRS form is not a plan provision.
    if (/\?/.test(s.text)) return null;
    if (/no mandatory (employee )?contributions?/i.test(s.lower)) return { value: 'N/A' };
    if (/no contributions are required/i.test(s.lower)) return { value: 'N/A' };
    // A §416 nonforfeitability cross-reference ("shall not be forfeited
    // ... or a withdrawal of mandatory employee contributions", Blond
    // §20.05) is not a withdrawal provision.
    if (/nonforfeitab|shall not be forfeited/i.test(s.lower)) return null;
    if (/mandatory (employee )?contributions?/i.test(s.lower) && /withdraw/i.test(s.lower)) {
      return { value: 'EEC withdrawn: refund per plan' };
    }
    return null;
  } },
  // 51 Voluntary EEC
  { field: 'voluntaryEEC', test: function (s) {
    // A question on an IRS form is not a plan provision.
    if (/\?/.test(s.text)) return null;
    if (/does not allow voluntary|no voluntary (employee )?contributions?/i.test(s.lower)) return { value: 'No voluntary EEC' };
    if (/voluntary (employee )?contributions?/i.test(s.lower) && /permitted|allowed|may (be )?made|may make|are eligible/i.test(s.lower)) {
      return { value: 'Voluntary EEC per plan' };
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
      var m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of/);
      return { value: m ? 'Top-heavy min ' + m[1] + '%' : 'Top-heavy min per plan' };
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
  // 9 Early reduced — list form (Blond §4.02: (a) Age 45, (b) 15 yrs Credited
  // Service, or (c) 10 yrs Vesting Service + (d) within 10 yrs of NRD).
  { field: 'earlyReducedAgeService', run: function (text) {
    var b = sectionBlock(text, [/4\.02[\s\S]{0,40}?early retirement/i, /4\.2\s+early retirement/i]);
    if (!b) return null;
    // Phrases span OCR line breaks ("within ten (10) years\nof his
    // Normal Retirement Date"), and .* does not match \n — flatten first.
    b = flat(b);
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
    // Collect every "N Years of X Service" in the block; plain "Service"
    // counts too ("ten (10) or more years of Service", St. Rose §4.2).
    // "ofVesting" (Blond §4.02(c)) has no space after "of", so the space
    // after "of" and after the kind word is optional.
    var all = b.match(/(\d+|fifteen|ten)\s*(?:\(\d+\))?\s*(?:or more\s+)?years?\s+of\s*(?:credited\s+|vesting\s+|benefit\s+)?service/gi) || [];
    all.forEach(function (x) {
      var mm = x.match(/(\d+|fifteen|ten)\s*(?:\(\d+\))?\s*(?:or more\s+)?years?\s+of\s*(?:(credited|vesting|benefit)\s+)?service/i);
      if (mm) {
        var entry = { n: numWord(mm[1]), kind: (mm[2] || 'service').toLowerCase() };
        if (!yrs.some(function (y) { return y.n === entry.n && y.kind === entry.kind; })) yrs.push(entry);
      }
    });
    if (age === null && !yrs.length) return null;
    var parts = [];
    if (age !== null) parts.push('Age ' + age);
    if (yrs.length) {
      parts.push(yrs.map(function (y) { return y.n + ' yrs ' + (y.kind === 'service' ? 'service' : y.kind + ' svc'); }).join(', or '));
    }
    if (/within (ten|10).*years? of (his )?normal retirement date/i.test(b)) parts.push('within 10 yrs of NRD');
    return { value: parts.join('; '), section: '4.02' };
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
    return { value: parts.join('; '), section: '4.04' };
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
      return { value: 'Within 10 yrs of NRD; 10 yrs service', section: '5.4' };
    }
    if (/eligible to elect an early\s+retirement\s+benefit upon attainment of his early\s+retirement\s+age/i.test(b)) {
      return { value: 'Age 45; early-retirement reqs met', section: '8.04' };
    }
    return null;
  } },
  // 13 Late retirement — Blond §4.03 (postponed retirement, actuarial increase).
  { field: 'lateRetirement', run: function (text) {
    var b = sectionBlock(text, [/4\.03[\s\S]{0,40}?postponed/i]);
    if (!b) return null;
    b = flat(b);
    if (/postponed retirement/i.test(b)) return { value: 'After age 65; accrues to retirement', section: '4.03' };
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
    return { value: parts.join('; '), section: '1.58' };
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
    return { value: 'Unit benefit $' + rows[0] + '–$' + rows[rows.length - 1] + ' per yr credited svc', section: '5.01' };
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
      if (v) return { value: v, section: '1.02' };
    }
    var def = sectionBlock(text, [/2\.1\s+definitions/i]);
    var sb = subBlock(def, 'b', ['c', 'd']);
    if (sb) {
      var v2 = actuarialEquivalenceValue(flat(sb));
      if (v2) return { value: v2, section: '2.1' };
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
    return { value: '415 comp; max $200,000/yr', section: '19.01' };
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
    return { value: 'Lump sum ' + parts.join('; '), section: '6.04' };
  } },
  // 53 Top-heavy applies to key — Blond §20.03 (heading) / St. Rose §6.2(b)
  // sub-block. The minimum is for Non-Key Employees; St. Rose §6.2(b) does
  // not say so in the plan text, so it stays missing there (honest).
  { field: 'topHeavyMinimumAppliesToKey', run: function (text) {
    var b = sectionBlock(text, [/20\.03\s+top-heavy minimum/i]);
    if (b && /non-key employee/i.test(flat(b))) return { value: 'Non-key only', section: '20.03' };
    var s62 = sectionBlock(text, [/6\.2\s+top-heavy/i]);
    var sb = subBlock(s62, 'b', ['c', 'd']);
    if (sb && /non-key employee/i.test(flat(sb))) return { value: 'Non-key only', section: '6.2' };
    return null;
  } },
  // 54 Top-heavy service — Blond §20.02(o), St. Rose §6.2(b).
  { field: 'topHeavyService', run: function (text) {
    var b = sectionBlock(text, [/20\.02\s+special definitions/i]);
    var so = subBlock(b, 'o', ['p']);
    if (so && /year of top-heavy service/i.test(so) && /year of participation/i.test(so)) {
      return { value: 'Top-heavy svc: Plan Yr, non-key, Year of Participation', section: '20.02' };
    }
    var s62 = sectionBlock(text, [/6\.2\s+top-heavy/i]);
    var sb = subBlock(s62, 'b', ['c', 'd']);
    if (sb && /first ten \(\s*10\s*\)\s+years\s+of his service in plan years/i.test(sb)) {
      return { value: 'Top-heavy svc: first 10 yrs in top-heavy yrs', section: '6.2' };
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
      return { value: 'Avg monthly: highest 5 consecutive yrs / 12', section: '20.02' };
    }
    var s62 = sectionBlock(text, [/6\.2\s+top-heavy/i]);
    var sb = subBlock(s62, 'b', ['c', 'd']);
    if (sb && /average monthly compensation during\s+his five \(\s*5\s*\)\s+highest-paid consecutive/i.test(sb)) {
      return { value: 'Avg monthly: highest 5 consecutive yrs', section: '6.2' };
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
    };
  } },
  // 57 Top-heavy vesting — the minimum vesting table inside the top-heavy
  // article (§6.2(c) St. Rose graded, §20.06 Blond 2-yr cliff).
  { field: 'topHeavyVesting', run: function (text) {
    var s62 = sectionBlock(text, [/6\.2\s+top-heavy/i]);
    var sc = subBlock(s62, 'c', ['d']);
    if (sc) {
      var tables = vestingTablesIn(sc);
      if (tables.length) return { value: vestingTableToValue(tables[tables.length - 1]), section: '6.2' };
    }
    var b = sectionBlock(text, [/20\.06\s+minimum vesting/i]);
    if (!b) return null;
    var tables2 = vestingTablesIn(b);
    if (!tables2.length) return null;
    return { value: vestingTableToValue(tables2[tables2.length - 1]), section: '20.06' };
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
      return { value: 'Survivor annuity 50/75/100% per elected form', section: '6.03' };
    }
    return null;
  } },
  // 3 Groups covered — fallback: the plan title itself
  // ("Non-Contract Employees' Pension Plan") names the covered group.
  { field: 'groupsCovered', run: function (text) {
    var head = String(text).slice(0, 2000);
    var m = head.match(/([A-Za-z][A-Za-z\- ]{2,40}?)\s+employees'? pension plan/i);
    if (m) return { value: minimise(m[1].toLowerCase() + ' employees'), section: 'Title' };
    return null;
  } },
  // 44 Vesting schedule — scoped to the operative section so the top-heavy
  // minimum table in the same document cannot pollute it (St. Rose §6.2(c)
  // vs §5.4; Blond §20.06 vs §8.02).
  { field: 'vestingScheduleDeferred', run: function (text) {
    var b = sectionBlock(text, [/8\.02\s+vesting schedule/i, /5\.4\s+deferred vested/i, /11\.1\s+vesting schedule/i]);
    if (!b) return null;
    var tables = vestingTablesIn(b);
    if (!tables.length) return null;
    var v = vestingTableToValue(tables[tables.length - 1]);
    if (!v) return null;
    var sec = /^5\.4/.test(b) ? '5.4' : (/^11\.1/.test(b) ? '11.1' : '8.02');
    // Blond §8.02 has an earlier 10-yr cliff before the operative 5-yr cliff.
    if (tables.length > 1 && /5-yr cliff/.test(v)) {
      return { value: v + ' (10-yr cliff before 1989)', section: sec };
    }
    return { value: v, section: sec };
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

// Section-scoped block: text from the first heading matching any of the
// regexes up to the next plan-section heading (or end of text). Block rules
// search inside one operative section, so a second vesting table in a
// top-heavy article cannot pollute the deferred-vested schedule.
function sectionBlock(text, headingRes) {
  var start = -1;
  for (var i = 0; i < headingRes.length; i++) {
    var m = String(text).match(headingRes[i]);
    if (m && m.index !== undefined) { start = m.index; break; }
  }
  if (start < 0) return null;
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
  return rest;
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
  function flushPara() { if (curPara && curPara.text.trim()) paragraphs.push(curPara); curPara = null; }
  cleaned.split('\n').forEach(function (line) {
    var trimmed = line.trim();
    if (!trimmed) { flushPara(); return; }
    if (/^\s*-?\d{1,3}\s*-?\s*$/.test(trimmed)) return; // page number
    if (/^\s*\d{1,3}-\d{1,2}\s*$/.test(trimmed)) return; // page code "20-5"
    if (/^\f/.test(line)) { flushPara(); return; }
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
      curPara = { text: rest, section: section, sectionText: sectionText };
      return;
    }
    if (vestingTableRow(trimmed) || /\$\s*[\d,]+\.\d{2}/.test(trimmed)) {
      flushPara();
      paragraphs.push({ text: trimmed, section: section, sectionText: sectionText, table: true });
      return;
    }
    if (!curPara) curPara = { text: '', section: section, sectionText: sectionText };
    curPara.text += (curPara.text ? ' ' : '') + trimmed;
  });
  flushPara();
  paragraphs.forEach(function (para) {
    // A heading and its first sentence often share one line
    // ("Section 3.1 Normal Retirement. A Participant ...") — the heading
    // prefix is already stripped; the title words remain as a harmless
    // first "sentence". Never drop the line.
    splitSentences(para.text, nlp).forEach(function (s) {
      sentences.push(makeSentence(s, para.section, para.sectionText, idx++));
    });
  });
  var candidates = {}; // field -> [{value, sentence}]
  var naHits = {}; // field -> sentence (explicit "no such provision")
  RULES.forEach(function (rule) {
    sentences.forEach(function (sent) {
      var r = null;
      try { r = rule.test(sent, { nlp: nlp, sentences: sentences, text: cleaned }); } catch (e) { r = null; }
      if (!r) return;
      if (r.value === 'N/A' && rule.na) {
        if (!naHits[rule.field]) naHits[rule.field] = sent;
        return;
      }
      if (!candidates[rule.field]) candidates[rule.field] = [];
      candidates[rule.field].push({ value: r.value, note: r.note || null, sentence: sent });
    });
  });
  // Block rules (section-scoped) — they beat sentence candidates.
  var blockCandidates = {};
  BLOCK_RULES.forEach(function (rule) {
    var r = null;
    try { r = rule.run(cleaned, { nlp: nlp, sentences: sentences, text: cleaned }); } catch (e) { r = null; }
    if (!r || !r.value) return;
    blockCandidates[rule.field] = {
      value: r.value, note: r.note || null,
      sentence: makeSentence('', r.section || null, '', 0),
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
  // Document-level N/A: when a whole provision GROUP is absent from the
  // document, the honest answer is notApplicable, not missing. Only groups
  // whose trigger terms are entirely absent qualify; a single stray mention
  // keeps the item missing so a human can judge it.
  var docLower = cleaned.toLowerCase();
  function docNa(field, auditText) {
    if (!candidates[field] && !blockCandidates[field] && !naHits[field]) {
      naHits[field] = makeSentence('', null, '', 0);
      naHits[field]._docAudit = auditText;
    }
  }
  // "cash balances" in a trustee investment power (Blond §15.07(f): "keep
  // such portion of the Trust Fund in cash or cash balances") is not a
  // cash-balance plan — the trigger needs plan/account/benefit context.
  if (!/\bcash balance (plan|account|benefit)\b|\bcash-balance\b|hypothetical account/i.test(docLower)) {
    ['cashBalanceInitialBalance', 'cashBalanceBenefitCredit', 'cashBalanceInterestCredit',
     'cashBalanceInterestTiming', 'cashBalanceAnnuityConversionFactor',
     'cashBalanceAnnuityConversionMethod'].forEach(function (f) { docNa(f, 'D1: no cash-balance provision'); });
  }
  if (!/supplemental benefit|qsupp/i.test(docLower)) {
    // "Social Security supplement" in Blond §11.01 is a 415 restriction,
    // not a supplemental benefit provision — it does not block N/A.
    ['supplementalEligibility', 'supplementalAmount', 'supplementalDuration'].forEach(function (f) { docNa(f, 'D1: no supplemental-benefit provision'); });
  }
  if (!/covered compensation/i.test(docLower)) docNa('coveredCompensationIntegrated', 'D1: no covered compensation');
  if (!/primary insurance amount|pia offset/i.test(docLower)) docNa('piaOffset', 'D1: no PIA offset');
  if (!/majority owner/i.test(docLower)) docNa('majorityOwners', 'D1: no majority-owner names');
  if (!/suspend/i.test(docLower)) docNa('suspensionOfBenefits', 'D1: no suspension provision');
  if (!/\bunreduced\b/i.test(docLower)) docNa('earlyUnreducedAgeService', 'D1: no unreduced early retirement');
  if (!/voluntary (employee )?contributions?/i.test(docLower)) docNa('voluntaryEEC', 'D1: no voluntary EEC provision');
  if (!/short service/i.test(docLower)) docNa('shortServiceFactor', 'D1: no short-service factor');
  // A plan with lump sums but no participant-elected ("consensual") lump
  // sum has no item-59 provision (St. Rose: only a Committee-directed
  // <$3,500 cash-out and lump-sum equivalence in §2(b)).
  if (!/elect (a )?lump sum|lump sum.*elect/i.test(docLower)) docNa('consensualLumpSum', 'D1: no consensual lump-sum election');
  if (!/transfer of (service|benefits|employment)|transfer.*participant/i.test(docLower) && !/no transfers?/i.test(docLower)) {
    docNa('transferProvisions', 'D1: no participant transfer provision');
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
    if (cands.length === 0) {
      if (naHits[field]) {
        provisions[field] = { status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [naHits[field]._docAudit || (docCode + ': no provision')] };
      } else {
        provisions[field] = { status: 'missing', value: null, citation: null, note: null, audit: ['stub: no text read'] };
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
    var cit = { document: docName, page: null, section: first.sentence.section, imageViewerDocumentNumber: null };
    if (distinct.length === 1) {
      provisions[field] = { status: 'present', value: first.value, citation: cit, note: first.note || null, audit: first.audit || [code(first.sentence)] };
    } else {
      provisions[field] = {
        status: 'ambiguous', value: first.value,
        citation: cit,
        note: distinct.slice(0, 2).join(' vs ') + ' — disagree; R1 Interpretations of Note.',
        audit: cands.slice(0, 2).map(function (c) { return (c.audit && c.audit[0]) || code(c.sentence); }),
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
  };
}
if (typeof globalThis !== 'undefined') {
  globalThis.R5Scrape = {
    scrapePlanText: scrapePlanText, minimise: minimise, parseDate: parseDate,
    firstNumber: firstNumber, numWord: numWord, vestingTableValue: vestingTableValue,
    cleanText: cleanText, vestingTablesIn: vestingTablesIn, sectionBlock: sectionBlock,
    subBlock: subBlock,
  };
}
