/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
/**
 * Per-server configuration.
 *
 * Everything here is stored as one JSON document per guild in SQLite, merged
 * over DEFAULT_SETTINGS so new options added in later versions keep working
 * without a data migration. Every feature is independently switchable.
 */

export const MODERATION_CATEGORIES = [
  'general_profanity',
  'strong_profanity',
  'racial_slurs',
  'racism',
  'hate_speech',
  'homophobia',
  'transphobia',
  'sexism',
  'religious_discrimination',
  'harassment',
  'bullying',
  'threats',
  'sexual_harassment',
  'spam',
  'flooding',
  'scams',
  'phishing',
  'malicious_links',
  'excessive_caps',
  'repeated_messages',
  'nsfw',
] as const;

export type ModerationCategory = (typeof MODERATION_CATEGORIES)[number];

/** What the bot may do when a rule matches. */
export const MODERATION_ACTIONS = [
  'ignore',
  'count',
  'log',
  'warn',
  'delete',
  'timeout',
  'kick',
  'ban',
] as const;

export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

/** Actions that punish a member (used for the "never ban on a guess" rule). */
export const PUNITIVE_ACTIONS: ModerationAction[] = ['warn', 'delete', 'timeout', 'kick', 'ban'];

export interface CategoryMeta {
  label: string;
  description: string;
  /** Suggested action, also used when enabling a category from the panel. */
  defaultAction: ModerationAction;
  defaultConfidence: number;
  sensitive: boolean;
}

export const CATEGORY_META: Record<ModerationCategory, CategoryMeta> = {
  general_profanity: {
    label: 'General profanity',
    description: 'Mild swearing used casually.',
    defaultAction: 'log',
    defaultConfidence: 0.6,
    sensitive: false,
  },
  strong_profanity: {
    label: 'Strong profanity',
    description: 'Severe swearing directed at nobody in particular.',
    defaultAction: 'warn',
    defaultConfidence: 0.75,
    sensitive: false,
  },
  racial_slurs: {
    label: 'Racial slurs',
    description: 'Slurs targeting race or ethnicity, including as "jokes".',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: true,
  },
  racism: {
    label: 'Racism',
    description: 'Racist statements, generalisations or supremacy.',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: true,
  },
  hate_speech: {
    label: 'Hate speech',
    description: 'Dehumanising or attacking a protected group.',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: true,
  },
  homophobia: {
    label: 'Homophobia',
    description: 'Slurs or attacks against gay and bisexual people.',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: true,
  },
  transphobia: {
    label: 'Transphobia',
    description: 'Slurs or attacks against trans people.',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: true,
  },
  sexism: {
    label: 'Sexism',
    description: 'Sexist insults, stereotypes or degradation.',
    defaultAction: 'warn',
    defaultConfidence: 0.75,
    sensitive: true,
  },
  religious_discrimination: {
    label: 'Religious discrimination',
    description: 'Attacks on people because of their religion.',
    defaultAction: 'warn',
    defaultConfidence: 0.75,
    sensitive: true,
  },
  harassment: {
    label: 'Harassment',
    description: 'Targeted insults, dogpiling or unwanted attention.',
    defaultAction: 'delete',
    defaultConfidence: 0.75,
    sensitive: true,
  },
  bullying: {
    label: 'Bullying',
    description: 'Repeated demeaning behaviour toward someone.',
    defaultAction: 'warn',
    defaultConfidence: 0.72,
    sensitive: true,
  },
  threats: {
    label: 'Threats',
    description: 'Threats of violence or harm, including "kill yourself".',
    defaultAction: 'delete',
    defaultConfidence: 0.7,
    sensitive: true,
  },
  sexual_harassment: {
    label: 'Sexual harassment',
    description: 'Unwanted sexual comments, requests or imagery.',
    defaultAction: 'delete',
    defaultConfidence: 0.75,
    sensitive: true,
  },
  spam: {
    label: 'Spam',
    description: 'Repeated unsolicited advertising or noise.',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: false,
  },
  flooding: {
    label: 'Flooding',
    description: 'Message floods that disrupt a channel.',
    defaultAction: 'timeout',
    defaultConfidence: 0.8,
    sensitive: false,
  },
  scams: {
    label: 'Scams',
    description: 'Free Nitro, fake giveaways, crypto bait.',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: false,
  },
  phishing: {
    label: 'Phishing',
    description: 'Credential-stealing links and impersonation.',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: false,
  },
  malicious_links: {
    label: 'Malicious links',
    description: 'Known-bad domains and suspicious redirects.',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: false,
  },
  excessive_caps: {
    label: 'Excessive caps',
    description: 'SHOUTING IN CAPS.',
    defaultAction: 'log',
    defaultConfidence: 0.9,
    sensitive: false,
  },
  repeated_messages: {
    label: 'Repeated messages',
    description: 'The same message posted over and over.',
    defaultAction: 'warn',
    defaultConfidence: 0.9,
    sensitive: false,
  },
  nsfw: {
    label: 'NSFW content',
    description: 'Adult content outside age-restricted channels.',
    defaultAction: 'delete',
    defaultConfidence: 0.8,
    sensitive: true,
  },
};

