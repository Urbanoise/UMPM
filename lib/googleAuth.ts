// Sign in with Google, by the OAuth authorization code flow.
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const ISSUERS = ["accounts.google.com", "https://accounts.google.com"];

export const STATE_COOKIE = "oauth_state";
export const CALENDAR_STATE_COOKIE = "calendar_state";
export const STATE_SECONDS = 10 * 60;

// Only the calendars this site creates: it can't see or touch anyone's own.
const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";

export const redirectUri = (origin: string) =>
  `${origin}/api/auth/callback/google`;

export function googleAuthUrl(origin: string, state: string): string | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: "openid email",
    state,
    prompt: "select_account",
  });
  return `${AUTH_URL}?${params}`;
}

/**
 * Asks a manager to let the site keep a calendar in their account. It comes back to
 * the sign-in address, so Google needs no second one, told apart by its state cookie.
 */
export function calendarAuthUrl(
  origin: string,
  state: string,
  email: string
): string | null {
  const url = googleAuthUrl(origin, state);
  if (!url) return null;
  const out = new URL(url);
  out.searchParams.set("scope", `openid email ${CALENDAR_SCOPE}`);
  out.searchParams.set("access_type", "offline");
  out.searchParams.set("prompt", "consent"); // or Google sends no refresh token again
  out.searchParams.set("login_hint", email);
  return out.toString();
}

/**
 * Trades the code for the verified address of the account that signed in. The
 * ID token comes straight from Google over TLS, so its signature needs no
 * separate check (OpenID Connect Core 3.1.3.7); its claims are still checked.
 */
export async function verifiedEmail(
  code: string,
  origin: string
): Promise<string | null> {
  return (await tradeCode(code, origin))?.email ?? null;
}

/** As above, with the lasting token when calendar access was asked for and given. */
export async function tradeCode(
  code: string,
  origin: string
): Promise<{ email: string; calendarToken: string | null } | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri(origin),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) return null;

  const { id_token: idToken, refresh_token: refresh, scope } = await res.json();
  if (typeof idToken !== "string") return null;
  const claims = JSON.parse(
    Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8")
  );
  const valid =
    ISSUERS.includes(claims.iss) &&
    claims.aud === clientId &&
    claims.exp > Date.now() / 1000 &&
    claims.email_verified === true &&
    typeof claims.email === "string";
  if (!valid) return null;
  // The calendar box can be unticked on Google's screen.
  const granted = String(scope ?? "").split(" ").includes(CALENDAR_SCOPE);
  return {
    email: claims.email,
    calendarToken: granted && typeof refresh === "string" ? refresh : null,
  };
}

/** Thrown when Google no longer accepts the lasting token. */
export class CalendarAccessLost extends Error {}

export async function calendarAccessToken(refresh: string): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      refresh_token: refresh,
      grant_type: "refresh_token",
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (body.error === "invalid_grant") throw new CalendarAccessLost();
  if (!res.ok) throw new Error(`Google token: ${res.status}`);
  return body.access_token;
}

export const revokeToken = (token: string) =>
  fetch(REVOKE_URL, { method: "POST", body: new URLSearchParams({ token }) });
