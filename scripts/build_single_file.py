#!/usr/bin/env python3
"""Rebuild r5-generator.html (the single-file office deliverable) from the
source modules.

The HTML is one <script> with embedded regions, in order:
  1. compromise.js (minified, vendored — never touched by this script)
  2. lexicon.js   (packages/module-1-r5/src/lexicon.js)
  3. scrape.js   (packages/module-1-r5/src/scrape.js)
  4. extract.js  (packages/module-1-r5/src/extract.js)
  5. flexImport.js (packages/module-1-r5/src/flexImport.js)
  6. app code    (the rest of the HTML — never touched by this script)

Each region starts at a unique marker line (the first line of its source
file) and ends just before the next region's marker. This script replaces
regions 2–5 with the current source files and leaves everything else
byte-for-byte identical. Run from the repo root:

  python3 scripts/build_single_file.py [--version V]

--version bumps the four "v0.4" labels (footer, app header comment,
"What's new") to V; without it the labels are left alone.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML = ROOT / "r5-generator.html"
LEXICON = ROOT / "packages/module-1-r5/src/lexicon.js"
SCRAPE = ROOT / "packages/module-1-r5/src/scrape.js"
EXTRACT = ROOT / "packages/module-1-r5/src/extract.js"
FLEXIMPORT = ROOT / "packages/module-1-r5/src/flexImport.js"

MARKERS = [
    ("lexicon", "// PBGC lexicon / \"world objects\" for compromise.js.", LEXICON),
    ("scrape", "// Deterministic R5 scraper — plain JavaScript, no modules, no fetch.", SCRAPE),
    ("extract", "// Document text extraction — plain JavaScript, no modules, no fetch,", EXTRACT),
    ("flexImport", "// Flexible JSON import — plain JavaScript, no modules, no fetch.", FLEXIMPORT),
]
APP_MARKER = "/* R5 Generator v"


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
    if not (ordered[0][1] < ordered[1][1] < ordered[2][1] < ordered[3][1] < app_start):
        print("ERROR: regions out of order", file=sys.stderr)
        return 1

    parts = [html[: ordered[0][1]]]  # head: everything before lexicon
    for i, (name, start) in enumerate(ordered):
        _, _, path = next(m for m in MARKERS if m[0] == name)
        src = path.read_text(encoding="utf-8")
        if not src.endswith("\n"):
            src += "\n"
        parts.append(src)
        parts.append("\n")  # blank line separating regions, as in the original
    parts.append(html[app_start:])  # app code to EOF
    out = "".join(parts)

    if version:
        # Labels carry a patch number ("v0.4.7"), so the pattern must
        # consume it — matching only "v0.4" would leave ".7" behind
        # ("v0.4.8.7"). Fixed 2026-11-08 (v0.4.8 build).
        out, n1 = re.subn(r"R5 Generator v0\.4(?:\.\d+)?(?= —)", lambda _: f"R5 Generator {version}", out)
        out, n2 = re.subn(r"What\\u2019s new \\u2014 v0\.4(?:\.\d+)?", lambda _: f"What\\u2019s new \\u2014 {version}", out)
        if n1 != 2 or n2 != 1:
            print(f"ERROR: version labels replaced: footer/header={n1} (want 2), whats-new={n2} (want 1)", file=sys.stderr)
            return 1

    HTML.write_text(out, encoding="utf-8")
    print(f"wrote {HTML} ({len(out.encode('utf-8'))} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