export const COUNTER_CATEGORIES = ['general', 'strong', 'insults', 'slurs', 'custom'] as const;
export type CounterCategory = (typeof COUNTER_CATEGORIES)[number];

export const COUNTER_CATEGORY_LABELS: Record<CounterCategory, string> = {
  general: 'General swearing',
  strong: 'Strong profanity',
  insults: 'Insults',
  slurs: 'Slurs (safe labels only)',
  custom: 'Administrator word list',
};

export const LOG_CATEGORIES = [
  'messages',
  'members',
  'roles',
  'channels',
  'moderation',
  'ai_moderation',
  'counter',
  'music',
  'errors',
] as const;
export type LogCategory = (typeof LOG_CATEGORIES)[number];

export const LOG_CATEGORY_LABELS: Record<LogCategory, string> = {
  messages: 'Message deletes & edits',
  members: 'Member joins & leaves',
  roles: 'Role changes',
  channels: 'Channel changes',
  moderation: 'Moderation actions',
  ai_moderation: 'AI moderation decisions',
  counter: 'Counter events',
  music: 'Music errors',
  errors: 'Bot errors',
};

export interface CategoryRule {
  enabled: boolean;
  action: ModerationAction;
  /** Minimum AI confidence (0-1) before the action runs. */
  confidence: number;
}

export interface GuildSettings {
  version: number;
  setupCompleted: boolean;
  general: {
    timezone: string;
    staffRoleIds: string[];
    staffCommandsModOnly: boolean;
    embedColor: number;
  };
  moderation: {
    traditional: {
      enabled: boolean;
      dmPunishedUsers: boolean;
      requireReason: boolean;
      warnExpiryDays: number;
    };
    ai: {
      enabled: boolean;
      strictness: 'relaxed' | 'balanced' | 'strict';
      minConfidence: number;
      categories: Record<ModerationCategory, CategoryRule>;
      exemptRoleIds: string[];
      exemptChannelIds: string[];
      exemptUserIds: string[];
      logChannelId: string | null;
      requireReviewForBan: boolean;
      requireReviewForKick: boolean;
      maxAiCallsPerMinute: number;
      dmActionedUsers: boolean;
    };
    antiSpam: {
      enabled: boolean;
      maxMessages: number;
      windowSeconds: number;
      action: ModerationAction;
    };
    antiRaid: {
      enabled: boolean;
      joinsPerMinute: number;
      action: 'log' | 'kick' | 'lockdown';
    };
  };
  words: {
    detectionEnabled: boolean;
    defaultAction: ModerationAction;
  };
  counter: {
    enabled: boolean;
    perUserStats: boolean;
    serverStats: boolean;
    publicStats: boolean;
    leaderboards: boolean;
    publicLeaderboards: boolean;
    milestoneAnnouncements: boolean;
    milestones: number[];
    milestoneChannelId: string | null;
    resetSchedule: 'none' | 'daily' | 'weekly' | 'monthly';
    retentionDays: number;
    exemptChannelIds: string[];
    exemptRoleIds: string[];
    exemptUserIds: string[];
    ignoreQuotedText: boolean;
    categories: Record<CounterCategory, { enabled: boolean; label: string }>;
  };
  ai: {
    chatEnabled: boolean;
    respondToMentions: boolean;
    channelIds: string[];
    personality: string;
    systemPrompt: string;
    memoryLimit: number;
    rateLimitPerMinute: number;
    maxOutputTokens: number;
  };
  music: {
    enabled: boolean;
    aiDiscovery: boolean;
    defaultVolume: number;
    maxQueueSize: number;
    maxTrackSeconds: number;
    autoplay: boolean;
    smartQueue: boolean;
    prioritizeOriginals: boolean;
    allowExplicit: boolean;
    djRoleIds: string[];
    leaveOnEmptySeconds: number;
  };
  logging: {
    enabled: boolean;
    defaultChannelId: string | null;
    categories: Record<LogCategory, { enabled: boolean; channelId: string | null }>;
  };
  welcome: {
    enabled: boolean;
    channelId: string | null;
    message: string;
    dmEnabled: boolean;
  };
  privacy: {
    storeAiChatHistory: boolean;
    purgeChatAfterDays: number;
  };
  permissions: {
    settingsRoleIds: string[];
  };
}

