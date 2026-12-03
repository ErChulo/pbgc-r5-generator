#!/usr/bin/env python3
"""Strict .docx package/structure checker: things that make Word refuse or repair a file.
Usage: docxcheck.py file.docx [...]   Exit 1 if any file FAILs."""
import sys, zipfile, posixpath, re
from lxml import etree

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PR = "http://schemas.openxmlformats.org/package/2006/relationships"
CT = "http://schemas.openxmlformats.org/package/2006/content-types"
WP = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
OFFDOC = R + "/officeDocument"
MAIN_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
MAIN_MACRO = "application/vnd.ms-word.document.macroEnabled.main+xml"
w = lambda t: "{%s}%s" % (W, t)
PARSER = etree.XMLParser(resolve_entities=False, no_network=True, huge_tree=True)


def rels_name(part):
    d, b = posixpath.split(part)
    return posixpath.join(d, "_rels", b + ".rels")


def resolve(src_part, target):
    if target.startswith("/"):
        return target[1:]
    return posixpath.normpath(posixpath.join(posixpath.dirname(src_part), target))


def check(path):
    err = []
    try:
        z = zipfile.ZipFile(path)
    except Exception as e:
        return ["not a zip: %s" % e]
    names = z.namelist()
    if len(names) != len(set(names)):
        err.append("duplicate zip entries")
    lower = {}
    for n in names:
        if n.lower() in lower and lower[n.lower()] != n:
            err.append("zip entries differ only by case: %s / %s" % (n, lower[n.lower()]))
        lower[n.lower()] = n
    if any(n.endswith("/") for n in names):
        err.append("folder entries in zip")
    if z.testzip() is not None:
        err.append("CRC error in zip")
    files = set(n for n in names if not n.endswith("/"))

    # every XML part well-formed (also catches illegal control chars)
    trees = {}
    for n in files:
        if n.endswith(".xml") or n.endswith(".rels"):
            data = z.read(n)
            try:
                trees[n] = etree.fromstring(data, PARSER)
            except etree.XMLSyntaxError as e:
                err.append("%s not well-formed: %s" % (n, e))
    if err:
        return err

    # content types
    ct = trees.get("[Content_Types].xml")
    if ct is None:
        return err + ["no [Content_Types].xml"]
    defaults = {e.get("Extension").lower(): e.get("ContentType") for e in ct.iter("{%s}Default" % CT)}
    overrides = {}
    for e in ct.iter("{%s}Override" % CT):
        pn = e.get("PartName").lstrip("/")
        if pn in overrides:
            err.append("duplicate Override %s" % pn)
        overrides[pn] = e.get("ContentType")
        if pn not in files:
            err.append("Override for missing part /%s" % pn)
    def ctype(p):
        if p in overrides:
            return overrides[p]
        return defaults.get(p.rsplit(".", 1)[-1].lower()) if "." in p else None
    for n in files:
        if n == "[Content_Types].xml" or n.startswith("[trash]/"):
            continue
        if ctype(n) is None:
            err.append("no content type for /%s" % n)

    # relationships
    if "_rels/.rels" not in trees:
        return err + ["no _rels/.rels"]
    rels = {}  # source part -> {id: (type, abs target or None)}
    for n, t in trees.items():
        if not n.endswith(".rels"):
            continue
        d = posixpath.dirname(posixpath.dirname(n))
        src = posixpath.join(d, posixpath.basename(n)[:-5]) if n != "_rels/.rels" else ""
        m = {}
        for r in t.iter("{%s}Relationship" % PR):
            rid, typ, tgt = r.get("Id"), r.get("Type"), r.get("Target")
            if rid in m:
                err.append("%s duplicate rel Id %s" % (n, rid))
            if r.get("TargetMode") == "External":
                m[rid] = (typ, None)
                continue
            a = resolve(src or "x", tgt) if src else resolve("x", tgt)
            if a not in files:
                err.append("%s: %s -> missing part %s" % (n, rid, a))
            m[rid] = (typ, a)
        if src and src not in files:
            err.append("rels file for missing part %s" % src)
        rels[src] = m
    main = [a for (typ, a) in rels.get("", {}).values() if typ == OFFDOC]
    if len(main) != 1:
        return err + ["_rels/.rels must have exactly one officeDocument rel (has %d)" % len(main)]
    main = main[0]
    # parts not reachable from the package root (Word ignores them; their content is lost)
    seen, todo = set(), [""]
    while todo:
        src = todo.pop()
        for (typ, a) in rels.get(src, {}).values():
            if a and a not in seen:
                seen.add(a); todo.append(a)
    for n in sorted(files):
        if n.endswith(".rels") or n == "[Content_Types].xml" or n.startswith("[trash]/"):
            continue
        if n not in seen:
            err.append("WARN: part /%s is not referenced by any relationship (Word ignores it)" % n)
    mct = ctype(main)
    if mct not in (MAIN_DOCX,):
        err.append("main part content type is %r (Word refuses .docx unless %s)" % (mct, MAIN_DOCX))

    # every r:* attribute resolves in that part's rels
    for n, t in trees.items():
        if n.endswith(".rels") or n == "[Content_Types].xml":
            continue
        m = rels.get(n, {})
        for el in t.iter():
            for k, v in el.attrib.items():
                if k.startswith("{%s}" % R) and v not in m:
                    err.append("%s: %s=%s has no relationship" % (n, k.split('}')[1], v))

    # WordprocessingML structure in main, headers, footers, footnotes, endnotes, comments
    story = [p for p in trees if p.startswith("word/") and re.search(r"(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$", p)]
    docpr = {}
    for n in story:
        t = trees[n]
        for tc in t.iter(w("tc")):
            kids = [c for c in tc if isinstance(c.tag, str) and c.tag != w("tcPr")]
            blocks = [c for c in kids if c.tag in (w("p"), w("tbl"), w("sdt"), w("customXml"))]
            if not blocks or blocks[-1].tag != w("p") and blocks[-1].tag != w("sdt"):
                err.append("%s: table cell must end with a paragraph" % n)
                break
        for tbl in t.iter(w("tbl")):
            if tbl.find(w("tblGrid")) is None:
                err.append("%s: table without tblGrid" % n); break
            if tbl.find(w("tr")) is None and not tbl.findall(".//" + w("tr")):
                err.append("%s: table without rows" % n); break
        for tr in t.iter(w("tr")):
            if not tr.findall(".//" + w("tc")):
                err.append("%s: row without cells" % n); break
        for p in t.iter(w("p")):
            ch = [c for c in p if isinstance(c.tag, str)]
            if any(c.tag == w("pPr") for c in ch[1:]):
                err.append("%s: pPr not first in paragraph" % n); break
        for r in t.iter(w("r")):
            ch = [c for c in r if isinstance(c.tag, str)]
            if any(c.tag == w("rPr") for c in ch[1:]):
                err.append("%s: rPr not first in run" % n); break
        for p in t.iter(w("p")):
            if p.find(".//" + w("p")) is not None and p.find(".//" + w("txbxContent")) is None:
                err.append("%s: paragraph nested in paragraph" % n); break
        # fields balanced
        depth = 0; bad = False
        for fc in t.iter(w("fldChar")):
            ty = fc.get(w("fldCharType"))
            if ty == "begin": depth += 1
            elif ty == "end":
                depth -= 1
                if depth < 0: bad = True
        if bad or depth != 0:
            err.append("%s: unbalanced complex fields (depth %d)" % (n, depth))
        # bookmarks
        starts = [b.get(w("id")) for b in t.iter(w("bookmarkStart"))]
        ends = set(b.get(w("id")) for b in t.iter(w("bookmarkEnd")))
        if len(starts) != len(set(starts)):
            err.append("%s: duplicate bookmarkStart ids" % n)
        names = [b.get(w("name")) for b in t.iter(w("bookmarkStart"))]
        if len(names) != len(set(names)):
            err.append("%s: duplicate bookmark names" % n)
        if set(starts) - ends:
            err.append("%s: bookmarkStart without bookmarkEnd %s" % (n, sorted(set(starts) - ends)[:5]))
        for d in t.iter("{%s}docPr" % WP):
            docpr.setdefault(d.get("id"), []).append(n)
        # text over 32767 per w:t is legal in Word; no check.
    dup = [k for k, v in docpr.items() if len(v) > 1]
    if dup:
        err.append("duplicate wp:docPr id(s) %s" % dup[:5])
    doc = trees.get(main)
    if doc is not None:
        body = doc.find(w("body"))
        if body is None:
            err.append("document has no body")
        else:
            kids = [c for c in body if isinstance(c.tag, str)]
            sp = [i for i, c in enumerate(kids) if c.tag == w("sectPr")]
            if sp and sp != [len(kids) - 1]:
                err.append("body sectPr not last")
    # numbering references
    num = trees.get("word/numbering.xml")
    numids = set()
    absids = set()
    if num is not None:
        numids = set(e.get(w("numId")) for e in num.findall(w("num")))
        absids = set(e.get(w("abstractNumId")) for e in num.findall(w("abstractNum")))
        for e in num.findall(w("num")):
            a = e.find(w("abstractNumId"))
            if a is not None and a.get(w("val")) not in absids:
                err.append("numbering: num %s -> missing abstractNum %s" % (e.get(w("numId")), a.get(w("val"))))
    used = set()
    for n in story + ["word/styles.xml"]:
        if n in trees:
            for e in trees[n].iter(w("numId")):
                used.add(e.get(w("val")))
    miss = sorted(u for u in used if u not in numids and u != "0")
    if miss:
        err.append("numId(s) used but not defined: %s" % miss[:8])
    # styles referenced exist (Word tolerates; report as warning-free check of style ids duplication)
    st = trees.get("word/styles.xml")
    if st is not None:
        ids = [s.get(w("styleId")) for s in st.findall(w("style"))]
        d = sorted(set(i for i in ids if ids.count(i) > 1))
        if d:
            err.append("styles.xml duplicate styleId %s" % d[:5])
    return err


def main():
    failed = False
    for p in sys.argv[1:]:
        e = check(p)
        hard = [x for x in e if not x.startswith("WARN:")]
        if not hard and e:
            print("OK*  %s" % p)
            for x in e: print("   - " + x)
        elif e:
            failed = True
            print("FAIL %s" % p)
            for x in e[:25]:
                print("   - " + x)
            if len(e) > 25:
                print("   ... %d more" % (len(e) - 25))
        else:
            print("OK   %s" % p)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
