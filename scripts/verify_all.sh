#!/bin/bash
# R5 release verification (v0.11.4).
#
# Runs every required gate and prints the R5 RELEASE VERIFICATION
# block (§7 format). Exit 0 only when every required test passes.
# Optional tests (sample-plan checks, browser smoke test, Word open)
# skip with a printed SKIP line and never fail the run.
# No failure is hidden in a log file: every harness prints to stdout
# as it runs, and the final block counts PASS / FAIL / SKIP lines
# from those logs. Sections run in dependency order (the .docx
# checks run after the harnesses that write their inputs); the
# final block prints in §7 order.
set -u
set -o pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
LOGDIR="/tmp/r5-verify-all"
rm -rf "$LOGDIR"
mkdir -p "$LOGDIR"

VERSION="0.11.4-rc.4"
HTML="$ROOT/r5-generator.html"

declare -A SEC_STATUS SEC_DETAIL
TOTAL_FAILURES=0
OPT_PASSED=0 OPT_SKIPPED=0 OPT_FAILED=0

count_lines() { # <file> <pattern> — 0 when the file is missing
  if [ -f "$1" ]; then grep -cE "$2" "$1" || true; else echo 0; fi
}

# summary_counts <log> — "P F" from the harness's own trailing
# "N passed, M failed" line, when it prints one. Some harnesses
# (placement docx) print only that summary and no per-check lines,
# so the summary is the accurate count; it always agrees with the
# PASS / FAIL line counts when both exist.
summary_counts() {
  local line
  line="$(grep -E '^[0-9]+ passed, [0-9]+ failed' "$1" | tail -1)"
  if [ -n "$line" ]; then
    echo "$line" | awk '{print $1, $3}'
  else
    echo ""
  fi
}

# run_section <key> <log-name> <command...>
# Runs the command, tees output to stdout and to its log, and records
# the section result. A section fails when its exit code is not 0 or
# when its log holds a FAIL line.
run_section() {
  local key="$1" logname="$2"; shift 2
  local log="$LOGDIR/$logname.log"
  echo "--- $key: $*"
  "$@" >"$log" 2>&1
  local code=$?
  cat "$log"
  local fails
  fails="$(count_lines "$log" '^[[:space:]]*FAIL[[:space:]]')"
  local passes
  passes="$(count_lines "$log" '^[[:space:]]*PASS[[:space:]]')"
  local skips
  skips="$(count_lines "$log" '^[[:space:]]*SKIP[[:space:]]')"
  OPT_SKIPPED=$((OPT_SKIPPED + skips))
  local summary
  summary="$(summary_counts "$log")"
  if [ -n "$summary" ]; then
    passes="${summary%% *}"
    fails="${summary##* }"
  fi
  if [ "$code" -ne 0 ] || [ "$fails" -gt 0 ]; then
    SEC_STATUS["$key"]="FAIL"
    TOTAL_FAILURES=$((TOTAL_FAILURES + fails))
    if [ "$fails" -eq 0 ]; then TOTAL_FAILURES=$((TOTAL_FAILURES + 1)); fi
  else
    SEC_STATUS["$key"]="PASS"
  fi
  SEC_DETAIL["$key"]="$passes passed, $fails failed"
}

# run_one <key> <log-name> <command...> — one harness inside a section
# that holds several. Its FAIL lines add to the section, not to a
# section of their own.
run_one() {
  local key="$1" logname="$2"; shift 2
  local log="$LOGDIR/$logname.log"
  echo "--- $key: $*"
  "$@" >"$log" 2>&1
  local code=$?
  cat "$log"
  local fails
  fails="$(count_lines "$log" '^[[:space:]]*FAIL[[:space:]]')"
  local passes
  passes="$(count_lines "$log" '^[[:space:]]*PASS[[:space:]]')"
  local skips
  skips="$(count_lines "$log" '^[[:space:]]*SKIP[[:space:]]')"
  OPT_SKIPPED=$((OPT_SKIPPED + skips))
  local summary
  summary="$(summary_counts "$log")"
  if [ -n "$summary" ]; then
    passes="${summary%% *}"
    fails="${summary##* }"
  fi
  SEC_PASS["$key"]=$(( ${SEC_PASS["$key"]:-0} + passes ))
  SEC_FAIL["$key"]=$(( ${SEC_FAIL["$key"]:-0} + fails ))
  if [ "$code" -ne 0 ] || [ "$fails" -gt 0 ]; then
    SEC_STATUS["$key"]="FAIL"
    TOTAL_FAILURES=$((TOTAL_FAILURES + fails))
    if [ "$fails" -eq 0 ]; then TOTAL_FAILURES=$((TOTAL_FAILURES + 1)); fi
  fi
}
declare -A SEC_PASS SEC_FAIL

