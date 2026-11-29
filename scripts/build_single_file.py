#!/usr/bin/env python3
"""Rebuild r5-generator.html (the single-file office deliverable) from the
source modules.

The HTML is one <script> with embedded regions, in order:
  1. compromise.js (minified, vendored — never touched by this script)
  2. missing-items prompt template (generated from
     prompts/r5-missing-items-prompt.md on every build; see
     missing_template_region() below)
  3. lexicon.js   (packages/module-1-r5/src/lexicon.js)
  4. scrape.js   (packages/module-1-r5/src/scrape.js)
  5. extract.js  (packages/module-1-r5/src/extract.js)
  6. flexImport.js (packages/module-1-r5/src/flexImport.js)
  7. missingPrompt.js (packages/module-1-r5/src/missingPrompt.js)
  8. ratesCalc.js (packages/module-1-r5/src/ratesCalc.js)
  9. templateFill.js (packages/module-1-r5/src/templateFill.js)
  10. contribution.js (packages/module-1-r5/src/contribution.js)
  11. pipeline.js (packages/module-1-r5/src/pipeline.js — the
      structured extraction pipeline, v0.8.0)
  12. ordering.js (packages/module-1-r5/src/ordering.js — document
      ordering, v0.9.0 P1-1)
  13. Plan Summary shell, base64 (vendor/Plan_Summary_Shell.docx,
      copy B, regenerated from the vendored file on every build;
      SHA-256 checked)
  14. rates calculator workbook, base64 (vendor/pbgc-rates-r5-header-v1.1.2.xlsx,
      regenerated from the vendored file on every build; SHA-256 checked)
  15. app code    (the rest of the HTML — never touched by this script)

Each region starts at a unique marker line (the first line of its source
file) and ends just before the next region's marker. This script replaces
regions 2–13 with the current sources and leaves everything else
byte-for-byte identical. WARNING: the head — everything before the FIRST
region marker — is preserved as-is, and everything between two regions
that is not a region is DROPPED. compromise.js (minified, vendored) lives
in the head, so the first region marker (the missing-items template)
must stay AFTER the compromise.js line; putting a region before it
silently drops compromise.js from the build (this happened once, in the
v0.5.0 build, and was caught by the size check). Run from the repo root:

  python3 scripts/build_single_file.py [--version V]

--version bumps the version labels (footer, app header comment,
"What's new") to V; without it the labels are left alone.
"""
import base64
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML = ROOT / "r5-generator.html"
LEXICON = ROOT / "packages/module-1-r5/src/lexicon.js"
SCRAPE = ROOT / "packages/module-1-r5/src/scrape.js"
EXTRACT = ROOT / "packages/module-1-r5/src/extract.js"
FLEXIMPORT = ROOT / "packages/module-1-r5/src/flexImport.js"
MISSINGPROMPT = ROOT / "packages/module-1-r5/src/missingPrompt.js"
MISSING_TEMPLATE_MD = ROOT / "prompts/r5-missing-items-prompt.md"
RATESCALC = ROOT / "packages/module-1-r5/src/ratesCalc.js"
TEMPLATEFILL = ROOT / "packages/module-1-r5/src/templateFill.js"
CONTRIBUTION = ROOT / "packages/module-1-r5/src/contribution.js"
PIPELINE = ROOT / "packages/module-1-r5/src/pipeline.js"
ORDERING = ROOT / "packages/module-1-r5/src/ordering.js"
SHELL_DOCX = ROOT / "vendor/Plan_Summary_Shell.docx"
SHELL_DOCX_SHA256 = "415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee"
RATES_XLSX = ROOT / "vendor/pbgc-rates-r5-header-v1.1.2.xlsx"
RATES_XLSX_SHA256 = "cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20"

MARKERS = [
    ("missingTemplate", "// Missing-items scraper prompt — template (generated from prompts/r5-missing-items-prompt.md; edit the .md, not this).", None),
    ("lexicon", "// PBGC lexicon / \"world objects\" for compromise.js.", LEXICON),
    ("scrape", "// Deterministic R5 scraper — plain JavaScript, no modules, no fetch.", SCRAPE),
    ("extract", "// Document text extraction — plain JavaScript, no modules, no fetch,", EXTRACT),
    ("flexImport", "// Flexible JSON import — plain JavaScript, no modules, no fetch.", FLEXIMPORT),
    ("missingPrompt", "// Missing-items scraper prompt — plain JavaScript, no modules, no fetch.", MISSINGPROMPT),
    ("ratesCalc", "// PBGC header rates — calculator round-trip. Plain JavaScript, no modules, no fetch.", RATESCALC),
    ("templateFill", "// Template fill — fill the official Plan Summary shell (copy B). Plain JavaScript, no modules, no fetch.", TEMPLATEFILL),
    ("contribution", "// R5 WorkProductContribution export — plain JavaScript, no modules, no fetch.", CONTRIBUTION),
    ("pipeline", "// R5 structured extraction pipeline (v0.8.0).", PIPELINE),
    ("ordering", "/* Document ordering for the R5 Plan Summary (v0.9.0, P1-1).", ORDERING),
    ("shellDocx", "// Plan Summary shell — embedded (base64, copy B).", None),
    ("ratesXlsx", "// PBGC rates calculator — embedded workbook (base64, v1.1.2).", None),
]
APP_MARKER = "/* R5 Generator v"


