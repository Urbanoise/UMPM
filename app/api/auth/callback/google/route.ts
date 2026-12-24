import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { connectCalendar, syncCalendar } from "@/lib/calendarSync";
import {
  CALENDAR_STATE_COOKIE,
  STATE_COOKIE,
  tradeCode,
  verifiedEmail,
} from "@/lib/googleAuth";
import {
  createSession,
  isPm,
  SESSION_COOKIE,
  SESSION_SECONDS,
  sessionEmail,
} from "@/lib/session";

function sameState(a: string | null, b: string | undefined) {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** The end of connecting the calendar: only for the manager who is signed in here. */
async function finishCalendar(req: NextRequest) {
  const { origin, searchParams } = req.nextUrl;
  const finish = (outcome: "on" | "failed" | "account" | "taken") => {
    const res = NextResponse.redirect(`${origin}/?calendar=${outcome}`);
    res.cookies.delete({ name: CALENDAR_STATE_COOKIE, path: "/api/auth" });
    return res;
  };
  const code = searchParams.get("code");
  const signedIn = sessionEmail(req.cookies.get(SESSION_COOKIE)?.value);
  if (!code || !signedIn) return finish("failed");
  try {
    const given = await tradeCode(code, origin);
    if (!given?.calendarToken) return finish("failed");
    if (given.email.toLowerCase() !== signedIn.toLowerCase())
      return finish("account");
    if (!(await connectCalendar(given.email, given.calendarToken)))
      return finish("taken");
  } catch (error) {
    console.error("calendar not connected", error);
    return finish("failed");
  }
  after(syncCalendar);
  return finish("on");
}

export async function GET(req: NextRequest) {
  const asked = req.nextUrl.searchParams.get("state");
  if (sameState(asked, req.cookies.get(CALENDAR_STATE_COOKIE)?.value))
    return finishCalendar(req);

  const { origin, protocol, searchParams } = req.nextUrl;

  const finish = (outcome: "denied" | "failed" | null, session?: string) => {
    const res = NextResponse.redirect(
      outcome ? `${origin}/?signin=${outcome}` : `${origin}/`
    );
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/auth" });
    if (session) {
      res.cookies.set(SESSION_COOKIE, session, {
        httpOnly: true,
        sameSite: "lax",
        secure: protocol === "https:",
        path: "/",
        maxAge: SESSION_SECONDS,
      });
    }
    return res;
  };

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  if (!code || !sameState(state, req.cookies.get(STATE_COOKIE)?.value)) {
    return finish("failed");
  }

  let email: string | null;
  try {
    email = await verifiedEmail(code, origin);
  } catch {
    return finish("failed");
  }
  if (!email) return finish("failed");
  if (!isPm(email)) return finish("denied");

  const session = createSession(email);
  return session ? finish(null, session) : finish("failed");
}
