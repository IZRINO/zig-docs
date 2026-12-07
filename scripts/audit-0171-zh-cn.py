"""One-off check of the Zig 0.17.1 Chinese audit against the English baseline."""

import argparse
import json
import re
from collections import Counter, defaultdict
from html import unescape
from html.parser import HTMLParser
from itertools import zip_longest
from pathlib import Path


CONTENT = Path(__file__).resolve().parents[1] / "content" / "0.17.1"
REFERENCE_TAGS = {"h2", "h3", "h4", "p", "li", "td", "th", "pre", "code", "a"}
BREAK_TAGS = (REFERENCE_TAGS - {"code", "a"}) | {"figcaption", "br"}
CN_IN_HREF = re.compile(
    r"[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\ufe10-\ufe19"
    r"\ufe30-\ufe4f\uff00-\uffef\U00020000-\U000323af“”‘’…—]"
)
PLACEHOLDER = re.compile(r"</?\d+/?\s*>")
SLASH_PARAGRAPH = re.compile(r"<p(?:\s[^>]*)?>/ ")
FORBIDDEN = ("人口计数", "另见Zig", "减 1会", "必须为 >=", "Emitted print Function")
QUOTED = r'"(?:\\[\s\S]|[^"\\\n])*"' r"|'(?:\\[\s\S]|[^'\\\n])*'"
LINE_COMMENT = r"(?P<line>//(?:!|/+)?)[^\n]*"
CODE_COMMENTS = {
    "zig": re.compile(r"\\\\[^\n]*|" + QUOTED + "|" + LINE_COMMENT),
    "c": re.compile(QUOTED + r"|(?P<block>/\*[\s\S]*?\*/)|" + LINE_COMMENT),
}


class Markup(HTMLParser):
    def __init__(self, html, reference):
        super().__init__(convert_charrefs=True)
        self.reference = reference
        self.tags = Counter()
        self.ids = Counter()
        self.hrefs = Counter()
        self.external = Counter()
        self.code_literals = Counter()
        self.blocks = []
        self.text = []
        self.pre = None
        self.literal = None
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in REFERENCE_TAGS:
            self.tags[tag] += 1
        if "id" in attrs:
            self.ids[attrs["id"]] += 1
        href = attrs.get("href")
        if href is not None:
            self.hrefs[href] += 1
            if tag == "a" and self.pre is None and href.lower().startswith(
                ("https://", "http://")
            ):
                self.external[href] += 1
        if tag == "pre":
            self.pre = (attrs.get("data-language"), [])
        if tag == "span" and self.pre is not None and attrs.get("class") == "tok-str":
            self.literal = []
        if tag in BREAK_TAGS:
            self.text.append("\n")

    def handle_endtag(self, tag):
        if tag == "pre" and self.pre is not None:
            if self.reference:
                language, text = self.pre
                self.blocks.append((language, "".join(text)))
            self.pre = None
        if tag == "span" and self.literal is not None:
            value = "".join(self.literal)
            if "\ufffd" in value or PLACEHOLDER.search(value):
                self.code_literals[value] += 1
            self.literal = None

    def handle_data(self, text):
        self.text.append(text)
        if self.reference and self.pre is not None:
            self.pre[1].append(text)
        if self.literal is not None:
            self.literal.append(text)


def mask_comment_text(language, code, grammar):
    # This checks source lines (including whitespace) in addition to, not in
    # place of, the repository's Zig WASM token check in validate-content.mjs.
    if grammar:
        return re.sub(
            r"^# .*$",
            lambda m: "# " + " ".join(re.findall(r"https?://\S+", m[0])),
            code,
            flags=re.MULTILINE,
        )
    if language not in CODE_COMMENTS:
        return code  # This includes commands and compiler output.

    def mask(match):
        if match["line"] is not None:
            return match["line"]
        if language == "c" and match["block"] is not None:
            return "/*" + "\n" * match[0].count("\n") + "*/"
        return match[0]

    return CODE_COMMENTS[language].sub(mask, code)