finish_section() { # <key> — close a multi-harness section
  local key="$1"
  if [ "${SEC_STATUS[$key]:-}" != "FAIL" ]; then SEC_STATUS["$key"]="PASS"; fi
  SEC_DETAIL["$key"]="${SEC_PASS[$key]:-0} passed, ${SEC_FAIL[$key]:-0} failed"
}

# ---- UNIT TESTS ----
run_section "UNIT TESTS" "unit" npm test
# Vitest prints no PASS lines; take its summary instead.
UNIT_SUMMARY="$(grep -E 'Tests +[0-9]+ passed' "$LOGDIR/unit.log" | tail -1)"
if [ -n "$UNIT_SUMMARY" ]; then
  UNIT_PASSED="$(echo "$UNIT_SUMMARY" | grep -oE '[0-9]+ passed' | head -1)"
  UNIT_FAILED="$(echo "$UNIT_SUMMARY" | grep -oE '[0-9]+ failed' | head -1)"
  SEC_DETAIL["UNIT TESTS"]="${UNIT_PASSED:-0 passed}, ${UNIT_FAILED:-0 failed}"
fi

# ---- TYPESCRIPT (production files only) ----
run_section "TYPESCRIPT" "tsc" node_modules/.bin/tsc --noEmit -p packages/module-1-r5/tsconfig.prod.json
if [ "${SEC_STATUS["TYPESCRIPT"]}" = "PASS" ]; then SEC_DETAIL["TYPESCRIPT"]="0 errors"; fi

# ---- ACTUARIAL ----
run_section "ACTUARIAL" "actuarial" node scripts/verify_actuarial.cjs
# The actuarial harness prints no per-check PASS lines; take its
# totals instead (true positives / false positives / abstentions).
ACT_TP="$(grep -E '^true positives: [0-9]+' "$LOGDIR/actuarial.log" | grep -oE '[0-9]+' | head -1)"
ACT_FP="$(grep -E '^false positives: [0-9]+' "$LOGDIR/actuarial.log" | grep -oE '[0-9]+' | head -1)"
ACT_AB="$(grep -E '^abstentions: [0-9]+' "$LOGDIR/actuarial.log" | grep -oE '[0-9]+' | head -1)"
if [ -n "$ACT_TP" ]; then SEC_DETAIL["ACTUARIAL"]="$ACT_TP TP / $ACT_FP FP / $ACT_AB abstentions"; fi

# ---- HTML E2E ----
run_one "HTML E2E" "e2e" node scripts/verify_e2e.cjs
run_one "HTML E2E" "review_mirror" node scripts/verify_review_mirror.cjs
run_one "HTML E2E" "reconciliation" node scripts/verify_reconciliation_e2e.cjs
run_one "HTML E2E" "contribution" node scripts/verify_contribution.cjs
run_one "HTML E2E" "placement_blocks" node scripts/verify_placement_blocks.cjs
run_one "HTML E2E" "placement_counts" node scripts/verify_placement_counts.cjs
run_one "HTML E2E" "a11y" node scripts/verify_a11y.cjs
run_one "HTML E2E" "pdf_pages" node scripts/verify_pdf_pages.cjs
finish_section "HTML E2E"

# ---- TEMPLATE ----
run_section "TEMPLATE" "template_fill" node scripts/verify_template_fill.cjs

# ---- IMPORT ----
run_one "IMPORT" "legacy_import" node scripts/verify_legacy_import.cjs
run_one "IMPORT" "missing_items" node scripts/verify_missing_items.cjs
finish_section "IMPORT"

# ---- RATES ----
run_section "RATES" "rates" node scripts/verify_rates_roundtrip.cjs

# ---- FINAL GATE (HTML / TypeScript parity) ----
run_section "FINAL GATE" "gate_parity" node scripts/verify_gate_parity.cjs

# ---- DOCX (after the harnesses that write its inputs) ----
run_one "DOCX" "e2e_docx" python3 scripts/verify_e2e_docx.py
run_one "DOCX" "template_fill_docx" python3 scripts/verify_template_fill_docx.py
run_one "DOCX" "missing_items_docx" python3 scripts/verify_missing_items_docx.py
run_one "DOCX" "placement_blocks_docx" python3 scripts/verify_placement_blocks_docx.py
run_one "DOCX" "placement_counts_docx" python3 scripts/verify_placement_counts_docx.py
finish_section "DOCX"

