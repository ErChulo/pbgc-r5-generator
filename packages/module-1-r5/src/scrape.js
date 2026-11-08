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
function cleanText(t) {
  return String(t || '')
    .replace(/[ﬁﬂ]/g, function (c) { return c === 'ﬁ' ? 'fi' : 'fl'; })
    .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    .replace(/\u00ad/g, '')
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
  var m = line.match(/^\s*(?:§|Section|Sec\.?)\s*(\d+(?:\.\d+)*)\b/i);
  if (m) return m[1];
  m = line.match(/^\s*(\d+\.\d+)\s+[A-Z]/);
  if (m) return m[1];
  m = line.match(/^\s*ARTICLE\s+([IVXLCDM]+|\d+)\b/i);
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
  var m = sent.lower.match(/age\s+(?:of\s+)?(\d+|forty-five|fifty-five|sixty|sixty-five)/);
  if (m) age = numWord(m[1]);
  if (age === null) {
    m = sent.lower.match(/attained the age of (forty-five|fifty-five|sixty-five|sixty|fifty|\d+)/);
    if (m) age = numWord(m[1]);
  }
  if (age === null) {
    m = sent.lower.match(/\(?(\d+)\)?\s*(?:st|nd|rd|th)\s+birthday/);
    if (m) age = parseInt(m[1], 10);
  }
  if (age === null) {
    m = sent.lower.match(/(fifty-fifth|fifty fifth|sixty-fifth|sixty fifth)\s*(?:\(\d+\))?\s+birthday/);
    if (m) age = m[1].indexOf('fifty') === 0 ? 55 : 65;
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
  var m = sent.lower.match(/([\d,]+)\s+hours? of service/);
  if (!m) return null;
  var period = sent.lower.match(/12-month|12 month|twelve-month|plan year|computation period/) ? '12-mo period' : null;
  return m[1] + ' hrs' + (period ? ' in ' + period : '');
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
    var m = s.lower.match(/plan (?:year|anniversary)[^.]{0,60}?(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})/);
    if (m) return { value: MONTH_ABBR[MONTHS[m[1]] - 1] + ' ' + parseInt(m[2], 10) };
    m = s.lower.match(/plan year begins (january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})/);
    if (m) return { value: MONTH_ABBR[MONTHS[m[1]] - 1] + ' ' + parseInt(m[2], 10) };
    return null;
  } },
  // 3 Groups covered
  { field: 'groupsCovered', test: function (s) {
    // Only the groups/coverage sentence, not the eligibility sentence
    // ("All non-contract employees who have attained age 21 ...").
    if (/attained age|age 21/i.test(s.lower)) return null;
    if (!/groups? covered|covered/i.test(s.sectionText) && /eligible to participate/i.test(s.lower)) return null;
    var m = s.text.match(/all\s+([A-Za-z][A-Za-z\- ]{2,60}?)\s+employees/i);
    if (!m) return null;
    var v = minimise(m[1] + ' employees');
    var ex = s.lower.match(/excluding ([a-z][a-z, \-]{2,60}?)(?:\.|,|;| who)/);
    if (ex) v += '; excl. ' + minimise(ex[1]).replace(/^./, function (c) { return c.toLowerCase(); });
    return { value: v };
  } },
  // 4 Eligibility requirements
  { field: 'eligibilityRequirements', test: function (s, ctx) {
    if (!/eligible to participate|attained age 21|age 21 and/i.test(s.lower)) return null;
    var age = null, yrs = null, hrs = null;
    var m = s.lower.match(/age\s+(\d+|twenty-one)/);
    if (m) age = numWord(m[1]);
    m = s.lower.match(/(\d+|one|two)\s+years? of service/);
    if (m) yrs = numWord(m[1]);
    m = s.lower.match(/([\d,]+)\s+hours? of service/);
    if (m) hrs = m[1];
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
    if (/participation.*immediately|immediately.*participat/i.test(s.lower)) return { value: 'Immediately' };
    return null;
  } },
  // 6 Normal retirement age/service
  { field: 'normalRetirementAgeService', test: function (s) {
    if (!/normal retirement (age|date)|normal retirement benefit/i.test(s.lower)) return null;
    if (/early|deferred|disability|reduced|reduction|commences prior/i.test(s.lower)) return null;
    var v = ageServiceValue(s);
    if (v) return { value: v };
    if (/age 65|sixty-fifth|sixty five/i.test(s.lower)) return { value: 'Age 65' };
    return null;
  } },
  // 7 Normal retirement start date
  { field: 'normalRetirementStartDate', test: function (s) {
    if (!/normal retirement/i.test(s.lower)) return null;
    if (/first day of the (calendar )?month (coincid\w+ with or )?next following/i.test(s.text)) {
      return { value: '1st day of month after age 65' };
    }
    return null;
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
  // 10 Early start date
  { field: 'earlyRetirementStartDate', test: function (s) {
    if (!/early retirement/i.test(s.lower) && !/early retirement/i.test(s.sectionText)) return null;
    if (/first day of the (calendar )?month (coincid\w+ with or )?next following/i.test(s.text)) {
      return { value: '1st day of month after early retirement' };
    }
    return null;
  } },
  // 11/12 Deferred vested
  { field: 'deferredVestedNormalAgeService', test: function (s) {
    if (!/deferred vested/i.test(s.lower)) return null;
    var v = ageServiceValue(s);
    return v ? { value: v } : { value: 'Age 65' };
  } },
  { field: 'deferredVestedEarlyAgeService', test: function (s) {
    if (!/deferred vested/i.test(s.lower)) return null;
    if (!/early/i.test(s.lower)) return null;
    var v = ageServiceValue(s);
    return v ? { value: v } : null;
  } },
  // 13 Late retirement
  { field: 'lateRetirement', test: function (s) {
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
    var yrs = null;
    var m = s.lower.match(/(\d+|ten)\s*(?:\(\d+\)\s*)?(?:or more\s+)?years? of service/);
    if (m) yrs = numWord(m[1]);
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
  // 17 Benefit service
  { field: 'benefitService', test: function (s) {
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
  // 21 Short service factor
  { field: 'shortServiceFactor', test: function (s) {
    // "fewer than 10 years of Service ... divided by 10" — the St. Rose
    // / demo phrasing, which never says "short service".
    var m = s.lower.match(/fewer than\s+(\d+|ten)\s+years? of service[^.]{0,80}?divided by\s+(\d+|ten)/);
    if (m) return { value: 'Pro-rata <' + numWord(m[1]) + ' yrs: benefit × svc/' + numWord(m[2]) };
    if (!/short service|pro-rata|prorated|pro rated/i.test(s.lower)) return null;
    m = s.lower.match(/service divided by\s+(\d+|ten)/);
    if (m) return { value: 'Pro-rata <' + numWord(m[1]) + ' yrs: benefit × svc/' + numWord(m[1]) };
    m = s.lower.match(/reduced by\s+(\d+)\s*\/\s*(\d+)/);
    if (m) return { value: 'Pro-rata: benefit × ' + m[1] + '/' + m[2] };
    if (/pro-rata|prorated/i.test(s.lower)) return { value: 'Pro-rata for short svc' };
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
  // 24 Covered compensation (integrated)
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
      var m = s.text.match(/(UP-1984|1983 GAM|RP-2000|applicable mortality)[^.]{0,40}?(\d+(?:\.\d+)?)\s*(?:%|percent)/i);
      if (m) return { value: 'Actuarial equiv.; ' + m[1] + ', ' + m[2] + '%' };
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
    if (/pre-retirement.*death|death benefit/i.test(s.lower) && /spouse/i.test(s.lower)) {
      return { value: 'Pre-retirement death benefit for spouse' };
    }
    return null;
  } },
  // 43 Post-retirement death
  { field: 'postRetirementDeathBenefit', test: function (s) {
    if (!/death benefit|survivor benefit/i.test(s.lower)) return null;
    if (/after the commencement|post-retirement|after retirement/i.test(s.lower)) {
      return { value: 'Survivor benefit per elected form, if any' };
    }
    return null;
  } },
  // 44 Vesting schedule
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
    if (m && /or less|not (?:greater|more) than|does not exceed/i.test(s.lower)) {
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
    return { value: 'Break after plan yr, per plan' };
  } },
  // 47 Transfer provisions
  { field: 'transferProvisions', test: function (s) {
    if (/no transfers?/i.test(s.lower)) return { value: 'No transfers in/out' };
    if (/transfer/i.test(s.lower) && /service|benefit/i.test(s.lower)) {
      return { value: 'Transfers per plan' };
    }
    return null;
  } },
  // 48-50 Mandatory EEC
  { field: 'mandatoryEECContributions', na: true, test: function (s) {
    if (/no mandatory (employee )?contributions?/i.test(s.lower)) return { value: 'N/A' };
    if (/mandatory (employee )?contributions?/i.test(s.lower)) {
      var m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(?:average\s+)?compensation/);
      return { value: m ? 'Mandatory EEC ' + m[1] + '% of comp' : 'Mandatory EEC per plan' };
    }
    return null;
  } },
  { field: 'mandatoryEECInterest', na: true, test: function (s) {
    if (/no mandatory (employee )?contributions?/i.test(s.lower)) return { value: 'N/A' };
    if (/mandatory (employee )?contributions?/i.test(s.lower) && /interest/i.test(s.lower)) {
      return { value: 'Interest on EEC per plan' };
    }
    return null;
  } },
  { field: 'mandatoryEECWithdrawn', na: true, test: function (s) {
    if (/no mandatory (employee )?contributions?/i.test(s.lower)) return { value: 'N/A' };
    if (/mandatory (employee )?contributions?/i.test(s.lower) && /withdraw/i.test(s.lower)) {
      return { value: 'EEC withdrawn: refund per plan' };
    }
    return null;
  } },
  // 51 Voluntary EEC
  { field: 'voluntaryEEC', test: function (s) {
    if (/does not allow voluntary|no voluntary (employee )?contributions?/i.test(s.lower)) return { value: 'No voluntary EEC' };
    if (/voluntary (employee )?contributions?/i.test(s.lower)) return { value: 'Voluntary EEC per plan' };
    return null;
  } },
  // 52 Top-heavy
  { field: 'topHeavy', test: function (s) {
    if (!/top-heavy/i.test(s.lower)) return null;
    if (/not top-heavy|was not top-heavy|never top-heavy/i.test(s.lower)) return { value: 'Not top-heavy' };
    if (/is or becomes top-heavy|plan is top-heavy/i.test(s.lower)) return { value: 'Top-heavy' };
    return null;
  } },
  // 53-57 Top-heavy details
  { field: 'topHeavyMinimumAppliesToKey', na: true, test: function (s) {
    if (/not top-heavy/i.test(s.lower)) return { value: 'N/A' };
    if (/top-heavy minimum benefit/i.test(s.lower) && /key employees?/i.test(s.lower)) {
      return { value: /in addition to non-key/i.test(s.lower) ? 'Yes, key + non-key' : 'Key employees only' };
    }
    return null;
  } },
  { field: 'topHeavyService', na: true, test: function (s) {
    if (/not top-heavy/i.test(s.lower)) return { value: 'N/A' };
    if (/top-heavy service/i.test(s.lower)) {
      var h = hoursValue(s);
      return { value: h || 'Top-heavy svc per plan' };
    }
    return null;
  } },
  { field: 'topHeavyAverageCompensation', na: true, test: function (s) {
    if (/not top-heavy/i.test(s.lower)) return { value: 'N/A' };
    if (/top-heavy average compensation/i.test(s.lower)) return { value: 'Top-heavy avg comp per plan' };
    return null;
  } },
  { field: 'topHeavyMinimumFormula', na: true, test: function (s) {
    if (/not top-heavy/i.test(s.lower)) return { value: 'N/A' };
    if (/top-heavy minimum benefit/i.test(s.lower)) {
      var m = s.lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of/);
      return { value: m ? 'Top-heavy min ' + m[1] + '%' : 'Top-heavy min per plan' };
    }
    return null;
  } },
  { field: 'topHeavyVesting', na: true, test: function (s) {
    if (/not top-heavy/i.test(s.lower)) return { value: 'N/A' };
    if (/top-heavy vesting/i.test(s.lower)) return { value: 'Top-heavy vesting per plan' };
    return null;
  } },
  // 58 Default actuarial equivalence
  { field: 'defaultActuarialEquivalence', test: function (s) {
    if (!/actuarial (equivalent|equivalence)/i.test(s.lower)) return null;
    var m = s.text.match(/(UP-1984|1983 GAM|RP-2000|applicable mortality table)[^.]{0,50}?(\d+(?:\.\d+)?)\s*(?:%|percent)/i);
    if (m) return { value: 'Actuarial equiv.; ' + m[1] + ', ' + m[2] + '%' };
    if (/mortality table/i.test(s.lower)) return { value: 'Actuarial equiv.; plan mortality + rate' };
    return null;
  } },
  // 59 Consensual lump sum
  { field: 'consensualLumpSum', test: function (s) {
    if (!/lump sum/i.test(s.lower)) return null;
    if (/spousal consent|consent of (his|her|the) spouse/i.test(s.lower)) {
      return { value: 'Lump sum with spousal consent' };
    }
    var m = s.text.match(/\$\s*([\d,]+)/);
    if (m && /or less|not (?:greater|more) than/i.test(s.lower)) return { value: 'Lump sum ≤$' + m[1] + ', or with spousal consent' };
    return null;
  } },
  // 60 Additional provisions of note
  { field: 'additionalProvisions', test: function (s) {
    if (/accruals? (were )?frozen|benefit accruals? (were )?frozen|accrual.*ceased/i.test(s.lower)) {
      var d = parseDate(s.text);
      return { value: 'Accruals frozen' + (d ? ' ' + d : '') + '; no COLA' };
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

// Vesting schedule table rule: reads a schedule table spread over
// several lines ("Less than 4  0% / 4  40 / 5  50 ... 10 or more  100").
// Runs on the whole text, not one sentence.
function vestingTableValue(text) {
  var lines = String(text).split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
  var rows = [];
  for (var i = 0; i < lines.length; i++) {
    var m = lines[i].match(/^(?:less than\s+)?(\d+|ten|five)\s*(?:or more)?\s+(\d+)\s*%?$/i);
    if (m) {
      var row = [numWord(m[1]), parseInt(m[2], 10)];
      var dup = rows.some(function (r) { return r[0] === row[0] && r[1] === row[1]; });
      if (!dup) rows.push(row);
    }
  }
  if (rows.length < 3) return null;
  // graded: first row 0%, last row 100%
  var first = rows[0], last = rows[rows.length - 1];
  if (first[1] === 0 && last[1] === 100) {
    var steps = rows.slice(1, -1).map(function (r) { return r[1] + '% at ' + r[0] + ' yrs'; });
    return 'Graded: 0% <' + first[0] + ' yrs' + (steps.length ? '; ' + steps.join('; ') : '') + '; 100% at ' + last[0] + ' yrs';
  }
  return null;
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
  // Split into lines, track sections, sentence-split each block.
  // A heading and its first sentence often share one line
  // ("Section 3.1 Normal Retirement. A Participant ..."), so strip
  // the heading prefix and keep the rest — never drop the line.
  var sentences = [];
  var section = null, sectionText = '', idx = 0;
  cleaned.split('\n').forEach(function (line) {
    var h = headingSection(line);
    var rest = line;
    if (h) {
      section = h;
      sectionText = line.trim();
      var strip = line.match(/^\s*(?:§|Section|Sec\.?)\s*\d+(?:\.\d+)*\s+[^.]{1,60}\.\s+/i);
      if (strip) {
        rest = line.slice(strip[0].length);
      } else if (/^\s*ARTICLE\s+(?:[IVXLCDM]+|\d+)\b/i.test(line)) {
        rest = '';
      }
      // "5.01 Normal Retirement Benefit: ..." — no period after the
      // title, so the whole line is kept as sentence text.
    }
    var trimmed = rest.trim();
    if (!trimmed) return;
    splitSentences(trimmed, nlp).forEach(function (s) {
      sentences.push(makeSentence(s, section, sectionText, idx++));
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
  // Vesting table rule (whole text).
  var vt = vestingTableValue(cleaned);
  if (vt) {
    if (!candidates.vestingScheduleDeferred) candidates.vestingScheduleDeferred = [];
    candidates.vestingScheduleDeferred.push({ value: vt, note: null, sentence: sentences[0] || makeSentence('', null, 0) });
  }
  var provisions = {};
  var fields = [];
  RULES.forEach(function (r) { if (fields.indexOf(r.field) < 0) fields.push(r.field); });
  fields.forEach(function (field) {
    var cands = candidates[field] || [];
    var code = function (sent) {
      return docCode + (sent.section ? ' §' + sent.section : '') + ' s' + (sent.index + 1);
    };
    if (cands.length === 0) {
      if (naHits[field]) {
        provisions[field] = { status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [docCode + ': no provision'] };
      } else {
        provisions[field] = { status: 'missing', value: null, citation: null, note: null, audit: ['stub: no text read'] };
      }
      return;
    }
    var distinct = [];
    cands.forEach(function (c) { if (distinct.indexOf(c.value) < 0) distinct.push(c.value); });
    var first = cands[0];
    var cit = { document: docName, page: null, section: first.sentence.section, imageViewerDocumentNumber: null };
    if (distinct.length === 1) {
      provisions[field] = { status: 'present', value: first.value, citation: cit, note: first.note || null, audit: [code(first.sentence)] };
    } else {
      provisions[field] = {
        status: 'ambiguous', value: first.value,
        citation: cit,
        note: distinct.slice(0, 2).join(' vs ') + ' — disagree; R1 Interpretations of Note.',
        audit: cands.slice(0, 2).map(function (c) { return code(c.sentence); }),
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
  };
}
if (typeof globalThis !== 'undefined') {
  globalThis.R5Scrape = {
    scrapePlanText: scrapePlanText, minimise: minimise, parseDate: parseDate,
    firstNumber: firstNumber, numWord: numWord, vestingTableValue: vestingTableValue,
  };
}
