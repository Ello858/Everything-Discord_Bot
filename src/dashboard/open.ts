/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { spawn } from 'node:child_process';

/**
 * Try to open the dashboard in the operator's default browser.
 * This is best-effort: headless servers, containers and CI simply ignore it.
 */
export function openDashboard(url: string, enabled: boolean): void {
  if (!enabled || process.env.CI === 'true' || process.env.NODE_ENV === 'test') return;

  const command =
    process.platform === 'win32'
      ? { bin: 'cmd', args: ['/c', 'start', '', url] }
      : process.platform === 'darwin'
        ? { bin: 'open', args: [url] }
        : { bin: 'xdg-open', args: [url] };

  try {
    const child = spawn(command.bin, command.args, { stdio: 'ignore', detached: true });
    child.on('error', () => {
      // No browser / no display: the URL is printed in the console instead.
    });
    child.unref();
  } catch {
    // Never let opening a browser break startup.
  }
}
