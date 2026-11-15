/* Accessibility static check for the built r5-generator.html (v0.10.0).
 * Run:  node scripts/verify_a11y.cjs
 *
 * Static only: it reads the built HTML file and checks the markup the
 * app ships, including the UI the app renders from JS template strings
 * (header form, document editor, rates, review edit form, upload step).
 * It does NOT run a screen reader and does NOT do a keyboard
 * walkthrough — those stay OFFICE VERIFICATION REQUIRED.
 *
 * Checks:
 *  1. every input/select/textarea has an associated label — wrapped in
 *     a <label> as its first labelable control, matched by a
 *     <label for=id>, or carrying a non-empty aria-label /
 *     aria-labelledby. (Per HTML, a <label> labels its FIRST labelable
 *     descendant only — a second control inside the same <label> is
 *     NOT labelled by it and needs its own aria-label.)
 *  2. every <button> has discernible text (visible text, or a
 *     non-empty aria-label / title). Buttons whose text is built by a
 *     JS expression count when the expression's string literals hold
 *     text; a button with no letters at all fails.
 *  3. no positive tabindex (tabindex > 0).
 *  4. focus styling present in the <style> block: a :focus-visible /
 *     :focus rule with an outline covering button, a, input, textarea
 *     and select.
 *  5. contrast of the design-system token pairs used in the UI meets
 *     WCAG 2.2 AA (4.5:1 for normal text): ink #1A1A1A on white,
 *     brand blue #002D72 on white, error #B3001B on its tint #FDECEF,
 *     warning #8A5700 on #FFF4D6.
 *  6. the Content-Security-Policy meta tag is present in the static
 *     head with connect-src 'none' (defect 6): the app makes no
 *     network connection at all, including when opened from file://.
 *
 * Exit 0 when every check passes, 1 otherwise. Prints one PASS/FAIL
 * line per check, like the other verify_*.cjs harnesses.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'r5-generator.html'), 'utf8');

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('PASS  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra ? ' :: ' + extra : '')); }
}

/* ---- helpers ---- */
function attr(tag, name) {
  const m = new RegExp(name + '\\s*=\\s*"([^"]*)"').exec(tag)
    || new RegExp(name + "\\s*=\\s*'([^']*)'").exec(tag);
  return m ? m[1] : null;
}
function stripTags(s) {
  return s.replace(/<[^>]*>/g, '');
}

/* ---- 1. labels for every input/select/textarea ---- */
// Collect <label> spans. Labels do not nest in this file, so a
// non-greedy match to the first </label> is the label element.
const labelSpans = [];
const labelRe = /<label\b[^>]*>([\s\S]*?)<\/label>/gi;
let lm;
while ((lm = labelRe.exec(html)) !== null) {
  labelSpans.push({ start: lm.index, end: lm.index + lm[0].length,
    forId: attr(lm[0].split('>')[0] + '>', 'for'), inner: lm[1] });
}
// All form controls, in file order.
const controlRe = /<(input|select|textarea)\b[^>]*>/gi;
const controls = [];
let cm;
while ((cm = controlRe.exec(html)) !== null) {
  controls.push({ tag: cm[1].toLowerCase(), text: cm[0], start: cm.index });
}
// A label labels its FIRST labelable descendant only.
const wrappedLabelled = new Set();
labelSpans.forEach((sp) => {
  const inside = controls.filter((c) => c.start > sp.start && c.start < sp.end);
  if (inside.length) wrappedLabelled.add(inside[0].start);
});
const forLabelled = new Set();
labelSpans.forEach((sp) => {
  if (sp.forId) {
    controls.forEach((c) => {
      if (attr(c.text, 'id') === sp.forId) forLabelled.add(c.start);
    });
  }
});
const unlabeled = [];
controls.forEach((c) => {
  const labelled = wrappedLabelled.has(c.start) || forLabelled.has(c.start)
    || (attr(c.text, 'aria-label') || '').trim().length > 0
    || (attr(c.text, 'aria-labelledby') || '').trim().length > 0;
  if (!labelled) unlabeled.push(c);
});
check('labels: every input/select/textarea has an associated label'
  + ' (' + (controls.length - unlabeled.length) + '/' + controls.length + ')',
  unlabeled.length === 0,
  unlabeled.map((c) => c.text.slice(0, 110)).join(' | '));

