/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  EmbedBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  UserSelectMenuBuilder,
} from 'discord.js';
import {
  CATEGORY_META,
  COUNTER_CATEGORIES,
  COUNTER_CATEGORY_LABELS,
  FEATURE_TOGGLES,
  LOG_CATEGORIES,
  LOG_CATEGORY_LABELS,
  MODERATION_ACTIONS,
  MODERATION_CATEGORIES,
  NUMERIC_SETTINGS,
  SECTION_LABELS,
  SETTINGS_SECTIONS,
  getSetting,
  type GuildSettings,
  type ModerationCategory,
  type SettingsSectionId,
} from '../domain/settings.js';
import { COLORS, status } from './theme.js';

/** Every component custom id starts with this prefix and is routed by the settings handler. */
export const PANEL_PREFIX = 'st:';

type Row = ActionRowBuilder<any>;

export type FieldKind = 'channel' | 'channels' | 'role' | 'roles' | 'user' | 'users' | 'text' | 'number' | 'choice';

export interface SettingsField {
  path: string;
  label: string;
  kind: FieldKind;
  section: SettingsSectionId;
  description?: string;
  min?: number;
  max?: number;
  step?: number;
  long?: boolean;
  choices?: { label: string; value: string }[];
}

interface ExtraToggle {
  path: string;
  label: string;
  section: SettingsSectionId;
}

const EXTRA_TOGGLES: ExtraToggle[] = [
  { path: 'general.staffCommandsModOnly', label: 'Staff-only moderation commands', section: 'general' },
  { path: 'welcome.dmEnabled', label: 'DM new members', section: 'general' },
  ...COUNTER_CATEGORIES.map((category) => ({
    path: `counter.categories.${category}.enabled`,
    label: `Count ${COUNTER_CATEGORY_LABELS[category].toLowerCase()}`,
    section: 'counter' as SettingsSectionId,
  })),
  ...LOG_CATEGORIES.map((category) => ({
    path: `logging.categories.${category}.enabled`,
    label: `Log ${LOG_CATEGORY_LABELS[category].toLowerCase()}`,
    section: 'logging' as SettingsSectionId,
  })),
];

const ACTION_CHOICES = MODERATION_ACTIONS.map((action) => ({ label: action, value: action }));

