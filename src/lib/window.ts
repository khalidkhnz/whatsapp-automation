/**
 * WhatsApp's 24-hour customer service window. When a contact messages the
 * business, a 24h window opens during which free-form (non-template) replies
 * are free. Outside it, only paid approved templates may be sent.
 */
export const WINDOW_MS = 24 * 60 * 60 * 1000;

/** Is the free-form window currently open for a contact? */
export function isWindowOpen(
  windowExpiresAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!windowExpiresAt) return false;
  const expiry =
    windowExpiresAt instanceof Date
      ? windowExpiresAt
      : new Date(windowExpiresAt);
  return expiry.getTime() > now.getTime();
}

/** New window expiry given an inbound message just arrived. */
export function windowExpiryFromNow(now: Date = new Date()): Date {
  return new Date(now.getTime() + WINDOW_MS);
}

/** Minutes remaining in the window, or 0 if closed. */
export function windowMinutesLeft(
  windowExpiresAt: Date | string | null | undefined,
  now: Date = new Date(),
): number {
  if (!isWindowOpen(windowExpiresAt, now)) return 0;
  const expiry = new Date(windowExpiresAt!);
  return Math.max(0, Math.round((expiry.getTime() - now.getTime()) / 60000));
}