/* ---- 2. buttons have discernible text ---- */
const buttonRe = /<button\b[^>]*>([\s\S]*?)<\/button>/gi;
const buttons = [];
let bm;
while ((bm = buttonRe.exec(html)) !== null) {
  buttons.push({ open: bm[0].split('>')[0] + '>', inner: bm[1] });
}
const textless = buttons.filter((b) => {
  const text = stripTags(b.inner);
  const hasLetters = /[A-Za-z]/.test(text);
  const aria = (attr(b.open, 'aria-label') || '').trim().length > 0;
  const title = (attr(b.open, 'title') || '').trim().length > 0;
  return !hasLetters && !aria && !title;
});
check('buttons: every button has discernible text'
  + ' (' + (buttons.length - textless.length) + '/' + buttons.length + ')',
  textless.length === 0,
  textless.map((b) => b.open.slice(0, 110)).join(' | '));

/* ---- 3. no positive tabindex ---- */
const tabRe = /tabindex\s*=\s*"(-?\d+)"/gi;
const tabs = [];
let tm;
while ((tm = tabRe.exec(html)) !== null) tabs.push(parseInt(tm[1], 10));
const positive = tabs.filter((t) => t > 0);
check('tabindex: no positive tabindex (' + tabs.length + ' found, max '
  + (tabs.length ? Math.max.apply(null, tabs) : 'n/a') + ')',
  positive.length === 0,
  'positive values: ' + positive.join(', '));

/* ---- 4. focus styling present ---- */
const styleM = html.match(/<style>([\s\S]*?)<\/style>/);
const css = styleM ? styleM[1] : '';
const focusRules = css.match(/[^\n{}]*:focus(?:-visible|-within)?[^\n{]*\{[^}]*outline[^}]*\}/g) || [];
const focusTargets = ['button', 'a', 'input', 'textarea', 'select'];
const covered = focusTargets.filter((t) =>
  focusRules.some((r) => new RegExp('(^|[^A-Za-z-])' + t + '(?::|\\s*,|\\s*\\{)').test(r)
    || /:focus-visible/.test(r) && /button.*a.*input.*textarea.*select/.test(r.replace(/\s+/g, ' '))));
check('focus: :focus-visible outline rule covers button, a, input, textarea, select'
  + ' (' + focusRules.length + ' focus rule(s) found)',
  focusRules.length > 0 && covered.length === focusTargets.length,
  'covered: ' + covered.join(', ') + '; rules: '
  + focusRules.map((r) => r.slice(0, 120)).join(' | '));

/* ---- 5. contrast of the design-system token pairs (WCAG 2.2 AA, 4.5:1) ---- */
function lin(c) {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
function luminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function ratio(fg, bg) {
  const l1 = luminance(fg), l2 = luminance(bg);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}
const PAIRS = [
  ['ink #1A1A1A on white #FFFFFF', '#1A1A1A', '#FFFFFF'],
  ['brand blue #002D72 on white #FFFFFF', '#002D72', '#FFFFFF'],
  ['error #B3001B on error tint #FDECEF', '#B3001B', '#FDECEF'],
  ['warning #8A5700 on warning tint #FFF4D6', '#8A5700', '#FFF4D6'],
];
const ratios = PAIRS.map(([name, fg, bg]) => ({ name, r: ratio(fg, bg) }));
ratios.forEach(({ name, r }) => {
  check('contrast: ' + name + ' = ' + r.toFixed(2) + ':1 (>= 4.5:1)', r >= 4.5);
});

/* ---- 6. Content-Security-Policy meta tag (defect 6) ---- */
const cspM = /<meta[^>]*http-equiv="Content-Security-Policy"[^>]*content="([^"]*)"[^>]*>/i.exec(html)
  || /<meta[^>]*content="([^"]*)"[^>]*http-equiv="Content-Security-Policy"[^>]*>/i.exec(html);
check('csp: Content-Security-Policy meta tag present', !!cspM, cspM ? '' : 'no CSP meta tag in the built HTML');
check('csp: connect-src is none (the app makes no network connection)',
  !!cspM && /(^|;)\s*connect-src\s+'none'(\s|;|$)/.test(cspM[1]), cspM ? cspM[1] : '');

console.log('\n' + passed + ' passed, ' + failed + ' failed.');
process.exit(failed ? 1 : 0);