const BASE_FIELDS: SettingsField[] = [
  { path: 'general.timezone', label: 'Timezone (IANA name)', kind: 'text', section: 'general', description: 'Used for daily/weekly/monthly statistics.' },
  { path: 'general.embedColor', label: 'Embed colour', kind: 'text', section: 'general', description: 'Hex such as #5865f2 or a decimal number.' },
  { path: 'general.staffRoleIds', label: 'Staff roles', kind: 'roles', section: 'general', description: 'Members with these roles get moderator access.' },
  { path: 'welcome.channelId', label: 'Welcome channel', kind: 'channel', section: 'general' },
  { path: 'welcome.message', label: 'Welcome message', kind: 'text', section: 'general', long: true, description: 'Placeholders: {user}, {server}, {memberCount}.' },

  { path: 'moderation.ai.strictness', label: 'AI strictness', kind: 'choice', section: 'aimod', choices: [
    { label: 'Relaxed', value: 'relaxed' },
    { label: 'Balanced', value: 'balanced' },
    { label: 'Strict', value: 'strict' },
  ] },
  { path: 'moderation.ai.logChannelId', label: 'AI moderation log channel', kind: 'channel', section: 'aimod' },
  { path: 'moderation.ai.exemptChannelIds', label: 'AI-exempt channels', kind: 'channels', section: 'aimod' },
  { path: 'moderation.ai.exemptRoleIds', label: 'AI-exempt roles', kind: 'roles', section: 'aimod' },
  { path: 'moderation.ai.exemptUserIds', label: 'AI-exempt users', kind: 'users', section: 'aimod' },
  { path: 'moderation.ai.minConfidence', label: 'AI confidence threshold', kind: 'number', section: 'aimod', min: 0, max: 1, step: 0.05 },
  { path: 'moderation.ai.maxAiCallsPerMinute', label: 'AI calls per minute', kind: 'number', section: 'aimod', min: 1, max: 300, step: 1 },

  { path: 'moderation.traditional.warnExpiryDays', label: 'Warning expiry (days, 0 = never)', kind: 'number', section: 'traditional', min: 0, max: 365, step: 1 },
  { path: 'moderation.antiSpam.action', label: 'Anti-spam action', kind: 'choice', section: 'traditional', choices: ACTION_CHOICES },
  { path: 'moderation.antiSpam.maxMessages', label: 'Anti-spam: messages', kind: 'number', section: 'traditional', min: 2, max: 50, step: 1 },
  { path: 'moderation.antiSpam.windowSeconds', label: 'Anti-spam: window (seconds)', kind: 'number', section: 'traditional', min: 1, max: 60, step: 1 },
  { path: 'moderation.antiRaid.action', label: 'Anti-raid action', kind: 'choice', section: 'traditional', choices: [
    { label: 'Log only', value: 'log' },
    { label: 'Kick new joins', value: 'kick' },
    { label: 'Lockdown verification', value: 'lockdown' },
  ] },
  { path: 'moderation.antiRaid.joinsPerMinute', label: 'Anti-raid: joins per minute', kind: 'number', section: 'traditional', min: 2, max: 100, step: 1 },

  { path: 'words.defaultAction', label: 'Default action for new words', kind: 'choice', section: 'words', choices: ACTION_CHOICES },

  { path: 'counter.resetSchedule', label: 'Automatic counter reset', kind: 'choice', section: 'counter', choices: [
    { label: 'Never', value: 'none' },
    { label: 'Daily', value: 'daily' },
    { label: 'Weekly', value: 'weekly' },
    { label: 'Monthly', value: 'monthly' },
  ] },
  { path: 'counter.retentionDays', label: 'Keep counter data (days, 0 = forever)', kind: 'number', section: 'counter', min: 0, max: 3650, step: 1 },
  { path: 'counter.milestones', label: 'Milestones (comma separated)', kind: 'text', section: 'counter', description: 'Example: 50, 100, 250, 500, 1000' },
  { path: 'counter.milestoneChannelId', label: 'Milestone channel', kind: 'channel', section: 'counter' },
  { path: 'counter.exemptChannelIds', label: 'Counter-exempt channels', kind: 'channels', section: 'counter' },
  { path: 'counter.exemptRoleIds', label: 'Counter-exempt roles', kind: 'roles', section: 'counter' },
  { path: 'counter.exemptUserIds', label: 'Counter-exempt users', kind: 'users', section: 'counter' },

  { path: 'ai.personality', label: 'Chat personality', kind: 'text', section: 'chat', description: 'One line such as “friendly, concise and slightly sarcastic”.' },
  { path: 'ai.systemPrompt', label: 'Extra chat instructions', kind: 'text', section: 'chat', long: true },
  { path: 'ai.channelIds', label: 'Allowed chat channels', kind: 'channels', section: 'chat', description: 'Leave empty to allow every channel.' },
  { path: 'ai.memoryLimit', label: 'Chat memory messages', kind: 'number', section: 'chat', min: 0, max: 100, step: 1 },
  { path: 'ai.rateLimitPerMinute', label: 'Chat requests per minute', kind: 'number', section: 'chat', min: 1, max: 60, step: 1 },
  { path: 'ai.maxOutputTokens', label: 'Max reply tokens', kind: 'number', section: 'chat', min: 128, max: 2048, step: 64 },

  { path: 'music.djRoleIds', label: 'DJ roles', kind: 'roles', section: 'music', description: 'Empty = everyone can control music.' },
  { path: 'music.defaultVolume', label: 'Default volume %', kind: 'number', section: 'music', min: 1, max: 100, step: 1 },
  { path: 'music.maxQueueSize', label: 'Max queue size', kind: 'number', section: 'music', min: 1, max: 1000, step: 1 },
  { path: 'music.maxTrackSeconds', label: 'Max track length (seconds)', kind: 'number', section: 'music', min: 30, max: 86_400, step: 30 },
  { path: 'music.leaveOnEmptySeconds', label: 'Leave when empty (seconds)', kind: 'number', section: 'music', min: 0, max: 3600, step: 10 },

  { path: 'logging.defaultChannelId', label: 'Default log channel', kind: 'channel', section: 'logging' },
  ...LOG_CATEGORIES.map<SettingsField>((category) => ({
    path: `logging.categories.${category}.channelId`,
    label: `Log channel · ${LOG_CATEGORY_LABELS[category]}`,
    kind: 'channel',
    section: 'logging',
  })),

  { path: 'permissions.settingsRoleIds', label: 'Settings manager roles', kind: 'roles', section: 'permissions', description: 'These roles may open this settings panel.' },
  { path: 'privacy.purgeChatAfterDays', label: 'Purge AI chat after (days)', kind: 'number', section: 'privacy', min: 1, max: 365, step: 1 },
];

