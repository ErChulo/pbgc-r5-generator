// Document text extraction — plain JavaScript, no modules, no fetch,
// no libraries. Runs inside the single HTML file (file://) as well as
// in Node (tests). Exposes globalThis.R5Extract.
//
// What it does:
//   .docx — a .docx is a ZIP. readZip() parses the central directory and
//     inflates DEFLATE entries with the small RFC 1951 inflater below;
//     extractDocxText() reads word/document.xml and returns its
//     paragraphs (w:p / w:t), one per line, in document order (table
//     cells appear as their own lines, which is what the scraper wants).
//   .pdf  — a MINIMAL extractor for text-based PDFs: it finds content
//     streams, inflates FlateDecode streams, and reads Tj / TJ / ' / "
//     text operators, using Tm/Td positions to rebuild lines in READING
//     order (fragments are re-ordered by Tm y, then x, within each
//     content stream — stream order is column order, not reading order,
//     so a two-column table otherwise comes out as two separate columns;
//     see orderFragsByLine). It maps each content stream to its REAL
//     PDF page number from the page tree (/Pages /Kids order, then each
//     /Type /Page object's /Contents refs; see pdfPageMap) and joins
//     pages with a form-feed line, so the scraper can carry the page
//     onto each citation. Streams are found BY OBJECT (findPdfStreams),
//     never by scanning for the word "stream" — the old scan matched
//     "stream" inside "endstream" and duplicated text. When the page
//     tree is hidden in compressed object streams, pages are reported
//     unknown (pageNumbering: 'unknown', page null) and the text is
//     joined without form feeds, so no page number is ever inferred
//     as verified. .docx has no pages: page is null,
//     never fabricated.
//     literal strings (with PDF escapes and octal codes), hex strings
//     (UTF-16BE when the bytes look like it, else WinAnsi/latin-1),
//     and WinAnsi byte mapping. It does NOT do OCR: a scanned image-only
//     PDF has no text layer and returns (nearly) no text — that is
//     reported, not hidden. It does not handle encrypted PDFs, PDFs
//     with only embedded-font glyph codes and no readable strings,
//     or text hidden behind ToUnicode maps it cannot read (no
//     ToUnicode CMaps are parsed; literal strings are read as WinAnsi).
//     pdf.js was evaluated and NOT vendored: its legacy build is
//     ~1 MB minified plus a ~1 MB worker, which would triple the
//     single file, and its worker cannot run from file:// without a
//     Blob-worker hack. The minimal extractor already handles the
//     common case — including the user's two scanned-with-OCR-layer
//     sample PDFs — at ~15 KB. See docs/EXTRACTION.md.
//
// Usage (browser / Node):
//   R5Extract.extractFile(bytes, "plan.docx")
//     -> { kind:"docx", text, pages:null, chars, error:null }
//   R5Extract.extractFile(bytes, "plan.pdf")
//     -> { kind:"pdf", text, pages, chars, error:null }
//   On failure: { kind, text:"", error:"plain-language reason" }
//   Never throws for bad input; it returns an error string instead.

/* ---------------- DEFLATE inflater (RFC 1951, raw deflate) ---------------- */
function Inflater(data) {
  this.data = data; this.pos = 0; this.bitBuf = 0; this.bitLen = 0;
}
Inflater.prototype.bits = function (n) {
  while (this.bitLen < n) {
    if (this.pos >= this.data.length) throw new Error("inflate: unexpected end of data");
    this.bitBuf |= this.data[this.pos++] << this.bitLen;
    this.bitLen += 8;
  }
  var v = this.bitBuf & ((1 << n) - 1);
  this.bitBuf >>>= n; this.bitLen -= n;
  return v;
};
Inflater.prototype.alignByte = function () { this.bitBuf = 0; this.bitLen = 0; };

function buildHuffman(lengths) {
  // Canonical Huffman table from code lengths. Returns {counts, symbols}
  // plus a decode function via (counts, symbols) lookup.
  var max = 0, i, counts = [], symbols = [], offs = [];
  for (i = 0; i < lengths.length; i++) if (lengths[i] > max) max = lengths[i];
  for (i = 0; i <= max; i++) counts[i] = 0;
  for (i = 0; i < lengths.length; i++) counts[lengths[i]]++;
  counts[0] = 0;
  offs[1] = 0;
  for (i = 1; i <= max; i++) offs[i + 1] = offs[i] + counts[i];
  for (i = 0; i < lengths.length; i++) {
    if (lengths[i]) symbols[offs[lengths[i]]++] = i;
  }
  return { counts: counts, symbols: symbols, max: max };
}
function huffDecode(inf, table) {
  var code = 0, first = 0, index = 0, len = 1;
  for (; len <= table.max; len++) {
    code |= inf.bits(1);
    var count = table.counts[len] || 0;
    if (code - first < count) return table.symbols[index + (code - first)];
    index += count; first += count; first <<= 1; code <<= 1;
  }
  throw new Error("inflate: bad Huffman code");
}
var LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
var LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
var DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
var DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
var CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

