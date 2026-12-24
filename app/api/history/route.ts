import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import type { HistoryEntry } from "@/lib/history";
import { SESSION_COOKIE, sessionEmail } from "@/lib/session";

const PAGE = 50;
const SINCE_MAX = 1000;

// Newest first, for one project or all: ?project=ID&before=ID, a page at a time, or
// everything from a day on: ?since=YYYY-MM-DD. Guests don't get this read: it names who did what, and keeps what was deleted.
export async function GET(req: Request) {
  if (!sessionEmail((await cookies()).get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: "sign in required" }, { status: 401 });
  }
  const params = new URL(req.url).searchParams;
  const id = (key: string) => {
    const n = Number(params.get(key));
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  const since = params.get("since");
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
    return NextResponse.json({ error: "invalid date" }, { status: 400 });
  }
  const limit = since ? SINCE_MAX : PAGE;
  const rows = await query<HistoryEntry>(
    `SELECT * FROM history
      WHERE ($1::int IS NULL OR project_id = $1) AND ($2::int IS NULL OR id < $2)
        AND ($3::text IS NULL OR at >= ($3::text || ' 00:00 Asia/Tbilisi')::timestamptz)
      ORDER BY id DESC LIMIT ${limit + 1}`,
    [id("project"), id("before"), since]
  );
  return NextResponse.json({
    entries: rows.slice(0, limit),
    more: rows.length > limit,
  });
}
