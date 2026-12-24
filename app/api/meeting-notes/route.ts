import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { actorName } from "@/lib/history";
import type { MeetingNote } from "@/lib/meeting";
import { projectExists } from "@/lib/queries";
import { SESSION_COOKIE, sessionEmail } from "@/lib/session";

const COLUMNS = "project_id, week, text, author";

// Each project's two latest notes: this meeting's and the one before. Managers only,
// since the notes are candid and everything else on the site is public.
export async function GET() {
  if (!sessionEmail((await cookies()).get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: "sign in required" }, { status: 401 });
  }
  return NextResponse.json(
    await query<MeetingNote>(
      `SELECT ${COLUMNS} FROM (
         SELECT *, row_number() OVER (PARTITION BY project_id ORDER BY week DESC) AS n
           FROM meeting_notes
       ) AS latest WHERE n <= 2`
    )
  );
}

const Body = z.object({
  project_id: z.number().int(),
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  text: z.string().max(4000),
  /** The text this edit started from. */
  base: z.string(),
});

// Saves one project's note for one meeting; an empty one is removed. Several managers
// may have the meeting open, so it is only written over the text it started from, and
// otherwise the note as it stands comes back with a 409.
export async function PUT(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success || !(await projectExists(body.data.project_id))) {
    return NextResponse.json({ error: "invalid note" }, { status: 400 });
  }
  const { project_id, week, base } = body.data;
  const text = body.data.text.trim();
  const saved =
    text === ""
      ? await query(
          "DELETE FROM meeting_notes WHERE project_id = $1 AND week = $2 AND text = $3 RETURNING id",
          [project_id, week, base]
        )
      : await query(
          `INSERT INTO meeting_notes (project_id, week, text, author)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (project_id, week) DO UPDATE
              SET text = EXCLUDED.text, author = EXCLUDED.author, updated_at = now()
            WHERE meeting_notes.text = $5
           RETURNING id`,
          [project_id, week, text, await actorName(), base]
        );
  if (saved.length === 0) {
    const current = await queryOne<MeetingNote>(
      `SELECT ${COLUMNS} FROM meeting_notes WHERE project_id = $1 AND week = $2`,
      [project_id, week]
    );
    if (current && current.text !== text) {
      return NextResponse.json({ current }, { status: 409 });
    }
  }
  return NextResponse.json({ ok: true, text });
}
