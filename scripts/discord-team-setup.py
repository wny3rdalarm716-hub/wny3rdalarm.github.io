"""Manual, additive Discord setup. No messages/member lists or tokens in logs."""
import json
import os
import re
import sys
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

TOKEN = os.environ.get("DISCORD_BOT_TOKEN", "")
GUILD = os.environ.get("DISCORD_GUILD_ID", "")
APPLY = os.environ.get("DISCORD_APPLY") == "true"
VIEW, SEND, HISTORY, ATTACH = 1024, 2048, 65536, 32768
MANAGE_MESSAGES = 1 << 13
MANAGE_CHANNELS = 1 << 4
MODERATE_MEMBERS = 1 << 40
EMBED_LINKS = 1 << 14
READ = VIEW | HISTORY
CHAT = READ | SEND | ATTACH
ACCESS_ROLES = ["WNY Member", "WNY Leadership"]
# Role-level permissions complement private channel overwrites.
ROLE_NAMES = ACCESS_ROLES + ["WNY Founder","WNY Admin","WNY Technology Admin","WNY Moderator","WNY Photographer","WNY Social Media","WNY Contributor"]
# Server-wide role settings. View Channel is intentionally not granted globally.
# No Administrator, Manage Roles, mass mentions, or server management grants.
ROLE_PERMISSIONS = {
    "WNY Founder": SEND | HISTORY | ATTACH | EMBED_LINKS | MANAGE_CHANNELS | MANAGE_MESSAGES | MODERATE_MEMBERS,
    "WNY Admin": SEND | HISTORY | ATTACH | EMBED_LINKS | MANAGE_CHANNELS | MANAGE_MESSAGES | MODERATE_MEMBERS,
    "WNY Technology Admin": SEND | HISTORY | ATTACH | EMBED_LINKS | MANAGE_CHANNELS,
    "WNY Leadership": SEND | HISTORY | ATTACH | EMBED_LINKS,
    "WNY Moderator": SEND | HISTORY | ATTACH | MANAGE_MESSAGES | MODERATE_MEMBERS,
    "WNY Photographer": SEND | HISTORY | ATTACH | EMBED_LINKS,
    "WNY Social Media": SEND | HISTORY | ATTACH | EMBED_LINKS,
    "WNY Contributor": SEND | HISTORY | ATTACH,
    "WNY Member": SEND | HISTORY,
}
# Top-to-bottom display order.
ROLE_STYLE = {
    "WNY Founder": 0xE74C3C,
    "WNY Admin": 0xE67E22,
    "WNY Technology Admin": 0x3498DB,
    "WNY Leadership": 0x9B59B6,
    "WNY Moderator": 0xF1C40F,
    "WNY Photographer": 0x2ECC71,
    "WNY Social Media": 0xE91E63,
    "WNY Contributor": 0x95A5A6,
    "WNY Member": 0x607D8B,
}
PLAN = {
    "WNY | Information": [
        ("rules", "Respect everyone; no personal addresses, private information, harassment, or live emergency-scene coordination.", True),
        ("announcements", "Official group updates; no live dispatch alerts.", True),
        ("welcome-and-resources", "Private team orientation, photography guidelines and official website: https://wny3rdalarm716-hub.github.io/wny3rdalarm.github.io/", True),
    ],
    "WNY | Photography": [
        ("team-general", "Private team discussion.", False),
        ("photo-gallery", "Permission-cleared, non-emergency apparatus photography.", False),
        ("fire-history", "Historical research and credited archival images.", False),
        ("photo-of-the-week", "Team photo selections and attribution.", False),
        ("photo-submissions", "Share approved photos with photographer credit and permission; no patient images or private information.", False),
        ("team-suggestions", "Ideas for recruitment, photography, website features and group improvements.", False),
        ("social-media-stats", "Daily public follower totals for official WNY 3RD ALARM social accounts.", True),
        ("recruitment", "Team recruitment ideas and approved outreach; do not share personal applicant information.", False),
        ("bot-commands", "Use WNY bot slash commands here. No private data or emergency coordination.", False),
    ],
    "WNY | Leadership": [
        ("leadership-chat", "Private leadership planning.", False),
        ("content-planning", "Social media drafts and publishing calendar.", False),
        ("website-updates", "Website and app maintenance.", False),
        ("meeting-notes", "Leadership decisions, meeting summaries and agreed priorities.", False),
        ("project-tracker", "Track approved tasks, owners, progress and blockers without sharing personal information.", False),
        ("moderation", "Report concerns to trusted moderators; avoid sharing sensitive personal details.", False),
    ],
}

