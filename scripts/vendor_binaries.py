"""One shared loader for the vendored binary files (R2, v0.11.4).

Same semantics as scripts/build_single_file.py: the binary first,
then the committed .b64 text copy (the pushable form — the GitHub
snapshot connector is UTF-8-only), then a SHA-256 gate. A mismatch
is a hard error, never silently substituted bytes.
"""

import base64
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

SHELL_DOCX_SHA256 = "415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee"
RATES_XLSX_SHA256 = "cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20"


def load_vendor_binary(binary_rel, b64_rel, sha256, label):
    binary_path = ROOT / binary_rel
    if binary_path.exists():
        raw = binary_path.read_bytes()
    else:
        b64_path = ROOT / b64_rel
        if not b64_path.exists():
            raise SystemExit(f"{label}: neither {binary_rel} nor {b64_rel} exists.")
        raw = base64.b64decode("".join(b64_path.read_text().split()))
    digest = hashlib.sha256(raw).hexdigest()
    if digest != sha256:
        raise SystemExit(
            f"{label}: SHA-256 mismatch: got {digest}, want {sha256}. "
            "Refusing to use a different file."
        )
    return raw


def load_shell_docx():
    """The approved Plan Summary shell, copy B (v0.6.0)."""
    return load_vendor_binary(
        "vendor/Plan_Summary_Shell.docx",
        "vendor/plan-summary-shell.docx.b64",
        SHELL_DOCX_SHA256,
        "Plan Summary shell (.docx)",
    )


def load_rates_xlsx():
    """The PBGC rates calculator workbook, v1.1.2."""
    return load_vendor_binary(
        "vendor/pbgc-rates-r5-header-v1.1.2.xlsx",
        "vendor/pbgc-rates-r5-header-v1.1.2.xlsx.b64",
        RATES_XLSX_SHA256,
        "rates calculator workbook (.xlsx)",
    )
