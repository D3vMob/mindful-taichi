export const ID_TOKEN_COOKIE = "__session";

/** Mirrors the Firebase ID token into a cookie so the server can verify it; null clears it. */
export function syncIdTokenCookie(token: string | null) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  const attributes = `Path=/; SameSite=Strict${secure}`;
  document.cookie = token
    ? `${ID_TOKEN_COOKIE}=${token}; ${attributes}; Max-Age=3600`
    : `${ID_TOKEN_COOKIE}=; ${attributes}; Max-Age=0`;
}
