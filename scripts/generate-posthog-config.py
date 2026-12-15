"""Generate public static-site configuration from GitHub Actions variables.
Only the public project ingestion token belongs here; never use a personal API key.
"""
import json
import os
import re
from pathlib import Path

token = os.environ.get("POSTHOG_PROJECT_TOKEN", "")
host = os.environ.get("POSTHOG_HOST", "")
if not re.fullmatch(r"phc_[A-Za-z0-9_-]+", token):
    raise SystemExit("Missing or invalid public project token")
if host not in ("https://us.i.posthog.com", "https://eu.i.posthog.com"):
    raise SystemExit("Missing or invalid PostHog ingestion host")
out = Path(__file__).resolve().parent / "posthog-config.json"
out.write_text(json.dumps({"projectToken": token, "host": host}, indent=2) + "\n", encoding="utf-8")
print("Generated public PostHog configuration (token not printed).")
