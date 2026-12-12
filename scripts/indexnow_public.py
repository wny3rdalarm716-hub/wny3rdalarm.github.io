"""Submit only changed, deployed public photography pages to IndexNow."""
import argparse
import hashlib
import json
import subprocess
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from public_site import ROOT, BASE, pages, page_url, catalog, check, signature, generate

KEY = "f79a6e18d2c54b63903a8c4de15b72f0"
KEY_FILE = KEY + ".txt"
KEY_URL = BASE + KEY_FILE
ENDPOINT = "https://api.indexnow.org/indexnow"

def read_public(url):
    with urlopen(Request(url, headers={"User-Agent": "WNY-public-site-maintenance/1.0"}), timeout=15) as r:
        if r.status != 200 or r.geturl() != url:
            raise ValueError("Unexpected status or redirect: " + url)
        return r.read()

def changed_pages(before):
    available = pages()
    if not before or before == "0" * 40:
        return list(available)
    changed = set(subprocess.check_output(
        ["git", "diff", "--name-only", "-z", before, "HEAD"], cwd=ROOT
    ).decode().strip("\0").split("\0"))
    if KEY_FILE in changed:
        return list(available)
    selected = set(available) & changed
    if "photo-catalog.json" in changed:
        selected.update(("recent-photos.html", "department-directory.html"))
    for item in catalog():
        original = "images/" + item["file"]
        thumb = "images/optimized/" + item.get("thumbnail", "")
        stem = item["file"].rsplit(".", 1)[0]
        if original in changed or thumb in changed or any(p.startswith("images/optimized/" + stem + "-") for p in changed):
            selected.add("photos/" + item["slug"] + ".html")
            selected.update(("recent-photos.html", "department-directory.html"))
            selected.update(p for p, imgs in available.items() if item["file"] in imgs)
    return sorted(selected)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--before", default="")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    issues = check()
    if issues or signature((ROOT / "sitemap.xml").read_bytes()) != signature(generate()):
        raise SystemExit("Public site checks failed; no submission.")
    selected = list(pages()) if args.all else changed_pages(args.before)
    if not selected:
        print("No eligible public page changes.")
        return
    urls = [page_url(p) for p in selected]
    print("Eligible URLs:", *urls, sep="\n")
    if args.dry_run:
        return
    if (ROOT / KEY_FILE).read_text(encoding="utf-8").strip() != KEY:
        raise SystemExit("Local key mismatch.")
    # Pages deploys separately. Wait for the key and exact public HTML bytes,
    # rather than sending URLs that still serve an older deployment.
    expected = {p: hashlib.sha256((ROOT / p).read_bytes()).digest() for p in selected}
    for attempt in range(12):
        try:
            if read_public(KEY_URL).decode().strip() != KEY:
                raise ValueError("Public key mismatch.")
            for p in selected:
                if hashlib.sha256(read_public(page_url(p))).digest() != expected[p]:
                    raise ValueError("Deployment not yet verified: " + p)
            break
        except (HTTPError, URLError, TimeoutError, ValueError, UnicodeError) as e:
            print(f"Deployment check {attempt + 1}/12: {e}")
            if attempt == 11:
                raise SystemExit("Live deployment not confirmed; no URLs submitted.")
            time.sleep(15)
    payload = {"host": urlsplit(BASE).hostname, "key": KEY, "keyLocation": KEY_URL, "urlList": urls}
    req = Request(ENDPOINT, data=json.dumps(payload).encode("utf-8"), headers={"Content-Type": "application/json; charset=utf-8"}, method="POST")
    with urlopen(req, timeout=30) as response:
        if response.status not in (200, 202):
            raise SystemExit(f"Unexpected IndexNow status: {response.status}")
        print(f"IndexNow returned {response.status} for {len(urls)} URL(s); indexing is not guaranteed.")

if __name__ == "__main__":
    main()