def shell_docx_region() -> str:
    # Same pattern as rates_xlsx_region: the binary .docx cannot be
    # pushed through the GitHub snapshot connector (UTF-8 files only),
    # so the repo also carries a base64 text copy
    # (vendor/plan-summary-shell.docx.b64). Prefer the binary when
    # present; fall back to decoding the text copy. Either way the
    # SHA-256 check below must pass before anything is embedded.
    # Copy B, "Version as of 03/30/2023" — the approved blank shell.
    if SHELL_DOCX.exists():
        raw = SHELL_DOCX.read_bytes()
    else:
        raw = base64.b64decode((ROOT / "vendor/plan-summary-shell.docx.b64").read_text().strip())
    digest = hashlib.sha256(raw).hexdigest()
    if digest != SHELL_DOCX_SHA256:
        raise SystemExit(
            f"ERROR: vendor Plan Summary shell SHA-256 mismatch: {digest} (want {SHELL_DOCX_SHA256}). "
            "Refusing to embed a different shell — update SHELL_DOCX_SHA256 only after confirming the new copy "
            "is the approved blank shell (see docs/TEMPLATE_FILL.md)."
        )
    b64 = base64.b64encode(raw).decode("ascii")
    chunks = [b64[i : i + 100] for i in range(0, len(b64), 100)]
    lines = ["// Plan Summary shell — embedded (base64, copy B)."]
    lines.append(f"// SHA-256: {digest} — verified against the approved shell on every build.")
    lines.append("// The app fills this shell instead of rebuilding the .docx — see R5TemplateFill.")
    lines.append("var PLAN_SUMMARY_SHELL_B64 =")
    lines.append("  " + " +\n  ".join(f'"{c}"' for c in chunks) + ";")
    return "\n".join(lines) + "\n"


def rates_xlsx_region() -> str:
    # The binary .xlsx cannot be pushed through the GitHub snapshot
    # connector (UTF-8 files only), so the repo also carries a base64 text
    # copy (vendor/....xlsx.b64). Prefer the binary when present; fall back
    # to decoding the text copy. Either way the SHA-256 check below must
    # pass before anything is embedded.
    if RATES_XLSX.exists():
        raw = RATES_XLSX.read_bytes()
    else:
        raw = base64.b64decode((ROOT / "vendor/pbgc-rates-r5-header-v1.1.2.xlsx.b64").read_text().strip())
    digest = hashlib.sha256(raw).hexdigest()
    if digest != RATES_XLSX_SHA256:
        raise SystemExit(
            f"ERROR: vendor rates calculator SHA-256 mismatch: {digest} (want {RATES_XLSX_SHA256}). "
            "Refusing to embed a different file — update RATES_XLSX_SHA256 only after confirming the new copy."
        )
    b64 = base64.b64encode(raw).decode("ascii")
    chunks = [b64[i : i + 100] for i in range(0, len(b64), 100)]
    lines = ["// PBGC rates calculator — embedded workbook (base64, v1.1.2)."]
    lines.append(f"// SHA-256: {digest} — verified against the Drive copy on every build.")
    lines.append("// The app offers this file for download (pre-filled) — see R5RatesCalc.")
    lines.append("var RATES_CALC_XLSX_B64 =")
    lines.append("  " + " +\n  ".join(f'"{c}"' for c in chunks) + ";")
    return "\n".join(lines) + "\n"


def js_string_literal(text: str) -> str:
    # Escape text for a double-quoted JS string: backslashes, double
    # quotes, CR/LF. The template contains no backslashes or double
    # quotes, but escape them anyway so a future edit cannot break the
    # HTML or inject code.
    esc = text.replace("\\", "\\\\").replace('"', '\\"').replace("\r\n", "\n").replace("\n", "\\n")
    return '"' + esc + '"'


def missing_template_region() -> str:
    # The missing-items prompt template is edited as Markdown
    # (prompts/r5-missing-items-prompt.md) and embedded here as one JS
    # string, same pattern as SCRAPER_PROMPT (a static string in the
    # head region the build script preserves). Placeholders
    # {{MISSING_ITEMS}} / {{MISSING_COUNT}} are filled at runtime by
    # missingPrompt.js.
    text = MISSING_TEMPLATE_MD.read_text(encoding="utf-8")
    if "{{MISSING_ITEMS}}" not in text or "{{MISSING_COUNT}}" not in text:
        raise SystemExit(
            "ERROR: prompts/r5-missing-items-prompt.md must carry both "
            "{{MISSING_ITEMS}} and {{MISSING_COUNT}} placeholders."
        )
    lines = ["// Missing-items scraper prompt — template (generated from prompts/r5-missing-items-prompt.md; edit the .md, not this)."]
    lines.append("var MISSING_ITEMS_PROMPT_TEMPLATE =")
    lines.append("  " + js_string_literal(text) + ";")
    return "\n".join(lines) + "\n"


