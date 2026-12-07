/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { commandJson } from '../commands/index.js';

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
const guildId = process.env.DISCORD_GUILD_ID;

if (!token || !clientId) {
  console.error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID (copy .env.example to .env first).');
  process.exit(1);
}

const rest = new REST().setToken(token);
const body = commandJson();

try {
  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
    console.log(`Registered ${body.length} commands in guild ${guildId}. They are available immediately.`);
  } else {
    await rest.put(Routes.applicationCommands(clientId), { body });
    console.log(`Registered ${body.length} global commands. Discord can take up to an hour to show them.`);
  }
} catch (error) {
  console.error('Registration failed:', error);
  process.exit(1);
}
