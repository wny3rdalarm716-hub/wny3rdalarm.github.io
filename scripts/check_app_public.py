"""Check public app routing, versioned assets and offline-cache boundaries."""
from pathlib import Path
from html.parser import HTMLParser
import re
ROOT=Path(__file__).resolve().parents[1]/"app"
class Doc(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids=[]; self.assets=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if "id" in a: self.ids.append(a["id"])
        if tag=="script" and "src" in a: self.assets.append(a["src"])
        if tag=="link" and a.get("rel")=="stylesheet": self.assets.append(a.get("href",""))
    handle_startendtag=handle_starttag
doc=Doc(); doc.feed((ROOT/"index.html").read_text())
assert len(doc.ids)==len(set(doc.ids)), "Duplicate app HTML IDs"
app=(ROOT/"app.js").read_text()
sw=(ROOT/"sw.js").read_text()
version=re.search(r"const PAGE_VERSION = '([^']+)'",app).group(1)
assert f"const APP_VERSION = '{version}'" in sw
assert f"wny-app-static-v{version}" in sw
for screen in ("library","creator","history"):
    assert screen in doc.ids and re.search(r"['\"]"+screen+r"['\"]",app), f"Missing route {screen}"
for asset in doc.assets:
    if not asset.startswith(("https://","http://")):
        assert (ROOT/asset.split("?")[0]).is_file(), f"Missing public app asset {asset}"
for asset in re.findall(r"'(\./[^']+)'",sw.split("const scope")[0]):
    assert (ROOT/asset.split("?")[0]).is_file(), f"Missing offline static asset {asset}"
    assert not any(x in asset for x in ("reviewed-incidents","admin-config","public-admin","/admin/")), "Sensitive or incident resource in static cache"
library=(ROOT/"library.js").read_text()
for id_ in set(re.findall(r"\$\('([^']+)'\)",library)):
    assert id_ in doc.ids, f"Missing toolkit DOM ID {id_}"
history=(ROOT/"history.js").read_text()
for id_ in set(re.findall(r"\$\('([^']+)'\)",history)):
    assert id_ in doc.ids, f"Missing history DOM ID {id_}"
for asset in ("library.js","library.css","app.js","overhaul.js","connectivity.js","experience.js","history.js"):
    assert f"{asset}?v={version}" in doc.assets, f"Stale page asset version: {asset}"
    assert f"./{asset}?v={version}" in sw, f"Stale worker asset version: {asset}"
print(f"App {version}: route IDs, static assets and worker version verified.")