function inflateBlock(inf, out, litTable, distTable) {
  for (;;) {
    var sym = huffDecode(inf, litTable);
    if (sym === 256) return;
    if (sym < 256) { out.push(sym); continue; }
    sym -= 257;
    if (sym >= 29) throw new Error("inflate: bad length symbol");
    var len = LEN_BASE[sym] + inf.bits(LEN_EXTRA[sym]);
    var dsym = huffDecode(inf, distTable);
    if (dsym >= 30) throw new Error("inflate: bad distance symbol");
    var dist = DIST_BASE[dsym] + inf.bits(DIST_EXTRA[dsym]);
    if (dist > out.length) throw new Error("inflate: distance too far back");
    for (var i = 0; i < len; i++) out.push(out[out.length - dist]);
  }
}

function inflate(data) {
  // data: Uint8Array of raw DEFLATE data. Returns Uint8Array.
  var inf = new Inflater(data), out = [], bfinal, btype, i;
  do {
    bfinal = inf.bits(1); btype = inf.bits(2);
    if (btype === 0) {
      inf.alignByte();
      if (inf.pos + 4 > data.length) throw new Error("inflate: truncated stored block");
      var len = data[inf.pos] | (data[inf.pos + 1] << 8);
      inf.pos += 4;
      for (i = 0; i < len; i++) out.push(data[inf.pos++]);
    } else if (btype === 1) {
      var litLen = [], distLen = [];
      for (i = 0; i < 288; i++) litLen.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8);
      for (i = 0; i < 30; i++) distLen.push(5);
      inflateBlock(inf, out, buildHuffman(litLen), buildHuffman(distLen));
    } else if (btype === 2) {
      var hlit = inf.bits(5) + 257, hdist = inf.bits(5) + 1, hclen = inf.bits(4) + 4;
      var clLen = new Array(19).fill(0);
      for (i = 0; i < hclen; i++) clLen[CL_ORDER[i]] = inf.bits(3);
      var clTable = buildHuffman(clLen);
      var lengths = [];
      while (lengths.length < hlit + hdist) {
        var s = huffDecode(inf, clTable);
        if (s < 16) lengths.push(s);
        else if (s === 16) {
          var prev = lengths[lengths.length - 1], rep = 3 + inf.bits(2);
          for (i = 0; i < rep; i++) lengths.push(prev);
        } else if (s === 17) {
          var rep17 = 3 + inf.bits(3);
          for (i = 0; i < rep17; i++) lengths.push(0);
        } else if (s === 18) {
          var rep18 = 11 + inf.bits(7);
          for (i = 0; i < rep18; i++) lengths.push(0);
        } else throw new Error("inflate: bad code-length symbol");
      }
      inflateBlock(inf, out, buildHuffman(lengths.slice(0, hlit)), buildHuffman(lengths.slice(hlit)));
    } else throw new Error("inflate: bad block type");
  } while (!bfinal);
  return new Uint8Array(out);
}

// zlib wrapper: 2-byte header + raw deflate + 4-byte Adler-32.
// The header is NOT always 0x78: CMF 0x68 (32K window) is common in
// scanned/OCR PDFs (e.g. 0x68 0xDE). Accept any CMF whose low nibble
// is 8 (CM = deflate) and whose 16-bit value is a multiple of 31.
// Otherwise treat the data as raw deflate.
function inflateZlib(data) {
  if (data.length >= 2 && (data[0] & 0x0f) === 8 && ((data[0] * 256 + data[1]) % 31 === 0)) {
    return inflate(data.subarray(2, data.length - 4));
  }
  return inflate(data);
}

/* ---------------- ZIP reader (for .docx) ---------------- */
function u16le(b, o) { return b[o] | (b[o + 1] << 8); }
function u32le(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

function readZip(bytes) {
  // Returns { name: Uint8Array } for every entry, or throws.
  var end = -1;
  for (var i = bytes.length - 22; i >= 0 && i >= bytes.length - 65557; i--) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) { end = i; break; }
  }
  if (end < 0) throw new Error("zip: end of central directory not found (not a ZIP file?)");
  var total = u16le(bytes, end + 10), cdOff = u32le(bytes, end + 16);
  var out = {}, p = cdOff, n;
  for (n = 0; n < total; n++) {
    if (u32le(bytes, p) !== 0x02014b50) throw new Error("zip: bad central directory entry");
    var method = u16le(bytes, p + 10), csize = u32le(bytes, p + 20),
        nameLen = u16le(bytes, p + 28), extraLen = u16le(bytes, p + 30),
        commentLen = u16le(bytes, p + 32), lhOff = u32le(bytes, p + 42);
    var name = new TextDecoder("utf-8").decode(bytes.subarray(p + 46, p + 46 + nameLen));
    // local header: sig(4) ver(2) flags(2) method(2) time(2) date(2) crc(4) csize(4) usize(4) nlen(2) elen(2)
    if (u32le(bytes, lhOff) !== 0x04034b50) throw new Error("zip: bad local file header for " + name);
    var lhName = u16le(bytes, lhOff + 26), lhExtra = u16le(bytes, lhOff + 28);
    var start = lhOff + 30 + lhName + lhExtra;
    var raw = bytes.subarray(start, start + csize);
    var data;
    if (method === 0) data = raw;
    else if (method === 8) data = inflate(raw);
    else throw new Error("zip: unsupported compression method " + method + " for " + name);
    out[name] = data;
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** XML-illegal characters (v0.11.4-rc.4, R1): plan documents can
 * carry invisible C0 controls — PDF fonts without a ToUnicode map
 * often give such codes — and raw U+FFFE/U+FFFF. Written into a
 * .docx they make word/document.xml not well-formed, so Word refuses
 * the file. Vertical tab and form feed become a space (they separate
 * words); other C0 controls (except tab, LF, CR) and U+FFFE/U+FFFF
 * are removed. This runs on extracted content text only: the
 * structural form-feed page joiner is added after it, in extractPdf,
 * so page breaks survive. */
function stripXmlIllegalChars(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/[\u000B\u000C]/g, ' ')
    .replace(/[\u0000-\u0008\u000E-\u001F\uFFFE\uFFFF]/g, '');
}

