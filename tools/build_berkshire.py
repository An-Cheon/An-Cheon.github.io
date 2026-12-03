#!/usr/bin/env python3
"""Build the multi-view Berkshire letters page.

Reads (never writes) the excerpt post in _posts/, joins it with the annotations
in tools/berkshire_tags.json and writes OUT: a post, so that it is listed in the
archives, but with the page layout and its own permalink.

    python tools/build_berkshire.py

After editing the post, run it again. Lightly reworded paragraphs keep their
annotations; new ones are listed and land under "未分类" until tagged.
"""
import glob
import hashlib
import html
import json
import os
import re
import sys
from urllib.parse import quote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAGS = os.path.join(ROOT, "tools", "berkshire_tags.json")
OUT = os.path.join(ROOT, "_posts", "Buffett", "2026-12-03-berkshire-letters.html")

SPECIAL = {  # section title -> (short label, permalink slug)
    "2014 伯克希尔的过去现在与未来": ("2014 五十周年", "buffett-special-2014-past-present-future"),
    "2014 副董事长的思考": ("2014 芒格", "buffett-special-2014-munger"),
    "2025 感恩节致辞": ("2025 感恩节", "buffett-special-2025-thanksgiving"),
}


def norm(s):
    return re.sub(r"[\W_]", "", s)


def key(s):
    return hashlib.sha1(norm(s).encode("utf-8")).hexdigest()[:10]


def grams(s, n=3):
    s = norm(s)
    return {s[i:i + n] for i in range(len(s) - n + 1)}


def similar(a, b):
    ga, gb = grams(a), grams(b)
    return len(ga & gb) / max(1, min(len(ga), len(gb)))


def source_path():
    found = glob.glob(os.path.join(ROOT, "_posts", "*Berkshire Hathaway Letters to Shareholders 1965*.md"))
    if len(found) != 1:
        sys.exit("expected exactly one source post, found: %r" % found)
    return found[0]


def plain(md):
    """Source paragraph -> displayed text (only backslash escapes are used)."""
    return re.sub(r"\\([\\`*_{}\[\]()#+.!-])", r"\1", md)


def parse(text):
    body = text.split("---", 2)[2]
    section, paras = None, []
    for block in re.split(r"\n\s*\n", body):
        block = block.strip()
        if not block or block.startswith("<!--"):
            continue
        if block.startswith("### "):
            section = block[4:].strip()
            continue
        paras.append({"sec": section, "text": plain(block), "key": key(block)})
    return paras


def letter_blocks(md):
    """Visible text of a letter, one string per rendered line."""
    out = []
    for line in md.replace("\r\n", "\n").split("---", 2)[2].split("\n"):
        line = re.sub(r"^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+\\?\.\s+)", "", line.strip())
        line = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", line)
        line = re.sub(r"<[^>]+>|\*\*|__", "", line)
        for cell in line.split("|"):
            if cell.strip():
                out.append(plain(cell.strip()))
    return out


def letters():
    """Full letters already on the site: year or special slug -> (url, lines)."""
    out = {}
    for path in glob.glob(os.path.join(ROOT, "_posts", "Buffett", "*.md")):
        m = re.match(r"\d+-\d+-\d+-(buffett-(?:berkshire-(\d{4})|special-.+))\.md$", os.path.basename(path))
        if m:
            with open(path, encoding="utf-8") as f:
                out[m[2] or m[1]] = ("/posts/%s/" % m[1], letter_blocks(f.read()))
    return out


# Browsers match a text fragment only on whole words, and Chinese has no spaces
# to mark them, so a snippet must start and end next to punctuation.
BREAK = re.compile(r"[，。；：！？、“”‘’（）《》—…\n]+")


def clauses(text):
    """(start, end) of every stretch of text between punctuation marks."""
    spans, at = [], 0
    for m in BREAK.finditer(text):
        spans.append((at, m.start()))
        at = m.end()
    spans.append((at, len(text)))
    return [(a, b) for a, b in spans if text[a:b].strip()]


# characters the site may render differently from the source
UNSAFE = re.compile(r"[\"'*_`\\]|--|\.\.")


def snippets(text):
    """Candidate snippets in reading order, shortest first, at most 60 characters."""
    sp = clauses(text)
    for i, (a, _) in enumerate(sp):
        for _, b in sp[i:]:
            part = text[a:b].strip()
            if len(part) > 60:
                break
            if len(part) >= 6 and not UNSAFE.search(part):
                yield part


def widen(line, part):
    """The part as it stands in the letter, stretched to the letter's own clause
    ends: an excerpt may have dropped a leading "But", leaving a mid-word start."""
    at = line.lower().index(part.lower())
    end = at + len(part)
    for a, b in clauses(line):
        if a <= at < b:
            at = a
        if a < end <= b:
            end = b
    return line[at:end].strip()


