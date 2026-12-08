/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { isConfigured, isLoopbackHost, loadEnv, type Env } from './config/env.js';
import { saveEnvFile, type ConfigPatch } from './config/store.js';
import { BotRuntime } from './bot/runtime.js';
import { createDashboardServer, listenDashboard } from './dashboard/server.js';
import { openDashboard } from './dashboard/open.js';
import { childLogger } from './core/logger.js';
import { creditLine } from './core/attribution.js';

const log = childLogger('boot');
log.info(creditLine());

let config: Env = loadEnv();
const runtime = new BotRuntime();

// ── Safety: never expose credential-writing APIs on a public interface without
// a password. Refuse politely and stay on loopback instead.
let host = config.DASHBOARD_HOST;
if (!isLoopbackHost(host) && !config.DASHBOARD_PASSWORD && !config.DASHBOARD_READONLY) {
  log.error(
    { requestedHost: host },
    'Refusing to expose the dashboard without DASHBOARD_PASSWORD. Listening on 127.0.0.1 instead.',
  );
  host = '127.0.0.1';
}

async function saveConfig(patch: ConfigPatch): Promise<void> {
  const changed = await saveEnvFile(patch);
  config = loadEnv();
  log.info({ changed }, 'Configuration saved from the dashboard');

  if (runtime.running) await runtime.stop();
  if (isConfigured(config)) {
    await runtime.start(config);
  }
}

const dashboard = createDashboardServer({
  readonly: config.DASHBOARD_READONLY,
  snapshot: () => runtime.snapshot(),
  tools: () => runtime.tools(),
  getConfig: () => config,
  isConfigured: () => isConfigured(config),
  startBot: () => runtime.start(config),
  stopBot: () => runtime.stop(),
  restartBot: () => runtime.restart(config),
  runSelfTest: () => runtime.selfTest(),
  saveConfig,
});

let dashboardPort = 0;
if (config.PORT > 0) {
  try {
    dashboardPort = await listenDashboard(dashboard, config.PORT, host);
    const displayHost = isLoopbackHost(host) ? 'localhost' : host === '0.0.0.0' ? 'localhost' : host;
    const url = `http://${displayHost}:${dashboardPort}`;
    log.info({ url, host, port: dashboardPort }, 'Everything Discord Bot dashboard ready');
    if (!isLoopbackHost(host) && config.DASHBOARD_PASSWORD) {
      log.info('Dashboard password protection is enabled.');
    }
    openDashboard(url, config.DASHBOARD_OPEN);
  } catch (error) {
    log.error({ err: error, port: config.PORT }, 'Dashboard could not start (is the port already in use?)');
  }
} else {
  log.warn('PORT=0: the web dashboard is disabled.');
}

if (isConfigured(config)) {
  try {
    await runtime.start(config);
  } catch (error) {
    log.error(
      { err: error },
      'Everything Discord Bot could not connect. Open the dashboard to check the token and try again.',
    );
  }
} else {
  log.warn('Everything Discord Bot is not configured yet — open the dashboard to add your Discord token and client ID.');
}

// ── Shutdown ────────────────────────────────────────────────────────────────
let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info({ signal }, 'Shutting down');
  try {
    await runtime.stop();
  } catch {
    // best effort
  }
  await new Promise<void>((resolve) => {
    dashboard.close(() => resolve());
    setTimeout(resolve, 1500).unref();
  });
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('unhandledRejection', (reason) => {
  log.error({ err: reason }, 'Unhandled promise rejection');
});
process.on('uncaughtException', (error) => {
  log.error({ err: error }, 'Uncaught exception');
});
