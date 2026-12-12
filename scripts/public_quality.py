"""Read-only public SEO, syntax and high-confidence secret checks. No matched secret values are logged."""
import ast
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from public_site import ROOT, BASE, pages, local_path

class Metadata(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta = {}
        self.title = False
        self.missing_alt = 0
        self.images = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title":
            self.title = True
        if tag == "meta":
            key = a.get("property") or a.get("name")
            if key:
                self.meta[key.lower()] = a.get("content", "")
        if tag == "img":
            self.missing_alt += "alt" not in a
    handle_startendtag = handle_starttag

PATTERNS = {
    "private key header": re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"),
    "GitHub token": re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b"),
    "AWS access key ID": re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    "Slack token": re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{15,}\b"),
    "live Stripe secret": re.compile(r"\bsk_live_[A-Za-z0-9]{16,}\b"),
    "possible US social security number": re.compile(r"(?i)\b(?:ssn|social security(?: number)?)\s*[:=]\s*[\"']?\d{3}-\d{2}-\d{4}\b"),
    "possible embedded password": re.compile(r"(?i)\b(?:password|passwd)\s*[:=]\s*[\"'][^\"'\s]{12,}[\"']"),
}
def main():
    errors, warnings = [], []
    scope = set(pages()) | {"preview.html", "scripts/archive-stats.js", "photo-catalog.json"}
    for path in sorted(scope):
        f = ROOT / path
        if not f.is_file():
            errors.append(f"{path}: missing public file")
            continue
        raw = f.read_text(encoding="utf-8")
        for label, pattern in PATTERNS.items():
            if pattern.search(raw):
                errors.append(f"{path}: possible {label}; review privately (value omitted)")
        if not path.endswith(".html"):
            continue
        doc = Metadata()
        doc.feed(raw)
        if not doc.title:
            errors.append(f"{path}: missing title")
        if not doc.meta.get("description", "").strip():
            errors.append(f"{path}: missing meta description")
        if doc.missing_alt:
            warnings.append(f"{path}: {doc.missing_alt} image(s) missing alt attribute")
        if path == "preview.html":
            if "Quinns-headshot.jpg" in (doc.meta.get("og:image", "") + doc.meta.get("twitter:image", "")):
                errors.append(f"{path}: outdated social preview")
        for key in ("og:title", "og:description", "og:url", "twitter:card"):
            if not doc.meta.get(key):
                warnings.append(f"{path}: missing {key}")
        if doc.meta.get("twitter:card") == "summary_large_image":
            for key in ("og:image", "twitter:image"):
                value = doc.meta.get(key, "")
                if not value:
                    warnings.append(f"{path}: missing {key}")
                    continue
                target = local_path(value, path)
                if not value.startswith(BASE + "images/") or not target or not (ROOT / target).is_file():
                    errors.append(f"{path}: invalid local {key}")
            if not doc.meta.get("og:image:alt"):
                warnings.append(f"{path}: missing social image description")
    for f in sorted((ROOT / "scripts").glob("*.py")):
        try:
            ast.parse(f.read_text(encoding="utf-8"), filename=f.name)
        except SyntaxError as exc:
            errors.append(f"scripts/{f.name}: syntax error on line {exc.lineno}")
    for warning in warnings:
        print("REVIEW:", warning)
    for error in errors:
        print("ERROR:", error, file=sys.stderr)
    print(f"Checked {len(scope)} public files; {len(warnings)} review items, {len(errors)} blocking issues.")
    return bool(errors)
if __name__ == "__main__":
    sys.exit(main())
