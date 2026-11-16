// Redirect-target safety. Pure (no imports, no "use client"): server components can import it from
// "@/lib/saved/paths", and the client reaches it through "@/lib/saved".

/** The sign-in callback page, with or without a language prefix. Never a redirect target (it would loop). */
const CALLBACK_PATH = /^\/(?:(?:en|es)\/)?auth\/callback\/*$/i;

const MAX_LENGTH = 512;

/** True when the text holds a control character, DEL or any whitespace. */
function hasControlOrSpace(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return /\s/.test(text);
}

/** True when the value is a same-site path that is safe to redirect to. */
function isSafePath(value: unknown): value is string {
  if (typeof value !== "string" || value.length < 1 || value.length > MAX_LENGTH) return false;
  // Must be a path on this site: "/x", never "//host" or "/\host" (browsers read both as another host).
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return false;
  if (value.includes("\\")) return false;
  // Browsers strip tabs and newlines from URLs, so "/\t/evil.com" would turn into "//evil.com".
  // Reject control characters, DEL and any whitespace outright.
  if (hasControlOrSpace(value)) return false;
  if (value.includes("://")) return false;
  const path = value.split(/[?#]/, 1)[0];
  // The path part is also checked once decoded, so "/%2Fevil.com", "/%5Cevil.com" and "/%65n/auth/callback"
  // cannot slip past the checks above. Only the part before ? or # is decoded, so a query such as
  // "?scenario=t%2B2_r-20" stays valid. `next` is used as-is: never decodeURIComponent it again before navigating.
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return false;
  }
  if (decoded.startsWith("//") || decoded.includes("\\") || hasControlOrSpace(decoded)) return false;
  return !CALLBACK_PATH.test(path) && !CALLBACK_PATH.test(decoded);
}

/**
 * A same-site path for redirects (used for every redirect target). Anything that is not a plain path on
 * this site (another host, a scheme, a protocol-relative "//", a backslash, control characters or
 * whitespace, any of those hidden behind percent-encoding in the path, over 512 characters, or the
 * sign-in callback page itself) becomes the fallback. If the
 * fallback is not safe either, it becomes "/account".
 */
export function safeNextPath(next: string | null | undefined, fallback = "/account"): string {
  if (isSafePath(next)) return next;
  return isSafePath(fallback) ? fallback : "/account";
}
