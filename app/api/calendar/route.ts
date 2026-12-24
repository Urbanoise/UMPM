import { cookies } from "next/headers";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import {
  calendarStatus,
  disconnectCalendar,
  setCalendarForManagers,
  syncCalendar,
} from "@/lib/calendarSync";
import { SESSION_COOKIE, sessionEmail } from "@/lib/session";

export const maxDuration = 60;

// Managers only: it names the connected account.
export async function GET() {
  if (!sessionEmail((await cookies()).get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: "sign in required" }, { status: 401 });
  }
  return NextResponse.json(await calendarStatus(), {
    headers: { "Cache-Control": "no-store" },
  });
}

const Body = z.union([
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("managers"), on: z.boolean() }),
]);

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }
  if (body.data.action === "managers") await setCalendarForManagers(body.data.on);
  await syncCalendar();
  return NextResponse.json(await calendarStatus());
}

export async function DELETE() {
  try {
    const clean = await disconnectCalendar();
    if (clean === null) {
      after(syncCalendar);
      return NextResponse.json({ error: "busy" }, { status: 409 });
    }
    return NextResponse.json({ connected: false, clean });
  } catch {
    return NextResponse.json({ error: "google" }, { status: 502 });
  }
}