/* ---------------- .docx text ---------------- */
function decodeXmlText(xml) {
  // Paragraphs in document order; table cells appear as their own lines.
  var lines = [], re = /<w:p[\s>][\s\S]*?<\/w:p>/g, m, pm;
  while ((m = re.exec(xml)) !== null) {
    var p = m[0], parts = [], tm;
    var tre = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g;
    while ((tm = tre.exec(p)) !== null) {
      if (tm[1] !== undefined) parts.push(tm[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
      else if (tm[0].indexOf("w:tab") >= 0) parts.push("\t");
      else parts.push("\n");
    }
    lines.push(parts.join(""));
  }
  return lines.join("\n");
}

function extractDocx(bytes) {
  try {
    var entries = readZip(bytes);
    var xml = entries["word/document.xml"];
    if (!xml) return { kind: "docx", text: "", pages: null, chars: 0, error: "No word/document.xml in this .docx — is it a Word document?" };
    var text = decodeXmlText(new TextDecoder("utf-8").decode(xml));
    // Trim trailing blank lines, keep the rest as-is for the scraper.
    text = stripXmlIllegalChars(text.replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, ""));
    return { kind: "docx", text: text, pages: null, chars: text.length, error: null, entries: Object.keys(entries) };
  } catch (e) {
    return { kind: "docx", text: "", pages: null, chars: 0, error: "Could not read this .docx: " + (e && e.message ? e.message : String(e)) };
  }
}

/* ---------------- minimal PDF text ---------------- */
var WINANSI_80_9F = {
  0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡",
  0x88: "ˆ", 0x89: "‰", 0x8a: "Š", 0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž",
  0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—",
  0x98: "˜", 0x99: "™", 0x9a: "š", 0x9b: "›", 0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ"
};
function winAnsiChar(b) {
  if (b < 0x80) return String.fromCharCode(b);
  if (WINANSI_80_9F[b]) return WINANSI_80_9F[b];
  if (b >= 0xa0) return String.fromCharCode(b);
  return "";
}
// Parse one PDF literal string starting at s[i] === '('. Returns {text, next}.
function parseLiteral(s, i) {
  var out = "", j = i + 1, depth = 1;
  while (j < s.length && depth > 0) {
    var ch = s[j];
    if (ch === "\\") {
      var nx = s[j + 1];
      if (nx === "n") { out += "\n"; j += 2; }
      else if (nx === "r") { out += "\r"; j += 2; }
      else if (nx === "t") { out += "\t"; j += 2; }
      else if (nx === "b") { out += "\b"; j += 2; }
      else if (nx === "f") { out += "\f"; j += 2; }
      else if (nx === "(" || nx === ")" || nx === "\\") { out += nx; j += 2; }
      else if (nx === "\n") { j += 2; } // line continuation
      else if (nx === "\r") { j += (s[j + 2] === "\n") ? 3 : 2; }
      else if (nx >= "0" && nx <= "7") {
        var oct = "", k = 0;
        while (k < 3 && j + 1 + k < s.length && s[j + 1 + k] >= "0" && s[j + 1 + k] <= "7") { oct += s[j + 1 + k]; k++; }
        out += winAnsiChar(parseInt(oct, 8) & 0xff); j += 1 + k;
      } else { out += nx; j += 2; }
    } else if (ch === "(") { depth++; out += ch; j++; }
    else if (ch === ")") { depth--; if (depth > 0) out += ch; j++; }
    else { out += ch; j++; }
  }
  return { text: out, next: j };
}
// Parse one PDF hex string starting at s[i] === '<' (not '<<'). Returns {text, next}.
function parseHex(s, i) {
  var j = i + 1, hex = "";
  while (j < s.length && s[j] !== ">") { if (!/\s/.test(s[j])) hex += s[j]; j++; }
  if (hex.length % 2) hex += "0";
  var bytes = [];
  for (var k = 0; k < hex.length; k += 2) bytes.push(parseInt(hex.substr(k, 2), 16));
  var out = "";
  // UTF-16BE when it looks like it: even length, many 0x00 high bytes.
  var zeros = 0;
  for (k = 0; k + 1 < bytes.length; k += 2) if (bytes[k] === 0) zeros++;
  if (bytes.length >= 2 && bytes.length % 2 === 0 && zeros >= bytes.length / 4) {
    if (bytes[0] === 0xfe && bytes[1] === 0xff) bytes = bytes.slice(2);
    for (k = 0; k + 1 < bytes.length; k += 2) out += String.fromCharCode((bytes[k] << 8) | bytes[k + 1]);
  } else {
    for (k = 0; k < bytes.length; k++) out += winAnsiChar(bytes[k]);
  }
  return { text: out, next: j + 1 };
}
// Extract the strings (with their Tm x/y) from one decoded content stream.
function parseContentStream(s) {
  var frags = [], i = 0, x = 0, y = 0, inText = false, fontSize = 12;
  // Estimated width of shown text, in points: the text position advances
  // by the string's width after each Tj/TJ, and a following Td is relative
  // to that advanced position — not to the last Tm. Without advancing,
  // a Td-placed word (OCR layers use Td for a small kerning nudge, e.g.
  // "-30.273 -0.91 Td") lands ~30pt left of where it belongs and an
  // x-sort then swaps it with the previous word ("derived Employer from").
  // Td operands are unscaled text-space (glyph) units: 1 em = 1000, so
  // the device displacement is tx * fontSize / 1000.
  function estWidth(t) { return t.length * 0.5 * fontSize; }
  // Tokenise loosely: strings, arrays, numbers, names, operators.
  while (i < s.length) {
    var ch = s[i];
    if (ch === "%") { var nl = s.indexOf("\n", i); i = nl < 0 ? s.length : nl + 1; continue; }
    if (ch === "B" && s.substr(i, 2) === "BT") { inText = true; i += 2; continue; }
    if (ch === "E" && s.substr(i, 2) === "ET") { inText = false; i += 2; continue; }
    if (!inText) { i++; continue; }
    if (ch === "(") {
      var lit = parseLiteral(s, i); i = lit.next;
      // The operator follows: Tj, ', or " — look ahead.
      var rest = s.slice(i, i + 12);
      var op = /^\s*(Tj|'|")/.exec(rest);
      if (op) { frags.push({ text: lit.text, x: x, y: y, nl: op[1] !== "Tj" }); x += estWidth(lit.text); i += op[0].length; }
      continue;
    }
    if (ch === "<" && s[i + 1] !== "<") {
      var hx = parseHex(s, i); i = hx.next;
      var rest2 = s.slice(i, i + 12);
      var op2 = /^\s*(Tj|'|")/.exec(rest2);
      if (op2) { frags.push({ text: hx.text, x: x, y: y, nl: op2[1] !== "Tj" }); x += estWidth(hx.text); i += op2[0].length; }
      continue;
    }
    if (ch === "[") {
      // TJ array: collect strings until ']'.
      var depth = 1, j = i + 1, parts = [];
      while (j < s.length && depth > 0) {
        if (s[j] === "[") depth++;
        else if (s[j] === "]") { depth--; if (depth === 0) break; }
        else if (s[j] === "(") { var l2 = parseLiteral(s, j); parts.push(l2.text); j = l2.next; continue; }
        else if (s[j] === "<" && s[j + 1] !== "<") { var h2 = parseHex(s, j); parts.push(h2.text); j = h2.next; continue; }
        j++;
      }
      i = j + 1; // past the closing ']'
      var after = s.slice(i, i + 12);
      if (/^\s*TJ/.test(after)) { frags.push({ text: parts.join(""), x: x, y: y, nl: false }); x += estWidth(parts.join("")); i += after.match(/^\s*TJ/)[0].length; }
      continue;
    }
    // Tm: six numbers then Tm — track the text position.
    var tm = /^([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)\s+Tm/.exec(s.slice(i, i + 120));
    if (tm) { x = parseFloat(tm[5]); y = parseFloat(tm[6]); fontSize = parseFloat(tm[4]) || fontSize; i += tm[0].length; continue; }
    // Td / TD: relative move, in glyph-space units (see estWidth note).
    var td = /^([\d.+-]+)\s+([\d.+-]+)\s+T[ dD]/.exec(s.slice(i, i + 60));
    if (td) { x += parseFloat(td[1]) * fontSize / 1000; y += parseFloat(td[2]) * fontSize / 1000; i += td[0].length; continue; }
    i++;
  }
  return frags;
}

// Re-order fragments into reading order: a PDF content stream draws
// text in stream order, which is NOT reading order — an OCR layer draws
// a table's left column first, then its right column, so the raw
// fragment order for a two-column table is "all years, then all
// percentages" (Blond §5.01, St. Rose §5.4). Group fragments into
// visual lines by their Tm y (tolerance 4pt: line spacing is ~12pt,
// superscript offsets ~3pt), sort lines top-to-bottom (PDF y grows
// upward), and sort fragments within a line left-to-right (x).
// Returns an array of lines; each line is an array of fragments.
// Fragments with no usable position keep their stream order (stable
// sort by original index).
function orderFragsByLine(frags) {
  var idx = frags.map(function (f, i) { return { f: f, i: i }; });
  idx.sort(function (a, b) { return (b.f.y - a.f.y) || (a.f.x - b.f.x) || (a.i - b.i); });
  var lines = [], cur = null;
  idx.forEach(function (it) {
    if (!cur || Math.abs(it.f.y - cur.y) > 4) { cur = { y: it.f.y, frags: [] }; lines.push(cur); }
    cur.frags.push(it.f);
  });
  lines.forEach(function (l) { l.frags.sort(function (a, b) { return (a.x - b.x) || 0; }); });
  return lines.map(function (l) { return l.frags; });
}

/* ---------------- PDF page mapping (real page numbers) ---------------- */
// A citation needs a REAL page number, never a fabricated one. The page
// tree gives it: each /Type /Page object lists its /Contents stream(s),
// so a content stream's enclosing object number maps to a page number
// (1-based, in page-object order). When the page tree is hidden in
// compressed object streams (Blonder Tongue), no /Type /Page is visible
// in the raw bytes and the map cannot be built — then pages are numbered
// in content-stream order (the same estimate the old `pages` fallback
// used) and the result says so (`pageNumbering: 'stream-order'`), so a
// consumer can tell a real page number from an estimated one.
function pdfObjectStarts(latin) {
  var starts = [], re = /(\d+)\s+0\s+obj\b/g, m;
  while ((m = re.exec(latin)) !== null) starts.push({ num: parseInt(m[1], 10), index: m.index });
  return starts;
}
function enclosingObj(starts, pos) {
  var found = null;
  for (var i = 0; i < starts.length; i++) { if (starts[i].index < pos) found = starts[i]; else break; }
  return found ? found.num : null;
}
/* ---------------- PDF page mapping (real page numbers) ---------------- */
// A citation needs a REAL page number, never a fabricated one. The page
// tree gives it: the /Pages node lists its /Kids in order, each /Type
// /Page leaf lists its /Contents stream(s), so a content stream's
// enclosing object number maps to a page number (1-based, in
// /Kids order — the tree order is authoritative, NOT the order the
// page objects happen to appear in the file). When the tree cannot be
// walked (e.g. it is hidden in compressed object streams), the old
// file-order scan is kept as a labelled fallback. When even that finds
// no page objects AND the file uses compressed object streams
// (/ObjStm) or xref streams (/XRef), no page number is reliable at
// all: extractPdf then reports pageNumbering 'unknown' with page null
// (see below), never an inferred number presented as verified.
function pdfObjectBodies(latin) {
  var starts = pdfObjectStarts(latin);
  var bodies = {};
  for (var i = 0; i < starts.length; i++) {
    var end = latin.indexOf('endobj', starts[i].index);
    var next = i + 1 < starts.length ? starts[i + 1].index : latin.length;
    var stop = end >= 0 && end < next ? end : next;
    if (bodies[starts[i].num] === undefined) bodies[starts[i].num] = latin.slice(starts[i].index, stop);
  }
  return bodies;
}
function pdfPageMap(latin) {
  var bodies = pdfObjectBodies(latin);
  function refsIn(s) {
    var out = [], m, re = /(\d+)\s+0\s+R/g;
    while ((m = re.exec(s)) !== null) out.push(parseInt(m[1], 10));
    return out;
  }
  // Resolve a /Contents or /Kids value to the stream / page object
  // numbers it names. The value is a direct array "[4 0 R 5 0 R]", a
  // direct stream ref "4 0 R", or an indirect ref "6 0 R" to an object
  // that is itself an array of refs — the last case is the one v0.9.0
  // missed: it mapped the array object itself as if it were a stream,
  // so a valid one-page PDF with two text streams came back as two
  // pages, stream-order, unverified (v0.10.0, defect 5). Generation
  // numbers other than 0 are not expected in these files; the
  // regexes here take only "0 R".
  function resolveRefs(value) {
    if (!value) return [];
    if (/^\s*\[/.test(value)) return refsIn(value);
    var single = /(\d+)\s+0\s+R/.exec(value);
    if (!single) return [];
    var num = parseInt(single[1], 10);
    var body = bodies[num];
    if (!body) return [num];
    // The object body starts "N 0 obj" — the value follows the header.
    var after = body.replace(/^\s*\d+\s+0\s+obj\s*/, '');
    if (/^\[/.test(after)) return refsIn(after);
    return [num];
  }
  function contentsRefs(body) {
    var cm = /\/Contents\s*(\[[^\]]*\]|\d+\s+0\s+R)/.exec(body);
    if (!cm) return [];
    return resolveRefs(cm[1]);
  }
  function kidsRefs(body) {
    var km = /\/Kids\s*(\[[^\]]*\]|\d+\s+0\s+R)/.exec(body);
    if (!km) return [];
    return resolveRefs(km[1]);
  }
  // The /Pages node: the one the Catalog points at, else any /Type /Pages.
  var pagesRef = null, num;
  for (num in bodies) {
    if (/\/Type\s*\/Catalog/.test(bodies[num])) {
      var r = /\/Pages\s+(\d+)\s+0\s+R/.exec(bodies[num]);
      if (r) pagesRef = parseInt(r[1], 10);
    }
  }
  if (pagesRef === null) {
    for (num in bodies) {
      if (/\/Type\s*\/Pages(?![A-Za-z])/.test(bodies[num])) { pagesRef = parseInt(num, 10); break; }
    }
  }
  if (pagesRef !== null) {
    var pageOfObj = {}, pageCount = 0, seen = {};
    (function walk(ref, inheritedContents) {
      if (seen[ref]) return; seen[ref] = true;
      var body = bodies[ref];
      if (!body) return;
      if (/\/Type\s*\/Page(?![A-Za-z])/.test(body)) {
        pageCount++;
        // /Contents is inheritable (PDF 1.7, Table 3.25): a page with
        // none of its own uses the nearest ancestor /Pages node's.
        var refs = contentsRefs(body);
        if (!refs.length) refs = inheritedContents || [];
        refs.forEach(function (c) { pageOfObj[c] = pageCount; });
        return;
      }
      if (/\/Type\s*\/Pages(?![A-Za-z])/.test(body)) {
        // This node's own /Contents, if any, is what its pages
        // inherit when they have none of their own.
        var own = contentsRefs(body);
        var inherited = own.length ? own : (inheritedContents || []);
        kidsRefs(body).forEach(function (k) { walk(k, inherited); });
      }
    })(pagesRef, []);
    if (pageCount) return { pageOfObj: pageOfObj, pageCount: pageCount, via: 'tree' };
  }
  // Fallback: /Type /Page objects in file order (the v0.8.0 behavior).
  // Kept only so a file whose tree is unreachable still maps when its
  // page objects ARE visible; the result is labelled 'scan', never
  // presented as tree-verified.
  var starts = pdfObjectStarts(latin);
  var pageOfObj2 = {}, pageCount2 = 0;
  var re = /\/Type\s*\/Page(?![A-Za-z])/g, m;
  while ((m = re.exec(latin)) !== null) {
    var objNum = enclosingObj(starts, m.index);
    if (objNum === null) return null;
    pageCount2++;
    // /Contents can sit before /Type in the dict (St. Rose writes
    // "/Contents 6 0 R ... /Type/Page"), so search the whole enclosing
    // object body, from its "N 0 obj" to its "endobj".
    var objStart = null;
    for (var i = 0; i < starts.length; i++) { if (starts[i].num === objNum && starts[i].index < m.index) objStart = starts[i].index; }
    if (objStart === null) return null;
    var endObj = latin.indexOf('endobj', m.index);
    if (endObj < 0 || endObj - objStart > 20000) return null;
    var body = latin.slice(objStart, endObj);
    // A page with no /Contents is a blank page: it still counts as a
    // page, but maps no stream. Failing the whole map here used to
    // lose every other page's numbering with it (v0.10.0, defect 5).
    // /Contents is resolved the same way as in the tree walk above,
    // so an indirect array maps its streams, not the array object.
    contentsRefs(body).forEach(function (c) { pageOfObj2[c] = pageCount2; });
  }
  if (!pageCount2) return null;
  return { pageOfObj: pageOfObj2, pageCount: pageCount2, via: 'scan' };
}

/* Find every stream in the file, BY OBJECT — never by scanning the
   whole file for the word "stream" (v0.9.0, P0-4 root fix).
 *
 * The old scan (`/stream\r?\n/g` over the raw bytes) matched the
 * "stream" inside "endstream": after each real stream it found a
 * phantom stream starting at that "endstream" line, whose bytes ran
 * to the NEXT stream's "endstream" — so the next stream's text was
 * parsed twice (duplicated text), and, when the page map was missing,
 * the phantom counted as an extra page (a valid one-page PDF with
 * two text streams came back as three pages). It could also match
 * "stream" inside binary data.
 *
 * Here each `N 0 obj ... endobj` body is searched on its own, and
 * the stream keyword follows the dict's closing ">>" (only whitespace
 * between them) and is followed by LF, CRLF or CR. The bytes are sliced
 * by the dict's /Length when it is a direct number — an indirect
 * `/Length N 0 R` is NOT trusted as a length (N would be the object
 * number) and falls back to the endstream search. The endstream
 * search likewise requires a line break before "endstream" and a
 * non-letter after it. Each stream is returned once, with its
 * enclosing object number and its dict, in file order. Object
 * streams, xref streams and image XObjects are never content
 * streams and are flagged so the caller can skip them. */
function findPdfStreams(latin, bytes) {
  var starts = pdfObjectStarts(latin);
  var out = [], seen = {};
  for (var i = 0; i < starts.length; i++) {
    var objStart = starts[i].index;
    var endObj = latin.indexOf('endobj', objStart);
    var nextStart = i + 1 < starts.length ? starts[i + 1].index : latin.length;
    var objEnd = endObj >= 0 && endObj < nextStart ? endObj : nextStart;
    var body = latin.slice(objStart, objEnd);
    // The stream keyword follows the dict's closing ">>", with only
    // whitespace between them, and is followed by LF, CRLF or CR.
    // Real files put it right after ">>" (".../W[1 2 1]>>stream\r\n")
    // with no line break before it, so requiring a line break before
    // "stream" misses every stream in them. Anchoring on ">>" still
    // excludes "endstream" (no ">>" before it) and any "stream"
    // inside binary data (the dict close comes first).
    var sm = />>\s*stream(\r\n|\n|\r)/.exec(body);
    if (!sm) continue;
    var dataStart = objStart + sm.index + sm[0].length;
    var dictPart = body.slice(0, sm.index);
    // /Length as a direct number only: "/Length 12 0 R" is an indirect
    // reference, and 12 would be the object number, not a byte count.
    var lm = /\/Length\s+(\d+)(?!\s+0\s+R)/.exec(dictPart);
    var raw;
    if (lm) {
      var len = parseInt(lm[1], 10);
      raw = bytes.subarray(dataStart, Math.min(dataStart + len, bytes.length));
    } else {
      var tail = latin.slice(dataStart, objEnd);
      var em = /(?:^|[\r\n])endstream(?![A-Za-z])/.exec(tail);
      var dataEnd = em ? dataStart + em.index : objEnd;
      raw = bytes.subarray(dataStart, dataEnd);
    }
    // Trim trailing CR/LF that belongs to the stream delimiter.
    while (raw.length && (raw[raw.length - 1] === 0x0a || raw[raw.length - 1] === 0x0d)) raw = raw.subarray(0, raw.length - 1);
    var key = starts[i].num + ':' + dataStart;
    if (seen[key]) continue;
    seen[key] = true;
    out.push({ obj: starts[i].num, raw: raw, dict: dictPart });
  }
  return out;
}

function extractPdf(bytes) {
  try {
    var latin = "";
    // latin-1 view of the whole file (binary-safe: byte -> same code point).
    var chunk = 8192, out = [];
    for (var o = 0; o < bytes.length; o += chunk) {
      out.push(String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, o, o + chunk)));
    }
    latin = out.join("");
    var pageMap = pdfPageMap(latin);
    var pages = pageMap ? pageMap.pageCount : (latin.match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length;
    // A file that hides objects in compressed object streams (/ObjStm)
    // or xref streams (/XRef) can hide its page tree entirely: no
    // /Type /Page is visible, so no page number can be verified. Such
    // a file reports pageNumbering 'unknown' below — never an inferred
    // sequential number presented as a real page.
    var compressedStructure = /\/Type\s*\/(ObjStm|XRef)/.test(latin);
    // Per-stream decoded lines, kept with their enclosing object number
    // so pages can be assigned AFTER all streams are read: object
    // numbering only when every text stream maps to a page, else
    // stream-order numbering for all of them (never a mix). Streams
    // are found by object (findPdfStreams), never by scanning for the
    // word "stream" — see P0-4.
    var streamTexts = [], streamsWithText = 0;
    var foundStreams = findPdfStreams(latin, bytes);
    foundStreams.forEach(function (fs) {
      // Object streams, xref streams and image XObjects never hold
      // page text; skip them instead of parsing binary as text.
      if (/\/Type\s*\/(ObjStm|XRef)/.test(fs.dict) || /\/Subtype\s*\/Image/.test(fs.dict)) return;
      var raw = fs.raw;
      var decoded = null;
      try { decoded = inflateZlib(raw); }
      catch (e) { decoded = raw; } // uncompressed stream (or image data — parseContentStream finds no text in it)
      // Only bother parsing streams that look like content (BT / Tj present).
      var s = "";
      var c2 = 8192, parts2 = [];
      for (var o2 = 0; o2 < decoded.length; o2 += c2) parts2.push(String.fromCharCode.apply(null, Array.prototype.slice.call(decoded, o2, o2 + c2)));
      s = parts2.join("");
      if (s.indexOf("BT") < 0 && s.indexOf("Tj") < 0 && s.indexOf("TJ") < 0) return;
      var frags = parseContentStream(s);
      if (!frags.length) return;
      // Drop fragments that are mostly control bytes: they come from
      // binary (font/image) streams that happen to contain "(...)" or
      // "BT", not from real text. A real text fragment is mostly
      // printable characters.
      frags = frags.filter(function (f) {
        var printable = 0;
        for (var c = 0; c < f.text.length; c++) { var ch = f.text.charCodeAt(c); if (ch >= 0x20 || ch === 0x09 || ch === 0x0a) printable++; }
        return f.text.length > 0 && printable * 2 >= f.text.length;
      });
      if (!frags.length) return;
      streamsWithText++;
      // Reading order, not stream order (see orderFragsByLine): each
      // visual line becomes one text line, so table rows come out as
      // "Less than 4  0%" instead of two separate columns.
      var lines = orderFragsByLine(frags);
      var streamLines = [];
      lines.forEach(function (line) {
        var parts = [];
        line.forEach(function (f) {
          if (parts.length && f.text && !/^\s/.test(f.text) && !/\s$/.test(parts[parts.length - 1])) parts.push(" ");
          parts.push(f.text);
        });
        streamLines.push(parts.join(""));
      });
      streamTexts.push({ obj: fs.obj, lines: streamLines });
    });
    // Assign pages. Object numbering when the page TREE covers every
    // text stream; otherwise stream-order numbering (1, 2, 3, … in file
    // order). When the page map is missing AND the file uses compressed
    // object streams, no page number is reliable: every page is
    // 'unknown' (page null) and the result says so, so a reviewer must
    // verify the page by hand instead of trusting an inferred number.
    // The file-order scan fallback (pdfPageMap via 'scan') is NOT
    // object numbering: it maps streams to pages in file order, which
    // is an estimate, so it gets its own value, 'scan', and verified
    // false — never presented as a verified page number (v0.10.0,
    // defect 5). Only the tree verifies a number.
    var mapped = !!pageMap && streamTexts.every(function (st) { return st.obj !== null && pageMap.pageOfObj[st.obj] !== undefined; });
    var treeMapped = mapped && pageMap.via === 'tree';
    var scanMapped = mapped && pageMap.via === 'scan';
    var pageNumbering = treeMapped ? 'object' : (scanMapped ? 'scan' : (!pageMap && compressedStructure ? 'unknown' : 'stream-order'));
    var pageLines = {}, pageOrder = [];
    streamTexts.forEach(function (st, i) {
      var pg = (pageNumbering === 'object' || pageNumbering === 'scan') ? pageMap.pageOfObj[st.obj] : (pageNumbering === 'unknown' ? null : (i + 1));
      var key = pg === null ? 'unknown' : pg;
      if (!pageLines[key]) { pageLines[key] = []; pageOrder.push(key); }
      if (pageLines[key].length) pageLines[key].push('');
      pageLines[key] = pageLines[key].concat(st.lines);
    });
    pageOrder.sort(function (a, b) {
      if (a === 'unknown') return 1;
      if (b === 'unknown') return -1;
      return a - b;
    });
    var pageTexts = pageOrder.map(function (pg) {
      var key = pg === 'unknown' ? 'unknown' : pg;
      return { page: pg === 'unknown' ? null : pg, verified: pageNumbering === 'object', text: stripXmlIllegalChars(pageLines[key].join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, '')) };
    }).filter(function (pt) { return pt.text.length > 0; });
    // Page count fallback: when the page tree is visible the map's
    // count is authoritative. When it is hidden in compressed object
    // streams (Blonder Tongue), the count is unknown — never estimated
    // from the stream count, because that estimate used to be presented
    // as a page count. Only when the tree is merely absent (no
    // compression) does the stream count stay as the estimate.
    if (pageNumbering === 'unknown') pages = null;
    else if (!pages && streamsWithText) pages = streamsWithText;
    // Pages are joined with a form-feed line between them: the scraper
    // treats \f as a page break and carries the page number onto each
    // sentence's citation. No \f is ever inserted inside a page — and
    // never between pages whose numbers are unknown, or the scraper
    // would count them as sequential real pages (1, 2, 3, …) and invent
    // citations. Unknown pages are joined with blank lines, so the
    // scraper leaves the page null and the citation needs verification.
    var joiner = pageTexts.every(function (pt) { return pt.page !== null && pt.page !== undefined; }) ? '\n\f\n' : '\n\n';
    var text = pageTexts.map(function (pt) { return pt.text; }).join(joiner).replace(/^\n+|\s+$/g, '');
    if (!text) {
      return { kind: "pdf", text: "", pages: pages || null, chars: 0, streamsWithText: streamsWithText, pageNumbering: pageNumbering, pageVerified: pageNumbering === 'object', compressedStructure: compressedStructure, pageTexts: [], firstTextPage: null,
        error: "No text layer found in this PDF. It is probably a scanned image-only PDF — OCR is not built into this app. Paste the text instead, or use the scraper prompt." };
    }
    return { kind: "pdf", text: text, pages: pages || null, chars: text.length, streamsWithText: streamsWithText, pageNumbering: pageNumbering, pageVerified: pageNumbering === 'object', compressedStructure: compressedStructure, pageTexts: pageTexts, firstTextPage: pageTexts[0].page, error: null };
  } catch (e) {
    return { kind: "pdf", text: "", pages: null, chars: 0, error: "Could not read this PDF: " + (e && e.message ? e.message : String(e)) };
  }
}

function extractFile(bytes, fileName) {
  var name = String(fileName || ""), ext = name.split(".").pop().toLowerCase();
  if (ext === "docx") return extractDocx(bytes);
  if (ext === "pdf") return extractPdf(bytes);
  if (ext === "txt" || ext === "md") {
    return { kind: "text", text: new TextDecoder("utf-8").decode(bytes), pages: null, chars: 0, error: null };
  }
  return { kind: "other", text: "", pages: null, chars: 0, error: "Unsupported file type ." + ext + " — use .docx, .pdf, .txt, or .md, or paste the text." };
}

if (typeof globalThis !== "undefined") {
  globalThis.R5Extract = {
    inflate: inflate, inflateZlib: inflateZlib, readZip: readZip,
    extractDocx: extractDocx, extractPdf: extractPdf, extractFile: extractFile,
    decodeXmlText: decodeXmlText, orderFragsByLine: orderFragsByLine,
    pdfPageMap: pdfPageMap, findPdfStreams: findPdfStreams,
    stripXmlIllegalChars: stripXmlIllegalChars
  };
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { inflate: inflate, inflateZlib: inflateZlib, readZip: readZip, extractDocx: extractDocx, extractPdf: extractPdf, extractFile: extractFile, decodeXmlText: decodeXmlText, orderFragsByLine: orderFragsByLine, pdfPageMap: pdfPageMap, findPdfStreams: findPdfStreams, stripXmlIllegalChars: stripXmlIllegalChars };
}