# Regions whose source is generated by this script, not read from a file.
GENERATED = {"ratesXlsx": rates_xlsx_region, "missingTemplate": missing_template_region, "shellDocx": shell_docx_region}


def check_no_duplicate_declarations(out: str) -> None:
    """The HTML is one <script> scope: a top-level `function NAME` or
    `var NAME` declared twice silently shadows the first. That broke
    v0.4.12 once — ratesCalc.js defined u16le/u32le (ZIP writers) over
    extract.js's u16le/u32le (ZIP readers), which emptied readZip and
    broke .docx/.pdf extraction and the .xlsx upload. Fail the build
    on any duplicate top-level declaration instead of shipping it."""
    import collections
    # Only column-0 declarations are top-level in this file (function
    # bodies are indented); `var` inside a function is function-scoped
    # and may repeat the name harmlessly.
    names = re.findall(r"^function\s+([A-Za-z_$][\w$]*)\s*\(", out, re.M)
    dup_fns = {n: c for n, c in collections.Counter(names).items() if c > 1}
    varnames = re.findall(r"^var\s+([A-Za-z_$][\w$]*)\s*=", out, re.M)
    dup_vars = {n: c for n, c in collections.Counter(varnames).items() if c > 1}
    if dup_fns or dup_vars:
        raise SystemExit(
            "ERROR: duplicate top-level declarations in the built HTML: "
            f"functions={dup_fns or '{}'} vars={dup_vars or '{}'}. "
            "Rename one of them — see check_no_duplicate_declarations."
        )


def main() -> int:
    version = None
    if "--version" in sys.argv:
        version = sys.argv[sys.argv.index("--version") + 1]

    html = HTML.read_text(encoding="utf-8")
    # Locate every region start; each marker must occur exactly once.
    starts = {}
    for name, marker, _ in MARKERS:
        n = html.count(marker)
        if n != 1:
            print(f"ERROR: marker for {name} occurs {n} times (expected 1)", file=sys.stderr)
            return 1
        starts[name] = html.index(marker)
    if html.count(APP_MARKER) != 1:
        print("ERROR: app marker occurs != 1 times", file=sys.stderr)
        return 1
    app_start = html.index(APP_MARKER)

    ordered = sorted(starts.items(), key=lambda kv: kv[1])
    positions = [pos for _, pos in ordered] + [app_start]
    if positions != sorted(positions) or len(set(positions)) != len(positions):
        print("ERROR: regions out of order", file=sys.stderr)
        return 1

    parts = [html[: ordered[0][1]]]  # head: everything before the first region
    for i, (name, start) in enumerate(ordered):
        _, _, path = next(m for m in MARKERS if m[0] == name)
        if name in GENERATED:  # generated region (template, rates workbook)
            src = GENERATED[name]()
        else:
            src = path.read_text(encoding="utf-8")
            if not src.endswith("\n"):
                src += "\n"
        parts.append(src)
        parts.append("\n")  # blank line separating regions, as in the original
    parts.append(html[app_start:])  # app code to EOF
    out = "".join(parts)

    if version:
        # Labels carry a patch number ("v0.5.0"), so the pattern must
        # consume it — matching only "v0.4" would leave ".0" behind
        # ("v0.6.0.0"). Fixed 2026-11-08 (v0.4.8 build); generalized
        # to any version 2026-11-14 (v0.6.0 build). The optional
        # "-rc.N" suffix is consumed too (v0.11.4), so a second
        # --version run, or an rc.1 -> rc.2 bump, replaces the labels
        # instead of failing the n1/n2 count check.
        out, n1 = re.subn(r"R5 Generator v\d+\.\d+(?:\.\d+)?(?:-rc\.\d+)?(?= —)", lambda _: f"R5 Generator {version}", out)
        # The changelog is newest-first: only the FIRST "What's new"
        # entry is the current version's — the older entries are
        # history and must keep their version (v0.9.0 added the
        # v0.9.0 entry above the v0.8.0 one, which broke the old
        # count==1 expectation when --version replaced all of them).
        out, n2 = re.subn(r"What\\u2019s new \\u2014 v\d+\.\d+(?:\.\d+)?(?:-rc\.\d+)?", lambda _: f"What\\u2019s new \\u2014 {version}", out, count=1)
        if n1 != 2 or n2 != 1:
            print(f"ERROR: version labels replaced: footer/header={n1} (want 2), whats-new={n2} (want 1)", file=sys.stderr)
            return 1

    check_no_duplicate_declarations(out)
    HTML.write_text(out, encoding="utf-8")
    print(f"wrote {HTML} ({len(out.encode('utf-8'))} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
