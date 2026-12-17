"""Post a verified public follower snapshot to the private WNY statistics channel."""
import importlib.util
import json
import os
import re
import sys
from datetime import date
from pathlib import Path

path = Path(__file__).with_name("discord-team-setup.py")
spec = importlib.util.spec_from_file_location("wny_setup", path)
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)

def run():
    if not setup.TOKEN or not re.fullmatch(r"[0-9]{17,20}", setup.GUILD):
        raise RuntimeError("Discord bot token or guild ID missing.")
    base = "/guilds/" + setup.GUILD
    guild = setup.api("GET", base)
    if "wny3rdalarm" not in re.sub(r"[^a-z0-9]", "", guild["name"].lower()) or "DISCOVERABLE" in guild.get("features", []):
        raise RuntimeError("Private WNY guild verification failed.")
    channels = setup.api("GET", base + "/channels")
    required = ("social-media-stats", "recruitment", "bot-commands")
    if any(setup.one(channels, name) is None for name in required):
        # Only install missing planned channels; the existing setup script refuses
        # unexpected role/category/channel changes.
        if not setup.APPLY:
            raise RuntimeError("Run the approved team setup first.")
        setup.run()
        channels = setup.api("GET", base + "/channels")
    ch = setup.one(channels, "social-media-stats")
    parent = setup.one(channels, "WNY | Photography")
    if not ch or not parent or ch.get("type") != 0 or ch.get("parent_id") != parent["id"]:
        raise RuntimeError("Unexpected statistics channel; no message posted.")
    overrides = ch.get("permission_overwrites", [])
    everyone = next((o for o in overrides if str(o["id"]) == setup.GUILD and int(o["type"]) == 0), None)
    if not everyone or not (int(everyone.get("deny", "0")) & setup.VIEW):
        raise RuntimeError("Statistics channel is not verified private.")
    # Do not read channel messages, mention users or expose private analytics.
    payload = json.loads((path.parent.parent / "data" / "discord-public-stats.json").read_text())
    checked = date.fromisoformat(payload["checked_on"])
    followers = payload["followers"]
    as_of = payload.get("as_of", {})
    lines = ["**📊 WNY 3RD ALARM | Daily Social Media Stats**", "Checked: " + checked.isoformat(), ""]
    valid = 0
    for key, name in (("facebook", "Facebook"), ("instagram", "Instagram"), ("tiktok", "TikTok")):
        n = followers.get(key)
        if n is None:
            lines.append(name + ": unavailable")
            continue
        if type(n) is not int or n < 0:
            raise RuntimeError("Invalid follower count.")
        stamp = date.fromisoformat(as_of[key])
        if stamp > checked:
            raise RuntimeError("Invalid source date.")
        lines.append(f"{name}: **{n:,} followers** (as of {stamp.isoformat()})")
        valid += 1
    if not valid:
        print("No confirmed follower data. No Discord message sent.")
        return
    lines.append("\nSource: latest available official account totals. Reporting delays may apply.")
    # A deterministic nonce prevents immediate retries from duplicating a post.
    nonce = "wny-" + checked.isoformat()
    setup.api("POST", "/channels/" + ch["id"] + "/messages", {
        "content": "\n".join(lines),
        "allowed_mentions": {"parse": []},
        "nonce": nonce, "enforce_nonce": True
    })
    print("Discord follower snapshot posted successfully.")

if __name__ == "__main__":
    try:
        run()
    except (RuntimeError, ValueError, KeyError, TypeError) as e:
        print("Stats delivery stopped:", str(e) if isinstance(e, RuntimeError) else "Invalid snapshot or Discord response.")
        sys.exit(1)
