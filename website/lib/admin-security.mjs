export const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";
export const ADMIN_EMAIL = "khuludens@gmail.com";
export function isAllowedAuthURL(value, env) {
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    return url.protocol === 'https:' || (
      env.NODE_ENV === 'development' && url.protocol === 'http:' &&
      ['127.0.0.1','localhost','[::1]'].includes(url.hostname)
    );
  } catch { return false; }
}
export function isAuthorizedGoogleAdmin(provider, profile) {
  return (
    provider === "google" &&
    profile?.email_verified === true &&
    isAdminEmail(profile.email, ADMIN_EMAIL)
  );
}
export function isAdminEmail(email, configured) {
  const allowed = normalizeEmail(configured);
  return Boolean(allowed && normalizeEmail(email) === allowed);
}
export function trustedMutation(request, configuredOrigin) {
  const origin = request.headers.get("origin");
  try {
    return Boolean(
      origin &&
      origin === new URL(configuredOrigin).origin &&
      request.headers.get("sec-fetch-site") !== "cross-site",
    );
  } catch {
    return false;
  }
}
