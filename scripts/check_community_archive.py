"""Validate reviewed spotlight index and local-only submission intake."""
import json
import re
import sys
from public_site import ROOT, pages, Page

def main():
    data = json.loads((ROOT / "department-spotlights.json").read_text(encoding="utf-8"))
    catalog = pages()
    index = (ROOT / "department-spotlights.html").read_text(encoding="utf-8")
    seen = set()
    for item in data:
        slug = item["slug"]
        assert re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug), "Invalid spotlight slug"
        assert slug not in seen, "Duplicate spotlight"
        seen.add(slug)
        path = slug + ".html"
        assert path in catalog and (ROOT / path).is_file(), "Missing spotlight page"
        assert 'href="' + path + '"' in index, "Spotlight not linked"
        html = (ROOT / path).read_text(encoding="utf-8")
        assert "department-spotlights.html" in html, "Missing archive return link"
        if item["source"]:
            assert item["source"].startswith("https://") and item["source"] in html, "Missing historical source"
        assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", item["published"]), "Invalid publication date"
    html = (ROOT / "submit-photo.html").read_text(encoding="utf-8")
    js = (ROOT / "scripts/photo-submission.js").read_text(encoding="utf-8")
    assert 'type="file"' not in html and 'method="post"' not in html.lower(), "Unexpected upload"
    for token in ('id="permission"', 'id="privacy"', 'required', 'under 18'):
        assert token in html, "Submission safeguard missing"
    for token in ('mailto:wny3rdalarm716@gmail.com', 'encodeURIComponent', 'reportValidity'):
        assert token in js, "Submission flow missing"
    for token in ('fetch(', 'localStorage', 'sessionStorage', 'XMLHttpRequest'):
        assert token not in js, "Unexpected storage or transmission"
    print(f"Validated {len(data)} editorial spotlight entries and email-only community submission flow.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