def heading_ids(page):
    return [(heading["depth"], heading["slug"]) for heading in page["headings"]]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--content", type=Path, default=CONTENT)
    parser.add_argument("--details", type=int, default=8)
    args = parser.parse_args()
    en, zh = (args.content / lang for lang in ("en", "zh-cn"))
    findings = defaultdict(Counter)
    totals = Counter()

    def record(category, label, count=1):
        if count:
            findings[category][label] += count

    def read(path, want):
        try:
            value = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(value, want):
                raise ValueError(f"expected {want.__name__}")
            return value
        except (OSError, ValueError) as error:
            record("Invalid JSON", f"{path}: {error}")
            return want()

    manifests = []
    file_sets = []
    for directory in (en, zh):
        manifest = read(directory / "manifest.json", list)
        entries = {page["file"]: page for page in manifest}
        manifests.append(entries)
        actual = {
            path.relative_to(directory).as_posix() for path in directory.rglob("*.json")
        } - {"manifest.json"}
        file_sets.append(actual)
        record("Manifest mismatches", directory.name, len(manifest) - len(entries))
        for name in sorted(actual ^ entries.keys()):
            record("Manifest mismatches", f"{directory.name}/{name}")
    for name in sorted(file_sets[0] ^ file_sets[1]):
        record("Bilingual file mismatches", name)

    for name in sorted(file_sets[0] & file_sets[1]):
        english, chinese = [read(directory / name, dict) for directory in (en, zh)]
        if not english or not chinese:
            continue
        is_reference = name.startswith("reference/")
        totals["reference pages" if is_reference else "standard library pages"] += 1
        for index, page in enumerate((english, chinese)):
            entry = manifests[index].get(name, {})
            metadata = {key: value for key, value in page.items() if key != "html"}
            if metadata != entry:
                record("Manifest mismatches", f"{('en', 'zh-cn')[index]}/{name}")
        if english["id"] != chinese["id"] or english["kind"] != chinese["kind"]:
            record("Bilingual file mismatches", name)
        if heading_ids(english) != heading_ids(chinese):
            record("Heading depth/slug mismatches", name)
        if english.get("symbols") != chinese.get("symbols"):
            record("Standard library symbol mismatches", name)
        totals["headings"] += len(chinese["headings"])
        totals["symbols"] += len(chinese.get("symbols", ()))
        left, right = [
            Markup(page["html"], is_reference) for page in (english, chinese)
        ]
        totals["HTML IDs"] += right.ids.total()
        totals["hrefs"] += right.hrefs.total()
        if left.ids != right.ids or any(n != 1 for n in right.ids.values()):
            record("HTML ID mismatches", name)
        for href, count in right.hrefs.items():
            if CN_IN_HREF.search(href):
                record("CJK/full-width characters in href", f"{name}: {href}", count)
            if "/zig-docs/en/" in href:
                record("English site hrefs in Chinese pages", f"{name}: {href}", count)
        html = chinese["html"]
        source_text = unescape(html)
        # Do not treat byte-for-byte shared code literals such as "�" and
        # the assembly operand 4<0> as introduced translation defects.
        shared_literals = left.code_literals & right.code_literals
        actual_replacements = source_text.count("\ufffd")
        preserved_replacements = sum(
            value.count("\ufffd") * n for value, n in shared_literals.items()
        )
        actual_placeholders = len(PLACEHOLDER.findall(source_text))
        preserved_placeholders = sum(
            len(PLACEHOLDER.findall(value)) * n for value, n in shared_literals.items()
        )
        totals["original U+FFFD literal occurrences"] += preserved_replacements
        totals["original placeholder-like literal occurrences"] += preserved_placeholders
        record(
            "Unexpected replacement characters", name,
            actual_replacements - preserved_replacements,
        )
        record(
            "Leaked numbered placeholders", name,
            actual_placeholders - preserved_placeholders,
        )
        text = "".join(right.text)
        for phrase in FORBIDDEN:
            record("Known defective wording", f"{name}: {phrase}", text.count(phrase))

        if is_reference:
            if left.tags != right.tags:
                record("Reference tag count mismatches", name)
            translation = chinese.get("translation", {})
            total = translation.get("total")
            if not isinstance(total, int) or total != translation.get("translated"):
                record("Incomplete reference translation coverage", name)
            else:
                totals["reference translation units"] += total
            if len(left.blocks) != len(right.blocks):
                record("Code block count mismatches", name)
            for block, ((lang, original), (localized_lang, localized)) in enumerate(
                zip(left.blocks, right.blocks), 1
            ):
                totals["reference code blocks"] += 1
                if lang != localized_lang:
                    record("Code block language mismatches", f"{name} block {block}")
                grammar = name == "reference/Appendix.json" and lang == "text"
                language = lang or (
                    "zig" if name == "reference/Builtin-Functions.json" else None
                )
                original = mask_comment_text(language, original, grammar)
                localized = mask_comment_text(language, localized, grammar)
                for line, (before, after) in enumerate(
                    zip_longest(original.split("\n"), localized.split("\n")), 1
                ):
                    if before != after:
                        record(
                            "Non-comment code line differences",
                            f"{name} block {block}, line {line}",
                        )
        else:
            totals["English standard library external links"] += left.external.total()
            for href, count in (left.external - right.external).items():
                record("Missing standard library external links", f"{name}: {href}", count)
            extra = len(SLASH_PARAGRAPH.findall(html)) - len(
                SLASH_PARAGRAPH.findall(english["html"])
            )
            record("Extra slash-prefixed documentation paragraphs", name, max(extra, 0))

    print("Checked Zig 0.17.1 Chinese content against English:")
    for label, count in totals.items():
        print(f"  {label}: {count:,}")
    for category in (
        "Invalid JSON",
        "Manifest mismatches",
        "Bilingual file mismatches",
        "Heading depth/slug mismatches",
        "Standard library symbol mismatches",
        "HTML ID mismatches",
        "CJK/full-width characters in href",
        "Missing standard library external links",
        "Extra slash-prefixed documentation paragraphs",
        "Reference tag count mismatches",
        "Code block count mismatches",
        "Code block language mismatches",
        "Non-comment code line differences",
        "Incomplete reference translation coverage",
        "Unexpected replacement characters",
        "Leaked numbered placeholders",
        "English site hrefs in Chinese pages",
        "Known defective wording",
    ):
        hits = findings[category]
        print(f"{'FAIL' if hits else 'PASS'} {category}: {hits.total()}")
        for label, count in hits.most_common(args.details):
            print(f"  [{count}] {label}")
    return int(any(findings.values()))


if __name__ == "__main__":
    raise SystemExit(main())