def deep_link(letter, text):
    """(url, how): link to the passage in the letter, tolerating edited wording.

    "exact": the excerpt's opening is there word for word; "partial": some later
    clause is; "similar": nothing matches, so the closest paragraph is used.
    """
    url, lines = letter
    page = "\n".join(lines).lower()
    mine = grams(text)
    score = [len(mine & grams(x)) / max(1, len(mine)) for x in lines]
    best = max(score)
    first = text[:clauses(text)[0][1]].strip()
    pick = how = None
    for part in snippets(text):
        if page.count(part.lower()) == 1:
            at = next((k for k, x in enumerate(lines) if part.lower() in x.lower()), None)
            # skip stray phrases that happen to occur in an unrelated paragraph
            if at is not None and (score[at] >= 0.3 or score[at] == best):
                wide = widen(lines[at], part)
                if len(wide) > 60 or UNSAFE.search(wide):
                    continue
                pick, how = wide, "exact" if part.startswith(first) else "partial"
                break
    if not pick:
        how = "similar"
        target = lines[score.index(best)]
        pick = next((x for x in snippets(target) if page.count(x.lower()) == 1), None)
    if not pick:
        return url, "page"
    return url + "#:~:text=" + quote(pick, safe="").replace("-", "%2D"), how


def attach_tags(paras, tags):
    """Give every paragraph its annotation; carry tags over small rewordings."""
    items = {it["k"]: it for it in tags["items"]}
    used = {p["key"] for p in paras if p["key"] in items}
    for p in paras:
        p["tag"] = items.get(p["key"])
    remap, moved, new = {}, [], []
    for p in paras:
        if p["tag"]:
            continue
        cand = [(similar(it["x"], p["text"]), it) for it in tags["items"]
                if it["k"] not in used and it["s"] == p["sec"]]
        best = max(cand, key=lambda c: c[0], default=(0, None))
        if best[0] >= 0.5:
            p["tag"] = best[1]
            used.add(best[1]["k"])
            remap[best[1]["k"]] = p["key"]
            moved.append(p)
        else:
            p["tag"] = {"t": "Z1"}
            new.append(p)
    gone = [it for it in tags["items"] if it["k"] not in used]
    return remap, moved, new, gone