export const SETTINGS_FIELDS: SettingsField[] = [
  ...BASE_FIELDS,
  ...NUMERIC_SETTINGS.filter((numeric) => !BASE_FIELDS.some((field) => field.path === numeric.path)).map<SettingsField>((numeric) => ({
    path: numeric.path,
    label: numeric.label,
    kind: 'number',
    section: numeric.section,
    min: numeric.min,
    max: numeric.max,
    step: numeric.step,
  })),
];

export function fieldFor(path: string): SettingsField | undefined {
  return SETTINGS_FIELDS.find((field) => field.path === path);
}

export function categoryConfidenceField(category: ModerationCategory): SettingsField {
  return {
    path: `moderation.ai.categories.${category}.confidence`,
    label: 'AI confidence for this category',
    kind: 'number',
    section: 'categories',
    min: 0,
    max: 1,
    step: 0.05,
  };
}

function toggleDefs(section: SettingsSectionId): { path: string; label: string }[] {
  return [
    ...FEATURE_TOGGLES.filter((toggle) => toggle.section === section).map((toggle) => ({ path: toggle.path, label: toggle.label })),
    ...EXTRA_TOGGLES.filter((toggle) => toggle.section === section).map((toggle) => ({ path: toggle.path, label: toggle.label })),
  ];
}

function fieldDefs(section: SettingsSectionId): SettingsField[] {
  return SETTINGS_FIELDS.filter((field) => field.section === section);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
}

/** Public, human readable representation of any setting. */
export function formatSettingValue(settings: GuildSettings, path: string): string {
  const value = getSetting(settings, path);
  if (Array.isArray(value)) {
    if (value.length === 0) return 'none';
    return value.map((entry) => `<@${String(entry)}>`).join(', ').slice(0, 200);
  }
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  if (value === null || value === undefined) return 'none';
  if (path === 'general.embedColor' && typeof value === 'number') return `#${value.toString(16).padStart(6, '0')}`;
  if (typeof value === 'number') return String(value);
  return String(value).slice(0, 200) || 'none';
}

function toggleButton(section: SettingsSectionId, path: string, label: string, value: boolean): ButtonBuilder {
  return new ButtonBuilder()
    .setCustomId(`${PANEL_PREFIX}t:${section}:${path}`)
    .setLabel(`${label}: ${value ? 'ON' : 'OFF'}`.slice(0, 80))
    .setStyle(value ? ButtonStyle.Success : ButtonStyle.Secondary);
}

export function navRow(section: SettingsSectionId): Row {
  return new ActionRowBuilder<any>().addComponents(
    new ButtonBuilder().setCustomId(`${PANEL_PREFIX}sec:home`).setLabel('Home').setStyle(ButtonStyle.Secondary).setEmoji('🏠'),
    new ButtonBuilder().setCustomId(`${PANEL_PREFIX}sec:${section}`).setLabel('Refresh').setStyle(ButtonStyle.Secondary).setEmoji('🔄'),
    new ButtonBuilder().setCustomId(`${PANEL_PREFIX}close`).setLabel('Close').setStyle(ButtonStyle.Danger).setEmoji('✖️'),
  );
}

function sectionDescription(section: SettingsSectionId): string {
  switch (section) {
    case 'general':
      return 'Server-wide basics: timezone, colour, staff roles and welcome messages.';
    case 'aimod':
      return 'Gemini reads context to catch what word lists miss. It never acts without passing the confidence and review rules below.';
    case 'categories':
      return 'Every moderation category has its own switch, action and confidence threshold. Counting is configured separately in the counter section.';
    case 'traditional':
      return 'Traditional moderation runs without Gemini: anti-spam, repeated messages, caps, anti-raid and warning expiry.';
    case 'words':
      return 'Your own words and phrases, matched as whole words, substrings or phrases. Use `/word add`, `/word remove`, `/word list` and `/word allow`.';
    case 'counter':
      return 'Counting only — nothing here punishes anyone. Every kind of language has its own switch.';
    case 'leaderboards':
      return 'Leaderboards rank counted occurrences. “Public” lets everyone see them; otherwise responses are private to the requester.';
    case 'chat':
      return 'The Gemini chatbot is independent of AI moderation. It only answers when enabled, mentioned or used with `/ai ask`.';
    case 'music':
      return 'Real playback through yt-dlp and ffmpeg. Music never depends on Gemini.';
    case 'music_ai':
      return 'AI music discovery turns vague requests into a search. Disabling it keeps keyword search and playback working.';
    case 'logging':
      return 'Each log category has its own switch and channel. A missing channel falls back to the default channel.';
    case 'permissions':
      return 'Choose which roles may open this panel and which count as staff. Server administrators always have access.';
    case 'privacy':
      return 'Control whether AI chat history is stored and when it is purged.';
    case 'data':
      return 'Irreversible maintenance. Each action asks for confirmation first.';
    default:
      return '';
  }
}

