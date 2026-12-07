/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { Db } from '../index.js';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  userId: string;
  createdAt: number;
  username?: string;
}

export class ChatRepository {
  constructor(private readonly db: Db) {}

  add(guildId: string, channelId: string, userId: string, role: 'user' | 'assistant', content: string): void {
    this.db
      .prepare(
        'INSERT INTO chat_messages (guild_id, channel_id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(guildId, channelId, userId, role, content, Date.now());
  }

  /** Most recent messages in a channel, oldest first. */
  history(guildId: string, channelId: string, limit: number): ChatMessage[] {
    if (limit <= 0) return [];
    const rows = this.db
      .prepare(
        `SELECT role, content, user_id AS userId, created_at AS createdAt FROM chat_messages
         WHERE guild_id = ? AND channel_id = ? ORDER BY id DESC LIMIT ?`,
      )
      .all(guildId, channelId, limit) as ChatMessage[];
    return rows.reverse();
  }

  clearChannel(guildId: string, channelId: string): number {
    return this.db
      .prepare('DELETE FROM chat_messages WHERE guild_id = ? AND channel_id = ?')
      .run(guildId, channelId).changes;
  }

  clearUser(guildId: string, userId: string): number {
    return this.db
      .prepare('DELETE FROM chat_messages WHERE guild_id = ? AND user_id = ?')
      .run(guildId, userId).changes;
  }

  purgeOlderThan(cutoff: number): number {
    return this.db.prepare('DELETE FROM chat_messages WHERE created_at < ?').run(cutoff).changes;
  }

  purgeGuild(guildId: string): number {
    return this.db.prepare('DELETE FROM chat_messages WHERE guild_id = ?').run(guildId).changes;
  }
}
