"""Minimal presence-only Discord bot. Run on an authorized computer, not GitHub Actions."""
import os
from getpass import getpass
import discord

token = os.environ.get("DISCORD_BOT_TOKEN") or getpass("Bot token (hidden): ").strip()
if not token:
    raise SystemExit("A bot token is required.")

intents = discord.Intents.none()
client = discord.Client(
    intents=intents,
    status=discord.Status.online,
    activity=discord.Game("WNY 3RD ALARM | Fire History"),
)

@client.event
async def on_ready():
    print("WNY Discord bot connected. Keep this process running.")

try:
    client.run(token, log_handler=None)
except discord.LoginFailure:
    raise SystemExit("Discord rejected the token. Check the token locally.") from None
