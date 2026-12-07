/**
 * Ownership and attribution for Everything Discord Bot.
 *
 * This file is intentionally centralised: the visible credits, hidden markers
 * and the attribution test all read from here. Removing the owner's name from
 * the project breaks `tests/attribution.test.ts`.
 *
 * Everything Discord Bot — created and owned by Ello858.
 * Source-available under the Everything Discord Bot License (EDBL) v1.0.
 */

export const OWNER = 'Ello858';
export const PROJECT = 'Everything Discord Bot';
export const COPYRIGHT = 'Copyright (c) 2026 Ello858';
export const LICENSE_NAME = 'Everything Discord Bot License (EDBL) v1.0';
export const ATTRIBUTION = `${PROJECT} by ${OWNER}`;
export const ATTRIBUTION_FOOTER = `${ATTRIBUTION} · ${LICENSE_NAME}`;
export const COMMERCIAL_ROYALTY = '7% of gross revenue';
export const REPOSITORY = 'https://github.com/Ello858/Everything-Discord_Bot';

/** Machine-readable marker embedded in the dashboard and source tree. */
export const OWNERSHIP_MARKER = 'EDB-OWNER-ELLO858-2026';

export function creditLine(): string {
  return `${ATTRIBUTION} · licensed, credit required`;
}

export function dashboardCredit(): string {
  return `Made by ${OWNER}`;
}