def main():
    src = source_path()
    with open(src, "rb") as f:
        raw = f.read()
    paras = parse(raw.decode("utf-8").replace("\r\n", "\n"))
    with open(TAGS, encoding="utf-8") as f:
        tags = json.load(f)
    remap, moved, new, gone = attach_tags(paras, tags)

    pos = {}
    for i, p in enumerate(paras):
        pos.setdefault(p["key"], i)
    find = lambda k: pos.get(remap.get(k, k))

    # paragraphs that only make sense together become one unit
    unit_of, units = {}, []
    joined = {}
    for ks in tags["blocks"]:
        idx = sorted(i for i in map(find, ks) if i is not None)
        if len(idx) > 1 and idx == list(range(idx[0], idx[-1] + 1)):
            joined[idx[0]] = idx
    i = 0
    while i < len(paras):
        idx = joined.get(i, [i])
        for j in idx:
            unit_of[j] = len(units)
        units.append(idx)
        i = idx[-1] + 1

    groups, ingroup = [], {}
    for g in tags["groups"]:
        members = sorted({unit_of[j] for j in map(find, g["m"]) if j is not None})
        clash = [m for m in members if m in ingroup]
        if clash:
            sys.exit("unit in two groups: %s / %s" % (g["name"], paras[units[clash[0]][0]]["text"][:30]))
        if len(members) < 2:
            continue
        for m in members:
            ingroup[m] = len(groups)
        rep = find(g["rep"]) if g.get("rep") else None
        groups.append({"name": g["name"], "level": g["level"],
                       "rep": paras[units[unit_of[rep]][0]]["key"] if rep is not None else ""})

    ents = [(e["name"], re.compile(e["re"])) for e in tags["entities"]]
    full = letters()
    rows, sec, links = [], None, {}
    for u, idx in enumerate(units):
        head = paras[idx[0]]
        year = head["sec"][:4]
        if head["sec"] != sec:
            sec = head["sec"]
            label = SPECIAL[sec][0] if sec in SPECIAL else year
            rows.append('<div class="bk-y" data-l="%s">%s</div>' % (html.escape(label), html.escape(sec)))
        label, slug = SPECIAL.get(sec, (year, year))
        texts = [paras[j]["text"] for j in idx]
        joined_text = "\n".join(texts)
        tag = head["tag"]
        code = tag["t"].split("/")
        e = [str(n) for n, (_, rx) in enumerate(ents) if rx.search(joined_text)]
        e += [str(n) for n, (name, _) in enumerate(ents) if name in tag.get("e", []) and str(n) not in e]
        attrs = ['data-y="%s"' % year, 'data-l="%s"' % html.escape(label), 'data-t="%s"' % code[0]]
        if len(code) > 1:
            attrs.append('data-u="%s"' % code[1])
        if e:
            attrs.append('data-e="%s"' % " ".join(e))
        if u in ingroup:
            attrs.append('data-g="%d"' % ingroup[u])
        if tag.get("by"):
            attrs.append('data-by="%s"' % tag["by"])
        if slug in full:
            url, how = deep_link(full[slug], texts[0])
            if how == "page":  # a bare heading: aim at the paragraph below it
                url, how = deep_link(full[slug], joined_text)
            links[how] = links.get(how, 0) + 1
            attrs.append('data-h="%s"' % html.escape(url))
        body = "".join("<p>%s</p>" % html.escape(t, quote=False).replace("\n", "<br>") for t in texts)
        rows.append('<div class="bk-u" id="b%s" %s>%s</div>' % (head["key"], " ".join(attrs), body))

    topics = tags["topics"] + ([{"id": "Z", "name": "未分类", "subs": {"Z1": "待归类"}}] if new else [])
    meta = {"topics": topics, "entities": [n for n, _ in ents], "groups": groups, "paras": len(paras)}
    secs = list(dict.fromkeys(p["sec"] for p in paras))
    special = [s for s in secs if s in SPECIAL]
    named = " · ".join('<a href="%s">%s</a>' % (full[SPECIAL[s][1]][0], html.escape(s))
                       if SPECIAL[s][1] in full else html.escape(s) for s in special)
    intro = "<span>收录 %d 封股东信与 %d 封特别信，共 %d 段摘录</span><span>特别信：%s</span>" % (
        len(secs) - len(special), len(special), len(paras), named)
    page = TEMPLATE.replace("@@INTRO@@", intro).replace("@@META@@", json.dumps(meta, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")) \
        .replace("@@N@@", str(len(paras))).replace("@@ROWS@@", "\n".join(rows))
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(page)

    # verify: every source paragraph is on the page, in order, unchanged
    shown = [html.unescape(x.replace("<br>", "\n")) for x in
             re.findall(r"<p>(.*?)</p>", page.split('id="bk-src"', 1)[1], re.S)]
    if shown != [p["text"] for p in paras]:
        sys.exit("VERIFY FAILED: page text differs from source")
    with open(src, "rb") as f:
        if f.read() != raw:
            sys.exit("VERIFY FAILED: source post changed")

    print("%d paragraphs, %d units, %d groups (%d units grouped), letter links %s -> %s"
          % (len(paras), len(units), len(groups), len(ingroup), links, os.path.basename(OUT)))
    for title, lst in (("reworded, tags kept", moved), ("NEW, needs a tag in berkshire_tags.json", new)):
        for p in lst:
            print("  %s: [%s] %s %s" % (title, p["key"], p["sec"][:4], p["text"][:40]))
    for it in gone:
        print("  removed from post: [%s] %s %s" % (it["k"], it["s"][:4], it["x"][:40]))


TEMPLATE = """---
layout: page
title: "Berkshire Hathaway Letters to Shareholders 1965–2024 & 3 Special Letters"
permalink: /buffett/berkshire/
categories: [Buffett Letters, Berkshire]
tags: [buffett, value-investing]
description: 伯克希尔股东信与三封特别信的摘录，共 @@N@@ 段，可按主题、年份、观点演变、公司与人物切换查看。
excerpt: 伯克希尔股东信与三封特别信的摘录，共 @@N@@ 段。
toc: false
---
{% raw %}<link rel="stylesheet" href="/assets/css/berkshire-letters.css">
<header class="bk-head">
<h1 data-toc-skip>Berkshire Hathaway Letters to Shareholders <span>1965–2024</span> <span>&amp; 3 Special Letters</span></h1>
<div class="bk-intro">
@@INTRO@@
</div>
</header>
<noscript><p>开启 JavaScript 后可按主题、观点演变、公司人物查看；下面是按年份排列的全部 @@N@@ 段摘录。</p></noscript>
<div id="bk-app" hidden></div>
<div id="bk-src">
@@ROWS@@
</div>
<script type="application/json" id="bk-meta">@@META@@</script>
<script src="/assets/js/berkshire-letters.js" defer></script>{% endraw %}
"""

if __name__ == "__main__":
    main()
