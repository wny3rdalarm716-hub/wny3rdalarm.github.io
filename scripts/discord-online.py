"""Private WNY slash commands. Run on an authorized computer with discord.py 2.x."""
import asyncio
import json
import os
import re
from getpass import getpass
from urllib.request import urlopen
import discord
from discord import app_commands

TOKEN = os.environ.get("DISCORD_BOT_TOKEN") or getpass("Bot token (hidden): ").strip()
GUILD = os.environ.get("DISCORD_GUILD_ID") or input("WNY server ID: ").strip()
if not TOKEN or not re.fullmatch(r"[0-9]{17,20}", GUILD):
    raise SystemExit("Bot token and server ID are required.")
GUILD_ID = int(GUILD)
SCOPE = discord.Object(id=GUILD_ID)
BASE = "https://wny3rdalarm716-hub.github.io/wny3rdalarm.github.io/"
STATS = "https://raw.githubusercontent.com/wny3rdalarm716-hub/wny3rdalarm.github.io/main/data/discord-public-stats.json"
ROLES = {"WNY Member", "WNY Leadership", "WNY Founder", "WNY Admin", "WNY Technology Admin", "WNY Moderator", "WNY Photographer", "WNY Social Media", "WNY Contributor"}
LINKS = ("Website: " + BASE + "\nFacebook: https://www.facebook.com/share/18YTqXhhMQ/\n"
         "Instagram: https://www.instagram.com/wny3rdalarm716/\n"
         "TikTok: https://www.tiktok.com/@wnyfirebuffs716")
ALLOWED = discord.AllowedMentions.none()

class WNYClient(discord.Client):
    async def setup_hook(self):
        # Never remove unrelated application commands.
        existing = await tree.fetch_commands(guild=SCOPE)
        ours = {cmd.name for cmd in tree.get_commands(guild=SCOPE)}
        if any(cmd.name not in ours for cmd in existing):
            print("Unrelated commands exist; skipping bulk sync to preserve them.")
            return
        await tree.sync(guild=SCOPE)
        print("WNY slash commands registered.")

client = WNYClient(intents=discord.Intents(guilds=True), allowed_mentions=ALLOWED,
                   status=discord.Status.online,
                   activity=discord.Game("WNY 3RD ALARM | Fire History"))
tree = app_commands.CommandTree(client)

async def allowed(interaction):
    ok = (interaction.guild_id == GUILD_ID and
          getattr(interaction.channel, "name", "") == "bot-commands" and
          (interaction.guild.owner_id == interaction.user.id or
           any(r.name in ROLES for r in getattr(interaction.user, "roles", []))))
    if not ok:
        await interaction.response.send_message("Use this command in the private WNY bot-commands channel.", ephemeral=True)
    return ok

async def reply(interaction, message):
    if await allowed(interaction):
        await interaction.response.send_message(message, ephemeral=True, allowed_mentions=ALLOWED)

@tree.command(name="help", description="List WNY bot commands", guild=SCOPE)
async def help_command(interaction: discord.Interaction):
    await reply(interaction, "**WNY commands**\n/help • /website • /socials • /stats • /rules • /submit")

@tree.command(name="website", description="Open our official website", guild=SCOPE)
async def website(interaction: discord.Interaction):
    await reply(interaction, BASE)

@tree.command(name="socials", description="Show official WNY social accounts", guild=SCOPE)
async def socials(interaction: discord.Interaction):
    await reply(interaction, LINKS)

@tree.command(name="rules", description="Review team photography and privacy guidelines", guild=SCOPE)
async def rules(interaction: discord.Interaction):
    await reply(interaction, "Read #rules. Respect first responders and scene boundaries. Never enter restricted areas, share patient images or personal information, or act as an emergency responder.")

@tree.command(name="submit", description="Show the photo submission format", guild=SCOPE)
async def submit(interaction: discord.Interaction):
    await reply(interaction, "Use #photo-submissions. Include photographer credit, department/apparatus, date if known, and permission to publish. Only submit approved photos; no private information or patient images.")

def read_stats():
    with urlopen(STATS, timeout=8) as response:
        data = json.loads(response.read(8192))
    values = data.get("followers", {})
    lines = ["**WNY social follower snapshot**", "Checked: " + str(data.get("checked_on", "Unavailable"))]
    for key, label in (("facebook", "Facebook"), ("instagram", "Instagram"), ("tiktok", "TikTok")):
        v = values.get(key)
        lines.append(label + ": " + (str(v) if type(v) is int and v >= 0 else "Unavailable"))
    return "\n".join(lines)

@tree.command(name="stats", description="Show the latest public follower snapshot", guild=SCOPE)
async def stats(interaction: discord.Interaction):
    if not await allowed(interaction):
        return
    await interaction.response.defer(ephemeral=True)
    try:
        message = await asyncio.to_thread(read_stats)
    except Exception:
        message = "No verified stats snapshot is available yet."
    await interaction.followup.send(message, ephemeral=True, allowed_mentions=ALLOWED)

@client.event
async def on_ready():
    print("WNY Discord bot connected. Keep this process running for commands.")

try:
    client.run(TOKEN, log_handler=None)
except discord.LoginFailure:
    raise SystemExit("Discord rejected the token. Check the token locally.") from None
