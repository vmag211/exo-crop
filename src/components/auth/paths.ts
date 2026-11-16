// Where a grower may be sent after signing in. Shared by the sign-in form and the callback page, so
// every place that turns a ?next= value into a link or a redirect applies the same guard before the
// data layer's safeNextPath (same-site paths only) gets its turn.

/**
 * A path worth landing on: no control characters or white space (a tab or space can turn "/\t/host"
 * into a different site in some browsers), and not a sign-in or callback page (that would loop).
 * Returns null for anything else, so the caller falls back to My fields.
 */
export function landingPath(path: string | null | undefined): string | null {
  if (typeof path !== "string") return null;
  if (/[\u0000-\u001f\u007f]/.test(path)) return null;
  if (/\s/.test(path)) return null;
  if (path.startsWith("/signin") || path.startsWith("/auth/")) return null;
  if (/^\/(?:en|es)\/(?:signin|auth\/)/.test(path)) return null;
  return path;
}