function overviewFields(settings: GuildSettings): { name: string; value: string; inline?: boolean }[] {
  return [
    {
      name: 'Protection',
      value: [
        `Traditional moderation: ${status(settings.moderation.traditional.enabled)}`,
        `AI moderation: ${status(settings.moderation.ai.enabled)}`,
        `Custom words: ${status(settings.words.detectionEnabled)}`,
        `Anti-spam: ${status(settings.moderation.antiSpam.enabled)}`,
        `Anti-raid: ${status(settings.moderation.antiRaid.enabled)}`,
      ].join('\n'),
      inline: true,
    },
    {
      name: 'Counting',
      value: [
        `Swear counter: ${status(settings.counter.enabled)}`,
        `Leaderboards: ${status(settings.counter.leaderboards)}`,
        `Milestones: ${status(settings.counter.milestoneAnnouncements)}`,
        `Reset: ${settings.counter.resetSchedule}`,
      ].join('\n'),
      inline: true,
    },
    {
      name: 'Extras',
      value: [
        `AI chat: ${status(settings.ai.chatEnabled)}`,
        `Music: ${status(settings.music.enabled)}`,
        `AI discovery: ${status(settings.music.aiDiscovery)}`,
        `Logging: ${status(settings.logging.enabled)}`,
      ].join('\n'),
      inline: true,
    },
  ];
}

