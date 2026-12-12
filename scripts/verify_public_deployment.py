"""Check published public photography URLs, original images, and the branded 404."""
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from public_site import BASE, pages, page_url, signature, ROOT

def get(url):
    with urlopen(Request(url, headers={"User-Agent": "WNY-public-website-check/1.0"}), timeout=15) as r:
        if r.status != 200 or r.geturl() != url:
            raise ValueError("Unexpected HTTP response or redirect: " + url)
        return r.read()

def main():
    targets = {page_url(p) for p in pages()}
    targets.update(BASE + "images/" + i for imgs in pages().values() for i in imgs)
    errors = []
    for url in sorted(targets):
        try:
            if not get(url):
                raise ValueError("Empty response")
            print("OK", url)
        except (HTTPError, URLError, TimeoutError, ValueError) as exc:
            errors.append(url + ": " + str(exc))
    try:
        if signature(get(BASE + "sitemap.xml")) != signature((ROOT / "sitemap.xml").read_bytes()):
            errors.append("Live sitemap differs from checkout.")
    except Exception as exc:
        errors.append("Sitemap: " + str(exc))
    try:
        get(BASE + "__wny_public_check_not_a_real_page__.html")
        errors.append("Missing page unexpectedly returned success.")
    except HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        if exc.code != 404 or "This page is off the map." not in body:
            errors.append("Expected branded 404; received HTTP " + str(exc.code))
    except (URLError, TimeoutError, ValueError) as exc:
        errors.append("404 check unavailable: " + str(exc))
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print("Public archive, sitemap and branded 404 checks passed.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
