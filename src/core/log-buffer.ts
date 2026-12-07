/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
/**
 * A small in-memory log ring buffer that feeds the web dashboard.
 *
 * Pino writes each record as a JSON line. The buffer keeps a bounded window in
 * memory (never on disk) and lets connected browsers subscribe to new records.
 * Credentials are already redacted by the pino configuration before they reach
 * this buffer.
 */
export interface LogRecord {
  level: number;
  time: number;
  msg: string;
  scope?: string;
  err?: unknown;
  [key: string]: unknown;
}

const MAX_ENTRIES = 500;

class LogBuffer {
  private entries: LogRecord[] = [];
  private readonly listeners = new Set<(entry: LogRecord) => void>();

  write(chunk: string | Buffer): void {
    const text = chunk.toString();
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed) as LogRecord;
        if (typeof parsed !== 'object' || parsed === null) continue;
        const entry: LogRecord = {
          level: typeof parsed.level === 'number' ? parsed.level : 30,
          time: typeof parsed.time === 'number' ? parsed.time : Date.now(),
          msg: typeof parsed.msg === 'string' ? parsed.msg : String(parsed.msg ?? ''),
        };
        if (typeof parsed.scope === 'string') entry.scope = parsed.scope;
        if (parsed.err) entry.err = slimError(parsed.err);
        this.push(entry);
      } catch {
        // Not JSON (for example a stray console write). Keep it visible anyway.
        this.push({ level: 30, time: Date.now(), msg: trimmed.slice(0, 2000) });
      }
    }
  }

  private push(entry: LogRecord): void {
    this.entries.push(entry);
    if (this.entries.length > MAX_ENTRIES) this.entries.splice(0, this.entries.length - MAX_ENTRIES);
    for (const listener of this.listeners) {
      try {
        listener(entry);
      } catch {
        // A broken browser connection must never break logging.
      }
    }
  }

  list(limit = 200): LogRecord[] {
    return this.entries.slice(-Math.max(1, limit));
  }

  subscribe(listener: (entry: LogRecord) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  clear(): void {
    this.entries = [];
  }
}

function slimError(value: unknown): unknown {
  if (value instanceof Error) {
    return { type: value.name, message: value.message };
  }
  if (typeof value === 'object' && value !== null) {
    const source = value as Record<string, unknown>;
    return {
      type: typeof source.type === 'string' ? source.type : undefined,
      code: typeof source.code === 'string' ? source.code : undefined,
      message: typeof source.message === 'string' ? source.message : undefined,
    };
  }
  return value;
}

export const logBuffer = new LogBuffer();

/** A writable-ish sink for pino's multistream. */
export const logBufferStream = {
  write(chunk: string | Buffer): void {
    logBuffer.write(chunk);
  },
};
