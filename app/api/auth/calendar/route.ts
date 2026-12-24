import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  CALENDAR_STATE_COOKIE,
  calendarAuthUrl,
  STATE_SECONDS,
} from "@/lib/googleAuth";
import { SESSION_COOKIE, sessionEmail } from "@/lib/session";

// Sends a signed-in manager to Google to allow the calendar. The answer comes to the
// sign-in callback, which checks the session again.
export async function GET(req: NextRequest) {
  const { origin, protocol } = req.nextUrl;
  const email = sessionEmail(req.cookies.get(SESSION_COOKIE)?.value);
  const state = randomBytes(32).toString("base64url");
  const url = email && calendarAuthUrl(origin, state, email);
  if (!url) return NextResponse.redirect(`${origin}/?signin=failed`);

  const res = NextResponse.redirect(url);
  res.cookies.set(CALENDAR_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: protocol === "https:",
    path: "/api/auth",
    maxAge: STATE_SECONDS,
  });
  return res;
}