def api(method, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    req = Request("https://discord.com/api/v10" + path, data=data, method=method,
                  headers={"Authorization": "Bot " + TOKEN, "Content-Type": "application/json",
                           "User-Agent": "DiscordBot (https://github.com/wny3rdalarm716-hub, 1.0)",
                           "X-Audit-Log-Reason": "WNY private team setup"})
    for _ in range(4):
        try:
            with urlopen(req, timeout=20) as response:
                raw = response.read()
                return json.loads(raw) if raw else None
        except HTTPError as err:
            if err.code == 429:
                wait = float(json.loads(err.read()).get("retry_after", 2))
                if wait > 30:
                    raise RuntimeError("Rate limit too long; retry later.") from None
                time.sleep(max(1, wait))
                continue
            raise RuntimeError("Discord HTTP " + str(err.code) + "; check bot authorization and permissions.") from None
        except URLError:
            raise RuntimeError("Discord connection failed; no automatic mutation retry.") from None
    raise RuntimeError("Discord rate limit; retry later.")

def one(items, name):
    matches = [x for x in items if x.get("name") == name]
    if len(matches) > 1:
        raise RuntimeError("Duplicate existing name; review manually: " + name)
    return matches[0] if matches else None

def overwrite(target, kind, allow, deny=0):
    return {"id": target, "type": kind, "allow": str(allow), "deny": str(deny)}

def style_roles(base, roles):
    # Only edit the explicitly named team roles.
    found = {name: one(roles, name) for name in ROLE_STYLE}
    for name, color in ROLE_STYLE.items():
        role = found[name]
        if not role:
            print("Style new role:", name, "color #" + format(color, "06X"), "separate display")
            continue
        if role.get("managed") or int(role.get("permissions", "0")) not in (0, ROLE_PERMISSIONS[name]):
            raise RuntimeError("Role needs manual review: " + name)
        colors = role.get("colors") or {}
        if colors.get("primary_color", role.get("color")) != color or not role.get("hoist"):
            print("Style role:", name, "color #" + format(color, "06X"), "separate display")
            if APPLY:
                api("PATCH", base + "/roles/" + role["id"], {
                    "colors": {"primary_color": color, "secondary_color": None, "tertiary_color": None},
                    "hoist": True,
                })
        else:
            print("Keep role style:", name)
    print("Proposed top-to-bottom role order:", " > ".join(ROLE_STYLE))
    if not APPLY:
        return
    # Reorder only a contiguous block of our roles; never cross an unrelated role.
    current = api("GET", base + "/roles")
    ordered = sorted(current, key=lambda x: (int(x["position"]), -int(x["id"])), reverse=True)
    ids = {one(current, name)["id"] for name in ROLE_STYLE}
    indexes = [i for i, role in enumerate(ordered) if role["id"] in ids]
    if len(indexes) != len(ROLE_STYLE) or max(indexes)-min(indexes)+1 != len(indexes):
        print("Role ordering skipped: unrelated roles are interspersed; review order manually.")
        return
    block = [ordered[i] for i in indexes]
    slots = [int(role["position"]) for role in block]
    if len(set(slots)) != len(slots) or min(slots) < 1 or any(
        int(role["position"]) in slots for role in ordered if role["id"] not in ids
    ):
        print("Role ordering skipped: ambiguous Discord role positions; review order manually.")
        return
    desired = [one(current, name) for name in ROLE_STYLE]
    if [role["id"] for role in block] != [role["id"] for role in desired]:
        api("PATCH", base + "/roles", [
            {"id": role["id"], "position": pos} for role, pos in zip(desired, slots)
        ])
    actual = api("GET", base + "/roles")
    actual = sorted(actual, key=lambda x: (int(x["position"]), -int(x["id"])), reverse=True)
    actual_names = [role["name"] for role in actual if role["id"] in ids]
    print("Verified role order:" if actual_names == list(ROLE_STYLE) else "Role order differs; review manually:",
          " > ".join(actual_names))

def run():
    if not TOKEN or not re.fullmatch(r"[0-9]{17,20}", GUILD):
        raise RuntimeError("Set DISCORD_BOT_TOKEN and DISCORD_GUILD_ID as repository secrets.")
    base = "/guilds/" + GUILD
    bot = api("GET", "/users/@me")
    guild = api("GET", base)
    normalized = re.sub(r"[^a-z0-9]", "", guild["name"].lower())
    if "wny3rdalarm" not in normalized:
        raise RuntimeError("Server name does not match WNY 3RD ALARM; stop.")
    if "DISCOVERABLE" in guild.get("features", []):
        raise RuntimeError("Server is discoverable; review privacy before setup.")
    roles = api("GET", base + "/roles")
    channels = api("GET", base + "/channels")
    role_map = {}
    original_role_permissions = {}
    for name in ROLE_NAMES:
        old = one(roles, name)
        if old and old.get("managed"):
            raise RuntimeError("Existing role is integration-managed; review manually: " + name)
        if old:
            original_role_permissions[name] = int(old.get("permissions", "0"))
            print("Preserve existing role permissions:", name)
        role_map[name] = old["id"] if old else None
    # Existing names are never overwritten. Stop on category/name collisions.
    for cat, children in PLAN.items():
        old = one(channels, cat)
        if old and old.get("type") != 4:
            raise RuntimeError("Existing category name conflict: " + cat)
        for name, _, _ in children:
            existing = one(channels, name)
            if existing and (not old or existing.get("parent_id") != old["id"] or existing.get("type") != 0):
                raise RuntimeError("Existing channel name conflict: " + name)
    def perms(staff, readonly=False):
        result = [overwrite(GUILD, 0, 0, VIEW),
                  overwrite(bot["id"], 1, VIEW)]
        if not staff:
            result.append(overwrite(role_map["WNY Member"], 0, READ if readonly else CHAT,
                                    SEND if readonly else 0))
        result.append(overwrite(role_map["WNY Leadership"], 0, CHAT))
        return result
    # Explicit per-channel access. No server-wide administrative privileges.
    def channel_perms(name, staff, readonly):
        grants = {r: CHAT for r in ("WNY Founder", "WNY Admin", "WNY Technology Admin")}
        if not staff:
            grants["WNY Moderator"] = (READ if readonly else CHAT) | MANAGE_MESSAGES
            if name == "announcements":
                grants["WNY Social Media"] = CHAT
            if name == "team-general":
                for title in ("WNY Photographer",
                              "WNY Social Media", "WNY Contributor"):
                    grants[title] = CHAT
            if name in ("photo-gallery", "photo-of-the-week", "photo-submissions"):
                for title in ("WNY Photographer", "WNY Contributor"):
                    grants[title] = CHAT
            if name == "fire-history":
                grants["WNY Photographer"] = CHAT
        elif name == "moderation":
            grants["WNY Moderator"] = CHAT | MANAGE_MESSAGES
        result = perms(staff, readonly)
        if name in ("social-media-stats", "bot-commands"):
            result[1] = overwrite(bot["id"], 1, VIEW | SEND | (1 << 14))
        if name == "bot-commands":
            # Allow application commands for existing team access roles only.
            for entry in result:
                if entry["id"] in (role_map["WNY Member"], role_map["WNY Leadership"]):
                    entry["allow"] = str(int(entry["allow"]) | (1 << 31))
            for title in grants:
                grants[title] |= 1 << 31
        for title, allowed in grants.items():
            result.append(overwrite(role_map[title], 0, allowed,
                                    SEND if readonly and not (allowed & SEND) else 0))
        return result

    def known_channel_permissions(existing, name, staff, readonly):
        if same_permissions(existing, perms(staff, readonly)):
            return True
        return (all(role_map.values()) and
                same_permissions(existing, channel_perms(name, staff, readonly)))

    # Only migrate exact original or already-configured permissions; preserve custom changes.
    def same_permissions(existing, expected):
        def norm(a):
            return sorted((str(x["id"]), int(x["type"]), int(x.get("allow","0")), int(x.get("deny","0"))) for x in a)
        return norm(existing.get("permission_overwrites", [])) == norm(expected)
    for cat, children in PLAN.items():
        existing = one(channels, cat)
        staff = cat.endswith("Leadership")
        if existing:
            if any(role_map[name] is None for name in ACCESS_ROLES) or not same_permissions(existing, perms(staff)):
                raise RuntimeError("Existing category permissions differ; review manually: " + cat)
            for name, _, readonly in children:
                old = one(channels, name)
                if old and not known_channel_permissions(old, name, staff, readonly):
                    raise RuntimeError("Existing channel permissions differ; review manually: " + name)
    for name in ROLE_NAMES:
        if role_map[name]:
            print("Keep role:", name)
        else:
            print("Create role:", name)
            if APPLY:
                role_map[name] = api("POST", base + "/roles", {"name": name, "permissions": "0", "mentionable": False, "colors": {"primary_color": ROLE_STYLE[name]}, "hoist": True})["id"]
    for cat, children in PLAN.items():
        old = one(channels, cat)
        print("Keep category:" if old else "Create private category:", cat)
        staff = cat.endswith("Leadership")
        cat_id = old["id"] if old else None
        if APPLY and not old:
            cat_id = api("POST", base + "/channels", {"name":cat,"type":4,"permission_overwrites":perms(staff)})["id"]
        for name, topic, readonly in children:
            old_ch = one(channels, name)
            print("Keep channel:" if old_ch else "Create private channel:", name)
            print("Planned channel permissions:", name)
            if APPLY:
                expected = channel_perms(name, staff, readonly)
                if not old_ch:
                    api("POST", base + "/channels", {"name":name,"type":0,"parent_id":cat_id,
                        "topic":topic,"permission_overwrites":expected,"nsfw":False})
                elif not same_permissions(old_ch, expected):
                    api("PATCH", "/channels/" + old_ch["id"], {"permission_overwrites":expected})
    if APPLY:
        actual = api("GET", base + "/channels")
        for cat, children in PLAN.items():
            for name, _, readonly in children:
                found = one(actual, name)
                if not found or not same_permissions(found, channel_perms(name, cat.endswith("Leadership"), readonly)):
                    raise RuntimeError("Channel permission verification failed: " + name)
        print("Verified scoped permissions on all planned channels.")
    # Apply role-level settings only after channel privacy has been verified.
    current_roles = api("GET", base + "/roles") if APPLY else roles
    expected_role_permissions = {**ROLE_PERMISSIONS, **original_role_permissions}
    for name, expected in expected_role_permissions.items():
        role = one(current_roles, name)
        if name in original_role_permissions:
            continue
        if role and (role.get("managed") or role.get("mentionable") or int(role.get("permissions", "0")) not in (0, expected)):
            raise RuntimeError("Role permissions need manual review: " + name)
        if not role or int(role.get("permissions", "0")) != expected:
            print("Update server role permissions:", name, str(expected))
            if APPLY:
                api("PATCH", base + "/roles/" + role["id"], {"permissions": str(expected)})
        else:
            print("Keep server role permissions:", name, str(expected))
    if APPLY:
        actual_roles = api("GET", base + "/roles")
        for name, expected in expected_role_permissions.items():
            role = one(actual_roles, name)
            if not role or int(role.get("permissions", "0")) != expected:
                raise RuntimeError("Server role permission verification failed: " + name)
        print("Verified existing role permissions were preserved; new roles match their presets.")
    if not original_role_permissions:
        style_roles(base, api("GET", base + "/roles") if APPLY else roles)
    else:
        print("Existing role styles and order preserved.")
    print("Setup completed." if APPLY else "Preview completed; no Discord changes made.")
    print("Existing server settings untouched; owner must review private access and manually assign roles.")

if __name__ == "__main__":
    try:
        run()
    except (RuntimeError, ValueError, KeyError, TypeError) as error:
        print("Setup stopped:", str(error) if isinstance(error, RuntimeError) else "Unexpected Discord response; review setup.")
        sys.exit(1)