function defaultCategories(): Record<ModerationCategory, CategoryRule> {
  const out = {} as Record<ModerationCategory, CategoryRule>;
  for (const id of MODERATION_CATEGORIES) {
    const meta = CATEGORY_META[id];
    out[id] = {
      enabled: true,
      action: meta.defaultAction,
      confidence: meta.defaultConfidence,
    };
  }
  return out;
}

function defaultCounterCategories(): Record<CounterCategory, { enabled: boolean; label: string }> {
  return {
    general: { enabled: true, label: COUNTER_CATEGORY_LABELS.general },
    strong: { enabled: true, label: COUNTER_CATEGORY_LABELS.strong },
    insults: { enabled: true, label: COUNTER_CATEGORY_LABELS.insults },
    slurs: { enabled: true, label: COUNTER_CATEGORY_LABELS.slurs },
    custom: { enabled: true, label: COUNTER_CATEGORY_LABELS.custom },
  };
}

function defaultLogging(): Record<LogCategory, { enabled: boolean; channelId: string | null }> {
  const out = {} as Record<LogCategory, { enabled: boolean; channelId: string | null }>;
  for (const id of LOG_CATEGORIES) out[id] = { enabled: false, channelId: null };
  return out;
}

export function DEFAULT_SETTINGS(): GuildSettings {
  return {
    version: 1,
    setupCompleted: false,
    general: {
      timezone: 'UTC',
      staffRoleIds: [],
      staffCommandsModOnly: true,
      embedColor: 0x5865f2,
    },
    moderation: {
      traditional: {
        enabled: true,
        dmPunishedUsers: true,
        requireReason: false,
        warnExpiryDays: 0,
      },
      ai: {
        enabled: true,
        strictness: 'balanced',
        minConfidence: 0.7,
        categories: defaultCategories(),
        exemptRoleIds: [],
        exemptChannelIds: [],
        exemptUserIds: [],
        logChannelId: null,
        requireReviewForBan: true,
        requireReviewForKick: true,
        maxAiCallsPerMinute: 20,
        dmActionedUsers: false,
      },
      antiSpam: { enabled: true, maxMessages: 8, windowSeconds: 6, action: 'timeout' },
      antiRaid: { enabled: false, joinsPerMinute: 8, action: 'log' },
    },
    words: { detectionEnabled: true, defaultAction: 'delete' },
    counter: {
      enabled: true,
      perUserStats: true,
      serverStats: true,
      publicStats: true,
      leaderboards: true,
      publicLeaderboards: true,
      milestoneAnnouncements: true,
      milestones: [50, 100, 250, 500, 1000],
      milestoneChannelId: null,
      resetSchedule: 'none',
      retentionDays: 0,
      exemptChannelIds: [],
      exemptRoleIds: [],
      exemptUserIds: [],
      ignoreQuotedText: true,
      categories: defaultCounterCategories(),
    },
    ai: {
      chatEnabled: true,
      respondToMentions: true,
      channelIds: [],
      personality: 'friendly, concise and helpful',
      systemPrompt: '',
      memoryLimit: 20,
      rateLimitPerMinute: 5,
      maxOutputTokens: 800,
    },
    music: {
      enabled: true,
      aiDiscovery: true,
      defaultVolume: 70,
      maxQueueSize: 100,
      maxTrackSeconds: 60 * 60,
      autoplay: false,
      smartQueue: true,
      prioritizeOriginals: true,
      allowExplicit: true,
      djRoleIds: [],
      leaveOnEmptySeconds: 120,
    },
    logging: { enabled: true, defaultChannelId: null, categories: defaultLogging() },
    welcome: { enabled: false, channelId: null, message: 'Welcome {user} to {server}!', dmEnabled: false },
    privacy: { storeAiChatHistory: true, purgeChatAfterDays: 30 },
    permissions: { settingsRoleIds: [] },
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Deep merge a stored (possibly older) document over defaults. */
export function deepMerge<T>(base: T, patch: unknown): T {
  if (patch === undefined || patch === null) return base;
  if (Array.isArray(base)) {
    return (Array.isArray(patch) ? patch : base) as T;
  }
  if (isPlainObject(base)) {
    if (!isPlainObject(patch)) return base;
    const out: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(patch)) {
      out[key] = key in out ? deepMerge((base as Record<string, unknown>)[key], value) : value;
    }
    return out as T;
  }
  if (typeof base === 'number') {
    const num = typeof patch === 'number' ? patch : Number(patch);
    return (Number.isFinite(num) ? num : base) as T;
  }
  if (typeof base === 'boolean') {
    return (typeof patch === 'boolean' ? patch : base) as T;
  }
  if (typeof base === 'string') {
    return (typeof patch === 'string' ? patch : base) as T;
  }
  return patch as T;
}

export function resolveSettings(raw: unknown): GuildSettings {
  return deepMerge(DEFAULT_SETTINGS(), raw);
}

/** Dot-path read, e.g. getSetting(settings, 'moderation.ai.enabled'). */
export function getSetting(settings: GuildSettings, path: string): unknown {
  let node: unknown = settings;
  for (const part of path.split('.')) {
    if (!isPlainObject(node)) return undefined;
    node = node[part];
  }
  return node;
}

/** Immutably set a dot-path, returning a new settings object. */
export function setSetting(settings: GuildSettings, path: string, value: unknown): GuildSettings {
  const parts = path.split('.');
  const clone = structuredClone(settings) as unknown as Record<string, unknown>;
  let node: Record<string, unknown> = clone;
  for (const part of parts.slice(0, -1)) {
    const next = node[part];
    if (!isPlainObject(next)) node[part] = {};
    node = node[part] as Record<string, unknown>;
  }
  const last = parts[parts.length - 1];
  if (last) node[last] = value;
  return clone as unknown as GuildSettings;
}

export interface FeatureToggle {
  /** Dot path into GuildSettings. */
  path: string;
  label: string;
  section: SettingsSectionId;
  description?: string;
}

export const SETTINGS_SECTIONS = [
  'general',
  'aimod',
  'categories',
  'traditional',
  'words',
  'counter',
  'leaderboards',
  'chat',
  'music',
  'music_ai',
  'logging',
  'permissions',
  'privacy',
  'data',
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number];

export const SECTION_LABELS: Record<SettingsSectionId, string> = {
  general: 'General',
  aimod: 'AI moderation',
  categories: 'Moderation categories',
  traditional: 'Traditional moderation',
  words: 'Custom word filters',
  counter: 'Swear counter',
  leaderboards: 'Leaderboards',
  chat: 'AI chatbot',
  music: 'Music',
  music_ai: 'AI music discovery',
  logging: 'Logging',
  permissions: 'Permissions',
  privacy: 'Privacy',
  data: 'Data management',
};

/** Every boolean feature toggle surfaced in the settings panel. */
export const FEATURE_TOGGLES: FeatureToggle[] = [
  { path: 'moderation.ai.enabled', label: 'AI moderation', section: 'aimod', description: 'Gemini context-aware moderation' },
  { path: 'moderation.ai.requireReviewForBan', label: 'Review bans', section: 'aimod', description: 'AI may never ban without moderator review' },
  { path: 'moderation.ai.requireReviewForKick', label: 'Review kicks', section: 'aimod' },
  { path: 'moderation.ai.dmActionedUsers', label: 'DM actioned users', section: 'aimod' },
  { path: 'moderation.traditional.enabled', label: 'Traditional moderation', section: 'traditional' },
  { path: 'moderation.traditional.dmPunishedUsers', label: 'DM punished users', section: 'traditional' },
  { path: 'moderation.traditional.requireReason', label: 'Require reasons', section: 'traditional' },
  { path: 'moderation.antiSpam.enabled', label: 'Anti-spam', section: 'traditional' },
  { path: 'moderation.antiRaid.enabled', label: 'Anti-raid', section: 'traditional' },
  { path: 'words.detectionEnabled', label: 'Custom word detection', section: 'words' },
  { path: 'counter.enabled', label: 'Swear counter', section: 'counter' },
  { path: 'counter.perUserStats', label: 'Per-user statistics', section: 'counter' },
  { path: 'counter.serverStats', label: 'Server statistics', section: 'counter' },
  { path: 'counter.publicStats', label: 'Public statistics', section: 'counter' },
  { path: 'counter.ignoreQuotedText', label: 'Ignore quoted text', section: 'counter' },
  { path: 'counter.leaderboards', label: 'Leaderboards', section: 'leaderboards' },
  { path: 'counter.publicLeaderboards', label: 'Public leaderboards', section: 'leaderboards' },
  { path: 'counter.milestoneAnnouncements', label: 'Milestone announcements', section: 'leaderboards' },
  { path: 'ai.chatEnabled', label: 'AI chatbot', section: 'chat' },
  { path: 'ai.respondToMentions', label: 'Reply to mentions', section: 'chat' },
  { path: 'music.enabled', label: 'Music playback', section: 'music' },
  { path: 'music.autoplay', label: 'Autoplay', section: 'music' },
  { path: 'music.smartQueue', label: 'Smart queue', section: 'music' },
  { path: 'music.prioritizeOriginals', label: 'Prefer original releases', section: 'music' },
  { path: 'music.allowExplicit', label: 'Allow explicit tracks', section: 'music' },
  { path: 'music.aiDiscovery', label: 'AI music discovery', section: 'music_ai' },
  { path: 'welcome.enabled', label: 'Welcome messages', section: 'general' },
  { path: 'logging.enabled', label: 'Logging', section: 'logging' },
  { path: 'privacy.storeAiChatHistory', label: 'Store AI chat history', section: 'privacy' },
];

export const NUMERIC_SETTINGS: { path: string; label: string; section: SettingsSectionId; min: number; max: number; step: number; kind: 'int' | 'float' }[] = [
  { path: 'moderation.ai.minConfidence', label: 'AI confidence threshold', section: 'aimod', min: 0, max: 1, step: 0.05, kind: 'float' },
  { path: 'moderation.ai.maxAiCallsPerMinute', label: 'AI calls / minute', section: 'aimod', min: 1, max: 300, step: 1, kind: 'int' },
  { path: 'moderation.antiSpam.maxMessages', label: 'Anti-spam messages', section: 'traditional', min: 2, max: 50, step: 1, kind: 'int' },
  { path: 'moderation.antiSpam.windowSeconds', label: 'Anti-spam window (s)', section: 'traditional', min: 1, max: 60, step: 1, kind: 'int' },
  { path: 'counter.retentionDays', label: 'Counter retention (days, 0 = forever)', section: 'counter', min: 0, max: 3650, step: 1, kind: 'int' },
  { path: 'ai.memoryLimit', label: 'Chat memory messages', section: 'chat', min: 0, max: 100, step: 1, kind: 'int' },
  { path: 'ai.rateLimitPerMinute', label: 'Chat rate limit / minute', section: 'chat', min: 1, max: 60, step: 1, kind: 'int' },
  { path: 'music.defaultVolume', label: 'Default volume %', section: 'music', min: 1, max: 100, step: 1, kind: 'int' },
  { path: 'music.maxQueueSize', label: 'Max queue size', section: 'music', min: 1, max: 1000, step: 1, kind: 'int' },
  { path: 'privacy.purgeChatAfterDays', label: 'Purge AI chat after (days)', section: 'privacy', min: 1, max: 365, step: 1, kind: 'int' },
];