function sectionFields(settings: GuildSettings, section: SettingsSectionId): { name: string; value: string; inline?: boolean }[] {
  switch (section) {
    case 'general':
      return [
        {
          name: 'Server',
          value: [
            `Timezone: **${settings.general.timezone}**`,
            `Colour: **${formatSettingValue(settings, 'general.embedColor')}**`,
            `Staff roles: ${settings.general.staffRoleIds.length}`,
            `Staff-only moderation: ${status(settings.general.staffCommandsModOnly)}`,
            `Setup completed: ${status(settings.setupCompleted)}`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Welcome',
          value: [
            `Enabled: ${status(settings.welcome.enabled)}`,
            `Channel: ${settings.welcome.channelId ? `<#${settings.welcome.channelId}>` : 'none'}`,
            `DM new members: ${status(settings.welcome.dmEnabled)}`,
            `Message: ${settings.welcome.message.slice(0, 100)}`,
          ].join('\n'),
          inline: true,
        },
      ];
    case 'aimod':
      return [
        {
          name: 'Engine',
          value: [
            `Enabled: ${status(settings.moderation.ai.enabled)}`,
            `Strictness: **${settings.moderation.ai.strictness}**`,
            `Confidence threshold: **${settings.moderation.ai.minConfidence}**`,
            `Calls/minute: **${settings.moderation.ai.maxAiCallsPerMinute}**`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Safety rails',
          value: [
            `Review bans: ${status(settings.moderation.ai.requireReviewForBan)}`,
            `Review kicks: ${status(settings.moderation.ai.requireReviewForKick)}`,
            `DM actioned: ${status(settings.moderation.ai.dmActionedUsers)}`,
            `Log channel: ${settings.moderation.ai.logChannelId ? `<#${settings.moderation.ai.logChannelId}>` : 'none'}`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Exemptions',
          value: [
            `Channels: ${settings.moderation.ai.exemptChannelIds.length}`,
            `Roles: ${settings.moderation.ai.exemptRoleIds.length}`,
            `Users: ${settings.moderation.ai.exemptUserIds.length}`,
          ].join('\n'),
        },
      ];
    case 'categories': {
      const enabled = MODERATION_CATEGORIES.filter((category) => settings.moderation.ai.categories[category]?.enabled);
      return [
        {
          name: `Categories (${enabled.length}/${MODERATION_CATEGORIES.length} on)`,
          value: MODERATION_CATEGORIES.map((category) => {
            const rule = settings.moderation.ai.categories[category];
            return `${rule?.enabled ? '🟢' : '🔴'} ${CATEGORY_META[category].label} — \`${rule?.action}\` @ ${rule?.confidence}`;
          }).join('\n').slice(0, 1024),
        },
      ];
    }
    case 'traditional':
      return [
        {
          name: 'Traditional',
          value: [
            `Enabled: ${status(settings.moderation.traditional.enabled)}`,
            `DM punished users: ${status(settings.moderation.traditional.dmPunishedUsers)}`,
            `Require reason: ${status(settings.moderation.traditional.requireReason)}`,
            `Warning expiry: ${settings.moderation.traditional.warnExpiryDays} days`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Anti-spam & anti-raid',
          value: [
            `Anti-spam: ${status(settings.moderation.antiSpam.enabled)} (${settings.moderation.antiSpam.maxMessages} / ${settings.moderation.antiSpam.windowSeconds}s → ${settings.moderation.antiSpam.action})`,
            `Anti-raid: ${status(settings.moderation.antiRaid.enabled)} (${settings.moderation.antiRaid.joinsPerMinute}/min → ${settings.moderation.antiRaid.action})`,
          ].join('\n'),
          inline: true,
        },
      ];
    case 'counter':
      return [
        {
          name: 'Counting',
          value: [
            `Enabled: ${status(settings.counter.enabled)}`,
            `Per-user stats: ${status(settings.counter.perUserStats)}`,
            `Server stats: ${status(settings.counter.serverStats)}`,
            `Public stats: ${status(settings.counter.publicStats)}`,
            `Ignore quoted text: ${status(settings.counter.ignoreQuotedText)}`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Schedule',
          value: [
            `Reset: **${settings.counter.resetSchedule}**`,
            `Retention: ${settings.counter.retentionDays === 0 ? 'forever' : `${settings.counter.retentionDays} days`}`,
            `Milestones: ${settings.counter.milestones.join(', ') || 'none'}`,
            `Channel: ${settings.counter.milestoneChannelId ? `<#${settings.counter.milestoneChannelId}>` : 'fallback'}`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Counter categories',
          value: COUNTER_CATEGORIES.map(
            (category) => `${settings.counter.categories[category]?.enabled ? '🟢' : '🔴'} ${COUNTER_CATEGORY_LABELS[category]}`,
          ).join('\n'),
          inline: true,
        },
      ];
    case 'leaderboards':
      return [
        {
          name: 'Visibility',
          value: [
            `Leaderboards: ${status(settings.counter.leaderboards)}`,
            `Public leaderboards: ${status(settings.counter.publicLeaderboards)}`,
            `Public stats: ${status(settings.counter.publicStats)}`,
            `Milestone announcements: ${status(settings.counter.milestoneAnnouncements)}`,
          ].join('\n'),
        },
        {
          name: 'Note',
          value: 'Counter data always comes from real recorded messages. Nothing is generated or estimated.',
        },
      ];
    case 'chat':
      return [
        {
          name: 'Chat',
          value: [
            `Enabled: ${status(settings.ai.chatEnabled)}`,
            `Reply to mentions: ${status(settings.ai.respondToMentions)}`,
            `Channels: ${settings.ai.channelIds.length === 0 ? 'all' : settings.ai.channelIds.map((id) => `<#${id}>`).join(', ')}`,
            `Memory: ${settings.ai.memoryLimit} messages`,
            `Rate limit: ${settings.ai.rateLimitPerMinute}/minute`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Personality',
          value: [
            `Style: ${settings.ai.personality || 'default'}`,
            `Extra instructions: ${settings.ai.systemPrompt ? 'set' : 'none'}`,
          ].join('\n'),
          inline: true,
        },
      ];
    case 'music':
      return [
        {
          name: 'Playback',
          value: [
            `Enabled: ${status(settings.music.enabled)}`,
            `Volume: ${settings.music.defaultVolume}%`,
            `Queue limit: ${settings.music.maxQueueSize}`,
            `Max track: ${Math.round(settings.music.maxTrackSeconds / 60)} min`,
            `Leave when empty: ${settings.music.leaveOnEmptySeconds}s`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Queueing',
          value: [
            `Autoplay: ${status(settings.music.autoplay)}`,
            `Smart queue: ${status(settings.music.smartQueue)}`,
            `Prefer originals: ${status(settings.music.prioritizeOriginals)}`,
            `Allow explicit: ${status(settings.music.allowExplicit)}`,
            `DJ roles: ${settings.music.djRoleIds.length === 0 ? 'everyone' : settings.music.djRoleIds.length}`,
          ].join('\n'),
          inline: true,
        },
      ];
    case 'music_ai':
      return [
        {
          name: 'Discovery',
          value: [
            `AI discovery: ${status(settings.music.aiDiscovery)}`,
            `Prefer originals: ${status(settings.music.prioritizeOriginals)}`,
            'Keyword fallback: always on',
          ].join('\n'),
        },
        {
          name: 'How it works',
          value: 'Gemini only turns a request into a search query and ranks candidates. Playback itself is yt-dlp + ffmpeg and works without Gemini.',
        },
      ];
    case 'logging':
      return [
        {
          name: 'Logging',
          value: [
            `Enabled: ${status(settings.logging.enabled)}`,
            `Default channel: ${settings.logging.defaultChannelId ? `<#${settings.logging.defaultChannelId}>` : 'none'}`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Categories',
          value: LOG_CATEGORIES.map((category) => {
            const rule = settings.logging.categories[category];
            const channel = rule.channelId ?? settings.logging.defaultChannelId;
            return `${rule.enabled ? '🟢' : '🔴'} ${LOG_CATEGORY_LABELS[category]} → ${channel ? `<#${channel}>` : 'no channel'}`;
          }).join('\n').slice(0, 1024),
        },
      ];
    case 'permissions':
      return [
        {
          name: 'Access',
          value: [
            `Staff roles: ${settings.general.staffRoleIds.length === 0 ? 'none configured' : settings.general.staffRoleIds.map((id) => `<@&${id}>`).join(', ')}`,
            `Settings manager roles: ${settings.permissions.settingsRoleIds.length === 0 ? 'none configured' : settings.permissions.settingsRoleIds.map((id) => `<@&${id}>`).join(', ')}`,
          ].join('\n'),
        },
        {
          name: 'Always allowed',
          value: 'Server owner, **Administrator** and **Manage Server** always have full access. Moderators keep Kick/Ban/Timeout/Manage Messages permissions.',
        },
      ];
    case 'privacy':
      return [
        {
          name: 'AI chat data',
          value: [
            `Store chat history: ${status(settings.privacy.storeAiChatHistory)}`,
            `Purge after: ${settings.privacy.purgeChatAfterDays} days`,
          ].join('\n'),
        },
        {
          name: 'What is stored',
          value: 'Settings, counter occurrences, moderation cases, warnings and (optionally) AI chat messages. No message content is stored for counting — only the matched term key and a safe label.',
        },
      ];
    case 'data':
      return [
        {
          name: 'Danger zone',
          value: 'These actions permanently delete server data. Each one asks for confirmation before running.',
        },
      ];
    default:
      return [];
  }
}

export type PanelSection = SettingsSectionId | 'home';

export interface PanelOptions {
  settings: GuildSettings;
  section: PanelSection;
  focusCategory?: ModerationCategory;
  confirmAction?: string;
  notice?: string;
}

export function buildSettingsPanel(options: PanelOptions): { embeds: EmbedBuilder[]; components: Row[] } {
  const { settings, section } = options;
  const intro =
    section === 'home'
      ? 'Everything is configured per server and saved instantly. Pick a section below; nothing is forced on.'
      : sectionDescription(section);
  const embed = new EmbedBuilder()
    .setColor(settings.general.embedColor || COLORS.primary)
    .setTitle(`Settings · ${section === 'home' ? 'Overview' : SECTION_LABELS[section]}`)
    .setFooter({ text: 'Every option is saved instantly for this server.' })
    .setTimestamp(new Date());

  if (options.notice) embed.setDescription(`✅ ${options.notice}\n\n${intro}`);
  else embed.setDescription(intro);

  const components: Row[] = [];

  if (section === 'home') {
    embed.addFields(overviewFields(settings));
    const select = new StringSelectMenuBuilder()
      .setCustomId(`${PANEL_PREFIX}sec`)
      .setPlaceholder('Open a settings section…')
      .addOptions(
        SETTINGS_SECTIONS.map((id) =>
          new StringSelectMenuOptionBuilder().setLabel(SECTION_LABELS[id]).setValue(id),
        ),
      );
    components.push(new ActionRowBuilder<any>().addComponents(select));
    components.push(
      new ActionRowBuilder<any>().addComponents(
        new ButtonBuilder().setCustomId(`${PANEL_PREFIX}sec:general`).setLabel('Start here').setStyle(ButtonStyle.Primary).setEmoji('⚙️'),
        new ButtonBuilder().setCustomId(`${PANEL_PREFIX}sec:data`).setLabel('Data management').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`${PANEL_PREFIX}close`).setLabel('Close').setStyle(ButtonStyle.Danger),
      ),
    );
    return { embeds: [embed], components };
  }

  if (section === 'data') {
    embed.addFields(sectionFields(settings, section));
    if (options.confirmAction) {
      const labels: Record<string, string> = {
        resetcounter: 'Delete every counted occurrence for this server?',
        clearwarnings: 'Clear all warnings for this server?',
        clearwords: 'Delete every custom word and allowlist entry?',
        resetsettings: 'Reset **every** setting back to defaults?',
        purgeuser: 'Delete all stored data for the selected member?',
      };
      embed.setTitle('Confirm action');
      embed.setDescription(`⚠️ ${labels[options.confirmAction] ?? 'Are you sure?'}`);
      embed.setColor(COLORS.danger);
      components.push(
        new ActionRowBuilder<any>().addComponents(
          new ButtonBuilder()
            .setCustomId(`${PANEL_PREFIX}do:${options.confirmAction}`)
            .setLabel('Yes, delete it')
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId(`${PANEL_PREFIX}sec:data`).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
        ),
      );
      return { embeds: [embed], components };
    }
    components.push(
      new ActionRowBuilder<any>().addComponents(
        new ButtonBuilder().setCustomId(`${PANEL_PREFIX}confirm:resetcounter`).setLabel('Reset counter data').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`${PANEL_PREFIX}confirm:clearwarnings`).setLabel('Clear warnings').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`${PANEL_PREFIX}confirm:clearwords`).setLabel('Delete custom words').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`${PANEL_PREFIX}confirm:resetsettings`).setLabel('Reset all settings').setStyle(ButtonStyle.Danger),
      ),
    );
    components.push(
      new ActionRowBuilder<any>().addComponents(
        new UserSelectMenuBuilder().setCustomId(`${PANEL_PREFIX}purgeuser`).setPlaceholder('Purge one member’s stored data…').setMaxValues(1),
      ),
    );
    components.push(navRow(section));
    return { embeds: [embed], components };
  }

  embed.addFields(sectionFields(settings, section));

  if (section === 'categories') {
    const category = options.focusCategory;
    if (category) {
      const rule = settings.moderation.ai.categories[category];
      const meta = CATEGORY_META[category];
      embed.setTitle(`Category · ${meta.label}`);
      embed.setDescription(`${meta.description}\n\nSensitive category: **${meta.sensitive ? 'yes' : 'no'}**. Sensitive matches are checked by Gemini when AI moderation is on; if Gemini fails, the configured action still runs.`);
      embed.addFields(
        { name: 'Status', value: status(rule?.enabled ?? false), inline: true },
        { name: 'Action', value: `\`${rule?.action}\``, inline: true },
        { name: 'AI confidence', value: `${rule?.confidence}`, inline: true },
      );
      components.push(
        new ActionRowBuilder<any>().addComponents(
          new ButtonBuilder()
            .setCustomId(`${PANEL_PREFIX}cattoggle:${category}`)
            .setLabel(rule?.enabled ? 'Disable category' : 'Enable category')
            .setStyle(rule?.enabled ? ButtonStyle.Secondary : ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(`${PANEL_PREFIX}field:moderation.ai.categories.${category}.confidence`)
            .setLabel(`Confidence: ${rule?.confidence}`)
            .setStyle(ButtonStyle.Primary),
        ),
      );
      components.push(
        new ActionRowBuilder<any>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`${PANEL_PREFIX}cataction:${category}`)
            .setPlaceholder('Choose what happens when this matches…')
            .addOptions(
              MODERATION_ACTIONS.map((action) =>
                new StringSelectMenuOptionBuilder().setLabel(action).setValue(action).setDefault(action === rule?.action),
              ),
            ),
        ),
      );
      components.push(
        new ActionRowBuilder<any>().addComponents(
          new ButtonBuilder().setCustomId(`${PANEL_PREFIX}catsback`).setLabel('All categories').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(`${PANEL_PREFIX}sec:categories`).setLabel('Refresh').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(`${PANEL_PREFIX}close`).setLabel('Close').setStyle(ButtonStyle.Danger),
        ),
      );
      return { embeds: [embed], components };
    }

    const select = new StringSelectMenuBuilder()
      .setCustomId(`${PANEL_PREFIX}catsel`)
      .setPlaceholder('Edit one moderation category…')
      .addOptions(
        MODERATION_CATEGORIES.map((category) => {
          const rule = settings.moderation.ai.categories[category];
          return new StringSelectMenuOptionBuilder()
            .setLabel(`${CATEGORY_META[category].label} (${rule?.enabled ? 'on' : 'off'} · ${rule?.action})`.slice(0, 100))
            .setValue(category);
        }),
      );
    components.push(new ActionRowBuilder<any>().addComponents(select));
    components.push(navRow(section));
    return { embeds: [embed], components };
  }

  // ── Toggles plus the field picker ─────────────────────────────────────────
  const toggles = toggleDefs(section);
  for (const group of chunk(toggles, 5)) {
    components.push(
      new ActionRowBuilder<any>().addComponents(
        ...group.map((toggle) => toggleButton(section, toggle.path, toggle.label, Boolean(getSetting(settings, toggle.path)))),
      ),
    );
  }

  const fields = fieldDefs(section);
  if (fields.length > 0) {
    const select = new StringSelectMenuBuilder()
      .setCustomId(`${PANEL_PREFIX}edit:${section}`)
      .setPlaceholder('Change a channel, role, number or text setting…')
      .addOptions(
        fields.slice(0, 25).map((field) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(field.label.slice(0, 100))
            .setValue(field.path)
            .setDescription(`Now: ${formatSettingValue(settings, field.path)}`.slice(0, 100)),
        ),
      );
    components.push(new ActionRowBuilder<any>().addComponents(select));
  }

  if (section === 'words') {
    embed.addFields({
      name: 'Commands',
      value: '`/word add` · `/word remove` · `/word list` · `/word allow` · `/word unallow`',
    });
  }

  components.push(navRow(section));
  return { embeds: [embed], components };
}

/** Small focused view for exactly one field, with the right friendly control. */
export function buildFieldPanel(
  settings: GuildSettings,
  field: SettingsField,
  fromSection: SettingsSectionId,
): { embeds: EmbedBuilder[]; components: Row[] } {
  const value = getSetting(settings, field.path);
  const embed = new EmbedBuilder()
    .setColor(settings.general.embedColor || COLORS.primary)
    .setTitle(`Setting · ${field.label}`)
    .setDescription(field.description ?? 'Pick a value below. Changes save instantly.')
    .addFields({ name: 'Current value', value: formatSettingValue(settings, field.path) })
    .setFooter({ text: SECTION_LABELS[fromSection] })
    .setTimestamp(new Date());

  const components: Row[] = [];
  if (field.kind === 'channel' || field.kind === 'channels') {
    const select = new ChannelSelectMenuBuilder()
      .setCustomId(`${PANEL_PREFIX}set:${fromSection}:${field.path}`)
      .setPlaceholder('Choose a channel…')
      .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildStageVoice)
      .setMaxValues(field.kind === 'channels' ? 25 : 1);
    components.push(new ActionRowBuilder<any>().addComponents(select));
  } else if (field.kind === 'role' || field.kind === 'roles') {
    const select = new RoleSelectMenuBuilder()
      .setCustomId(`${PANEL_PREFIX}set:${fromSection}:${field.path}`)
      .setPlaceholder('Choose role(s)…')
      .setMaxValues(field.kind === 'roles' ? 25 : 1);
    components.push(new ActionRowBuilder<any>().addComponents(select));
  } else if (field.kind === 'user' || field.kind === 'users') {
    const select = new UserSelectMenuBuilder()
      .setCustomId(`${PANEL_PREFIX}set:${fromSection}:${field.path}`)
      .setPlaceholder('Choose member(s)…')
      .setMaxValues(field.kind === 'users' ? 25 : 1);
    components.push(new ActionRowBuilder<any>().addComponents(select));
  } else if (field.kind === 'choice') {
    const select = new StringSelectMenuBuilder()
      .setCustomId(`${PANEL_PREFIX}set:${fromSection}:${field.path}`)
      .setPlaceholder('Choose a value…')
      .addOptions(
        (field.choices ?? []).map((choice) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(choice.label.slice(0, 100))
            .setValue(choice.value)
            .setDefault(choice.value === String(value ?? '')),
        ),
      );
    components.push(new ActionRowBuilder<any>().addComponents(select));
  } else {
    components.push(
      new ActionRowBuilder<any>().addComponents(
        new ButtonBuilder()
          .setCustomId(`${PANEL_PREFIX}field:${field.path}`)
          .setLabel(field.kind === 'number' ? 'Enter a number' : 'Enter text')
          .setStyle(ButtonStyle.Primary),
      ),
    );
  }

  const backRow = new ActionRowBuilder<any>().addComponents(
    new ButtonBuilder().setCustomId(`${PANEL_PREFIX}sec:${fromSection}`).setLabel('Back').setStyle(ButtonStyle.Secondary).setEmoji('↩️'),
    new ButtonBuilder().setCustomId(`${PANEL_PREFIX}close`).setLabel('Close').setStyle(ButtonStyle.Danger),
  );
  if (field.kind === 'channel' || field.kind === 'role' || field.kind === 'user') {
    backRow.addComponents(
      new ButtonBuilder()
        .setCustomId(`${PANEL_PREFIX}clear:${fromSection}:${field.path}`)
        .setLabel('Clear')
        .setStyle(ButtonStyle.Secondary),
    );
  }
  components.push(backRow);
  return { embeds: [embed], components };
}