# ---- DOCXCHECK (strict .docx package check, after all writers) ----
# Every .docx the harnesses wrote (e2e drafts/finals, placement,
# rates, template fill) must pass scripts/docxcheck.py: well-formed
# XML in every part, content types, relationships, WordprocessingML
# structure. Any FAIL fails the run. The list is built from the files
# on disk, so a harness that wrote nothing is caught, not skipped.
DOCXCHECK_FILES=""
for f in /tmp/e2e-*.docx /tmp/placement-*.docx /tmp/rates-filled.docx /tmp/rates-unfilled.docx /tmp/rates-pasted.docx /tmp/template-fill-demo.docx /tmp/template-fill-six.docx; do
  [ -f "$f" ] && DOCXCHECK_FILES="$DOCXCHECK_FILES $f"
done
DOCXCHECK_COUNT=$(echo "$DOCXCHECK_FILES" | wc -w)
if [ "$DOCXCHECK_COUNT" -eq 0 ]; then
  echo "--- DOCXCHECK: no .docx outputs found to check"
  echo "FAIL  docxcheck: no .docx outputs found" | tee "$LOGDIR/docxcheck.log"
  SEC_STATUS["DOCXCHECK"]="FAIL"; SEC_DETAIL["DOCXCHECK"]="0 files checked"; TOTAL_FAILURES=$((TOTAL_FAILURES + 1))
else
  run_section "DOCXCHECK" "docxcheck" python3 "$ROOT/scripts/docxcheck.py" $DOCXCHECK_FILES
  DOCXCHECK_OK=$(grep -cE '^OK' "$LOGDIR/docxcheck.log")
  DOCXCHECK_FAILS=$(grep -cE '^FAIL' "$LOGDIR/docxcheck.log")
  SEC_DETAIL["DOCXCHECK"]="$DOCXCHECK_OK files OK, $DOCXCHECK_FAILS failed ($DOCXCHECK_COUNT checked)"
fi

