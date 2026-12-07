// Imported first by every test so the config loader sees valid values.
// Tests never contact Discord or Gemini.
process.env.DISCORD_TOKEN = 'test-token-0000000000';
process.env.DISCORD_CLIENT_ID = '123456789012345678';
process.env.DATABASE_URL = ':memory:';
process.env.LOG_LEVEL = 'silent';
process.env.GEMINI_API_KEY = '';
process.env.AUTO_REGISTER_COMMANDS = 'false';
