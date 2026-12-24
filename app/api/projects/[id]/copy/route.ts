import { NextResponse } from "next/server";
import { z } from "zod";
import { query, queryOne, transaction } from "@/lib/db";
import { daysBetween, shiftDate } from "@/lib/dates";
import { recorded } from "@/lib/history";
import { getAllProjects, nextProjectPlacement } from "@/lib/queries";
import { PROJECT_STATUSES } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z.object({
  name: z.string().trim().min(1),
  start_date: DATE,
  end_date: DATE,
  status: z.enum(PROJECT_STATUSES as [string, ...string[]]).default("planned"),
  responsible: z.string().trim().nullish(),
  tentative: z.boolean().default(false),
  keep_assignees: z.boolean().default(false),
});

// A new project with another one's tasks and deliverables, moved so that they start
// with it. The work starts over: nothing is done, and notes, which are about the old
// job, stay behind.
async function copy(req: Request, { params }: Params) {
  const id = Number((await params).id);
  const source = (await getAllProjects()).find((p) => p.id === id);
  if (!source) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.end_date < parsed.data.start_date) {
    return NextResponse.json({ error: "invalid project" }, { status: 400 });
  }
  const draft = parsed.data;
  const days = daysBetween(source.start_date, draft.start_date);
  const move = (date: string | null) => date && shiftDate(date, days);
  // The Gantt assumes a project's window holds everything in it.
  const end = [
    draft.end_date,
    ...source.tasks.flatMap((x) => [move(x.start_date), move(x.end_date)]),
    ...source.milestones.map((m) => move(m.due_date)),
  ].reduce<string>((a, b) => (b && b > a ? b : a), draft.end_date);

  const { color_slot, sort_order } = await nextProjectPlacement();
  const created = (await queryOne<{ id: number }>(
    `INSERT INTO projects (name, start_date, end_date, status, responsible, color_slot, sort_order, tentative)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [
      draft.name,
      draft.start_date,
      end,
      draft.status,
      draft.responsible || null,
      color_slot,
      sort_order,
      draft.tentative ? 1 : 0,
    ]
  ))!;
  try {
    await transaction([
      // Each task goes in together with its deliverable, which needs the new id.
      ...source.tasks.map((task) => {
        const linked = source.milestones.find((m) => m.task_id === task.id);
        return {
          text: `WITH t AS (
                   INSERT INTO tasks (project_id, name, start_date, end_date, assignee)
                   VALUES ($1, $2, $3, $4, $5) RETURNING id
                 )
                 INSERT INTO milestones (project_id, name, due_date, task_id)
                 SELECT $1::int, $6::text, $7::text, t.id FROM t WHERE $6::text IS NOT NULL`,
          params: [
            created.id,
            task.name,
            move(task.start_date),
            move(task.end_date),
            draft.keep_assignees ? task.assignee : null,
            linked?.name ?? null,
            linked ? move(linked.due_date) : null,
          ],
        };
      }),
      ...source.milestones
        .filter((m) => m.task_id === null)
        .map((m) => ({
          text: "INSERT INTO milestones (project_id, name, due_date) VALUES ($1, $2, $3)",
          params: [created.id, m.name, move(m.due_date)],
        })),
    ]);
  } catch (err) {
    await query("DELETE FROM projects WHERE id = $1", [created.id]);
    throw err;
  }
  return NextResponse.json({ id: created.id }, { status: 201 });
}

export const POST = recorded(copy);