# ---- OFFLINE (inline greps on the shipped HTML) ----
OFFLINE_LOG="$LOGDIR/offline.log"
: >"$OFFLINE_LOG"
offline_check() { # <name> <cond: 0=pass>
  if [ "$2" -eq 0 ]; then echo "PASS  $1" | tee -a "$OFFLINE_LOG";
  else echo "FAIL  $1" | tee -a "$OFFLINE_LOG"; fi
}
OFFLINE_FAILS=0
[ "$(grep -c 'fetch(' "$HTML")" -eq 0 ]; offline_check "0 fetch() calls" $?
[ "$(grep -c 'XMLHttpRequest' "$HTML")" -eq 0 ]; offline_check "0 XMLHttpRequest" $?
[ "$(grep -c '<script[^>]*src=' "$HTML")" -eq 0 ]; offline_check "0 external scripts" $?
[ "$(grep -c 'src="http' "$HTML")" -eq 0 ]; offline_check "0 http src attributes" $?
[ "$(grep -c 'href="http' "$HTML")" -eq 0 ]; offline_check "0 http href attributes" $?
[ "$(grep -c 'url(http' "$HTML")" -eq 0 ]; offline_check "0 http CSS urls" $?
[ "$(grep -c "connect-src 'none'" "$HTML")" -ge 1 ]; offline_check "CSP connect-src 'none'" $?
[ -f "$ROOT/vendor/Plan_Summary_Shell.docx" ] || [ -f "$ROOT/vendor/plan-summary-shell.docx.b64" ]; offline_check "vendored shell present (binary or .b64)" $?
# NOTE: the .b64 name above is plan-summary-shell.docx.b64 — the same
# fallback scripts/build_single_file.py uses (shell_docx_region). The
# binary is local-only and never pushed, so a fresh clone has only the
# .b64 copy; the old name (Plan_Summary_Shell.docx.b64) matches no file.
[ -f "$ROOT/vendor/pbgc-rates-r5-header-v1.1.2.xlsx" ] || [ -f "$ROOT/vendor/pbgc-rates-r5-header-v1.1.2.xlsx.b64" ]; offline_check "vendored rates file present (binary or .b64)" $?
[ -f "$ROOT/vendor/compromise-14.14.4.js" ]; offline_check "vendored compromise present" $?
OFFLINE_FAILS="$(count_lines "$OFFLINE_LOG" '^[[:space:]]*FAIL[[:space:]]')"
OFFLINE_PASSES="$(count_lines "$OFFLINE_LOG" '^[[:space:]]*PASS[[:space:]]')"
if [ "$OFFLINE_FAILS" -gt 0 ]; then
  SEC_STATUS["OFFLINE"]="FAIL"; TOTAL_FAILURES=$((TOTAL_FAILURES + OFFLINE_FAILS))
else
  SEC_STATUS["OFFLINE"]="PASS"
fi
SEC_DETAIL["OFFLINE"]="$OFFLINE_PASSES passed, $OFFLINE_FAILS failed"

# ---- BUILD (labels, size, SHA of the shipped file) ----
BUILD_LOG="$LOGDIR/build.log"
: >"$BUILD_LOG"
build_check() { # <name> <cond: 0=pass>
  if [ "$2" -eq 0 ]; then echo "PASS  $1" | tee -a "$BUILD_LOG";
  else echo "FAIL  $1" | tee -a "$BUILD_LOG"; fi
}
[ "$(grep -c "R5 Generator v$VERSION —" "$HTML")" -eq 2 ]; build_check "version labels v$VERSION (footer + header = 2)" $?
grep -qF "What\u2019s new \u2014 v$VERSION" "$HTML"; build_check "What is new entry v$VERSION" $?
grep -qF "R5_PRODUCT_VERSION = '$VERSION'" "$ROOT/packages/module-1-r5/src/contribution.js"; build_check "product version $VERSION in contribution.js" $?
HTML_SIZE="$(stat -c%s "$HTML")"
[ "$HTML_SIZE" -gt 1000000 ]; build_check "HTML size $HTML_SIZE bytes" $?
HTML_SHA="$(sha256sum "$HTML" | cut -d' ' -f1)"
echo "HTML SHA-256: $HTML_SHA" | tee -a "$BUILD_LOG"
BUILD_FAILS="$(count_lines "$BUILD_LOG" '^[[:space:]]*FAIL[[:space:]]')"
BUILD_PASSES="$(count_lines "$BUILD_LOG" '^[[:space:]]*PASS[[:space:]]')"
if [ "$BUILD_FAILS" -gt 0 ]; then
  SEC_STATUS["BUILD"]="FAIL"; TOTAL_FAILURES=$((TOTAL_FAILURES + BUILD_FAILS))
else
  SEC_STATUS["BUILD"]="PASS"
fi
SEC_DETAIL["BUILD"]="$BUILD_PASSES passed, $BUILD_FAILS failed; size $HTML_SIZE; sha $HTML_SHA"

# ---- OPTIONAL TESTS ----
# The sample-plan checks (St. Rose / Blond) in the three R5_PLAN_DOCS
# harnesses are the optional checks: they run only when the sample
# plans are on the machine, else they print SKIP.
for f in template_fill missing_items contribution; do
  OPT_PASSED=$((OPT_PASSED + $(grep -cE '^[[:space:]]*PASS[[:space:]].*(St\. Rose|Blond)' "$LOGDIR/$f.log" 2>/dev/null || true)))
  OPT_FAILED=$((OPT_FAILED + $(grep -cE '^[[:space:]]*FAIL[[:space:]].*(St\. Rose|Blond)' "$LOGDIR/$f.log" 2>/dev/null || true)))
done
TOTAL_FAILURES=$((TOTAL_FAILURES + OPT_FAILED))
echo "SKIP  browser smoke test (the browser tool here blocks file://, localhost, and the file-storage link; headless Chromium does not start outside its managed environment)"
OPT_SKIPPED=$((OPT_SKIPPED + 1))
echo "SKIP  Word open test (Word is not available in this VM; .docx structure is verified automatically in DOCX)"
OPT_SKIPPED=$((OPT_SKIPPED + 1))

# ---- §7 REPORT ----
if [ "$TOTAL_FAILURES" -eq 0 ]; then RC_RESULT="PASS"; else RC_RESULT="FAIL"; fi
echo ""
echo "R5 RELEASE VERIFICATION — v$VERSION"
for key in "UNIT TESTS" "TYPESCRIPT" "ACTUARIAL" "HTML E2E" "DOCX" "DOCXCHECK" "TEMPLATE" "IMPORT" "RATES" "FINAL GATE" "OFFLINE" "BUILD"; do
  printf '%s: %s (%s)\n' "$key" "${SEC_STATUS[$key]:-FAIL}" "${SEC_DETAIL[$key]:-not run}"
done
echo "OPTIONAL TESTS PASSED/SKIPPED/FAILED: $OPT_PASSED/$OPT_SKIPPED/$OPT_FAILED"
echo "TOTAL FAILURES: $TOTAL_FAILURES"
echo "RC RESULT: $RC_RESULT"

if [ "$RC_RESULT" = "PASS" ]; then exit 0; else exit 1; fi
