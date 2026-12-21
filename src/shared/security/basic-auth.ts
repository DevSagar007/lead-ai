/**
 * HTTP Basic login check, shared by the Next.js proxy (pages) and the Express API.
 * Pure: no Node or framework imports, so it runs in both.
 */

/** Compares two strings in time that doesn't depend on where they differ. */
export function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Validates an `Authorization: Basic …` header against the configured credentials. */
export function checkBasicAuth(header: string | null | undefined, user: string, password: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = atob(header.slice(6).trim());
  } catch {
    return false;
  }
  const sep = decoded.indexOf(":");
  if (sep < 0) return false;
  // Evaluate both comparisons so timing doesn't reveal which part was wrong.
  const userOk = safeEqual(decoded.slice(0, sep), user);
  const passOk = safeEqual(decoded.slice(sep + 1), password);
  return userOk && passOk;
}

export const BASIC_AUTH_CHALLENGE = 'Basic realm="Lead AI", charset="UTF-8"';
