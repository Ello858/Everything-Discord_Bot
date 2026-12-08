/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import {
  Events,
  MessageFlags,
  type Client,
  type Interaction,
  type Message,
  type PartialMessage,
} from 'discord.js';
import type { AppContext } from '../core/context.js';
import { childLogger } from '../core/logger.js';
import { handleMusicButton } from '../handlers/music.js';
import { handleSettingsInteraction } from '../handlers/settings.js';
import { chunkText } from '../commands/helpers.js';

const log = childLogger('events');

type ContextGetter = () => AppContext | null;

export function registerEvents(client: Client, getCtx: ContextGetter): void {
  client.on(Events.MessageCreate, (message) => {
    void onMessage(message, getCtx());
  });

  client.on(Events.MessageUpdate, (_old, message) => {
    void onMessageUpdate(message, getCtx());
  });

  client.on(Events.InteractionCreate, (interaction) => {
    void onInteraction(interaction, getCtx());
  });

  client.on(Events.GuildMemberAdd, (member) => {
    const ctx = getCtx();
    if (!ctx) return;
    void (async () => {
      try {
        ctx.settings.ensure(member.guild.id);
        await ctx.moderation.handleMemberJoin(member);
        void ctx.logs.log(member.guild, 'members', {
          title: 'Member joined',
          description: `${member.user.tag} (${member.id})`,
          color: 0x57f287,
          thumbnail: member.displayAvatarURL(),
          fields: [{ name: 'Account created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true }],
        });
      } catch (error) {
        log.warn({ err: error, guildId: member.guild.id }, 'Member join handling failed');
      }
    })();
  });

  client.on(Events.GuildMemberRemove, (member) => {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      ctx.moderation.forgetUser(member.id);
      void ctx.logs.log(member.guild, 'members', {
        title: 'Member left',
        description: `${member.user.tag} (${member.id})`,
        color: 0xed4245,
        thumbnail: member.displayAvatarURL(),
      });
    } catch (error) {
      log.warn({ err: error, guildId: member.guild.id }, 'Member leave handling failed');
    }
  });

  client.on(Events.VoiceStateUpdate, (oldState, newState) => {
    const ctx = getCtx();
    if (!ctx) return;
    void ctx.music.onVoiceStateUpdate(oldState, newState).catch((error: unknown) => {
      log.debug({ err: error, guildId: newState.guild.id }, 'Voice state handling failed');
    });
  });

  client.on(Events.GuildCreate, (guild) => {
    const ctx = getCtx();
    if (!ctx) return;
    ctx.settings.ensure(guild.id);
    log.info({ guildId: guild.id, name: guild.name, members: guild.memberCount }, 'Joined a new server');
  });

  client.on(Events.Error, (error) => {
    log.error({ err: error }, 'Discord client error');
  });

  client.on(Events.Warn, (message) => {
    log.warn({ message }, 'Discord client warning');
  });
}

async function onMessage(message: Message, ctx: AppContext | null): Promise<void> {
  if (!ctx || !message.inGuild() || message.author.bot) return;

  try {
    await ctx.moderation.handleMessage(message);
  } catch (error) {
    log.error({ err: error, guildId: message.guildId, messageId: message.id }, 'Moderation pipeline failed');
  }

  try {
    await ctx.counter.handleMessage(message);
  } catch (error) {
    log.error({ err: error, guildId: message.guildId, messageId: message.id }, 'Counter pipeline failed');
  }

  try {
    await maybeReplyToMention(message, ctx);
  } catch (error) {
    log.debug({ err: error, guildId: message.guildId }, 'AI mention reply failed');
  }
}

async function maybeReplyToMention(message: Message, ctx: AppContext): Promise<void> {
  const me = ctx.client.user;
  if (!me || !message.mentions.users.has(me.id)) return;
  const settings = ctx.settings.get(message.guildId!);
  if (!ctx.chat.shouldRespondToMention(settings, message.channelId)) return;

  const question = message.content.replace(/<@!?\d+>/g, '').trim();
  const result = await ctx.chat.ask({
    guildId: message.guildId!,
    guildName: message.guild?.name ?? 'this server',
    channelId: message.channelId,
    userId: message.author.id,
    username: message.author.username,
    content: question || 'Say hello briefly and ask what they need.',
    settings,
  });
  if (!result.ok) {
    if (result.reason === 'rate-limited') return;
    await message.reply({ content: result.text.slice(0, 1900), allowedMentions: { repliedUser: false } });
    return;
  }
  const chunks = chunkText(result.text, 1900);
  for (const [index, chunk] of chunks.entries()) {
    await message.reply({
      content: chunk,
      allowedMentions: { parse: [], repliedUser: index === 0 },
    });
  }
}

async function onMessageUpdate(message: Message | PartialMessage, ctx: AppContext | null): Promise<void> {
  if (!ctx || !message.inGuild() || message.author?.bot) return;
  let full = message;
  if (message.partial) {
    const fetched = await message.fetch().catch(() => null);
    if (!fetched) return;
    full = fetched;
  }
  try {
    await ctx.moderation.handleMessageUpdate(full);
  } catch (error) {
    log.debug({ err: error, messageId: message.id }, 'Edited-message moderation failed');
  }
  try {
    await ctx.counter.handleMessageUpdate(full);
  } catch (error) {
    log.debug({ err: error, messageId: message.id }, 'Edited-message counting failed');
  }
}

async function onInteraction(interaction: Interaction, ctx: AppContext | null): Promise<void> {
  if (!ctx) return;

  try {
    if (interaction.isChatInputCommand()) {
      const command = ctx.commands.find((entry) => entry.data.name === interaction.commandName);
      if (!command) return;
      if (command.guildOnly && !interaction.inGuild()) {
        await interaction.reply({ content: 'This command only works inside a server.', flags: MessageFlags.Ephemeral });
        return;
      }
      await command.execute(interaction, ctx);
      return;
    }

    if (interaction.isAutocomplete()) {
      const command = ctx.commands.find((entry) => entry.data.name === interaction.commandName);
      await command?.autocomplete?.(interaction, ctx);
      return;
    }

    if (interaction.isButton()) {
      if (await handleSettingsInteraction(interaction, ctx)) return;
      if (await handleMusicButton(interaction, ctx)) return;
      return;
    }

    if (interaction.isAnySelectMenu() || interaction.isModalSubmit()) {
      await handleSettingsInteraction(interaction, ctx);
    }
  } catch (error) {
    // 10062 = the interaction token expired before we answered. Discord gives a
    // three-second window, so this means slow work ran before acknowledging.
    const code = (error as { code?: number } | null)?.code;
    if (code === 10062) {
      log.warn(
        { interaction: interaction.id, type: interaction.type, command: interaction.isChatInputCommand() ? interaction.commandName : undefined },
        'Interaction expired before it was answered (took longer than 3 seconds)',
      );
      return;
    }
    log.error({ err: error, interaction: interaction.id, type: interaction.type }, 'Interaction handling failed');
    try {
      if (interaction.isRepliable()) {
        const payload = { content: '⚠️ Something went wrong while handling that. It has been logged.', flags: MessageFlags.Ephemeral } as const;
        if (interaction.replied || interaction.deferred) await interaction.followUp(payload);
        else await interaction.reply(payload);
      }
    } catch {
      // Interaction expired.
    }
  }
}

