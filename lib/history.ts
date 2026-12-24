import { cookies } from "next/headers";
import { after } from "next/server";
import { syncCalendar } from "./calendarSync";
import { query } from "./db";
import { loadPeople } from "./people";
import { getAllProjects } from "./queries";
import { SESSION_COOKIE, sessionEmail } from "./session";
import type { Project } from "./types";
import { diffProjects, type UndoValue } from "./undo";

export type HistoryKind = "projects" | "tasks" | "milestones";
export type HistoryAction = "add" | "change" | "delete" | "plan";

export interface HistoryEntry {
  id: number;
  at: string;
  actor: string;
  project_id: number;
  project_name: string;
  kind: HistoryKind;
  item_id: number;
  item_name: string;
  action: HistoryAction;
  changes: Record<string, [UndoValue, UndoValue]>; // column → [before, after]
}

type NewEntry = Omit<HistoryEntry, "id" | "at" | "actor">;

const KINDS: HistoryKind[] = ["tasks", "milestones"];

/**
 * What an edit did, as history entries. A project created or deleted is one entry
 * rather than one per row in it, and a deliverable that only followed its linked
 * task is left out, because the pair is one commitment.
 */
export function historyEntries(before: Project[], after: Project[]): NewEntry[] {
  const out: NewEntry[] = [];
  const old = new Map(before.map((p) => [p.id, p]));
  const now = new Map(after.map((p) => [p.id, p]));
  const entry = (
    p: Project,
    kind: HistoryKind,
    { id: item_id, name: item_name }: { id: number; name: string },
    action: HistoryAction,
    changes: NewEntry["changes"] = {}
  ) =>
    out.push({
      project_id: p.id,
      project_name: p.name,
      kind,
      item_id,
      item_name,
      action,
      changes,
    });

  for (const p of after) if (!old.has(p.id)) entry(p, "projects", p, "add");
  for (const p of before) if (!now.has(p.id)) entry(p, "projects", p, "delete");

  for (const p of after) {
    const was = old.get(p.id);
    if (!was) continue;
    const changed = diffProjects([was], [p]);
    const changedTasks = new Map(
      changed.filter((c) => c.table === "tasks").map((c) => [c.id, c])
    );
    for (const kind of KINDS) {
      const known = new Set(was[kind as "tasks"].map((row) => row.id));
      for (const row of p[kind as "tasks"])
        if (!known.has(row.id)) entry(p, kind, row, "add");
    }
    const taskName = (id: UndoValue) =>
      [...p.tasks, ...was.tasks].find((x) => x.id === id)?.name ?? null;

    for (const c of changed) {
      const kind = c.table as HistoryKind;
      if (!c.to || !c.from) {
        entry(p, kind, c, "delete");
        continue;
      }
      const changes: NewEntry["changes"] = {};
      for (const [column, value] of Object.entries(c.to)) {
        if (column === "sort_order") continue;
        const from = c.from[column];
        if (kind === "milestones") {
          const linked = p.milestones.find((m) => m.id === c.id)?.task_id;
          const task = linked ? changedTasks.get(linked) : undefined;
          if (column === "due_date" && task?.to && "end_date" in task.to) continue;
          if (column === "done" && task?.to && "status" in task.to) continue;
          if (column === "task_id") {
            // Unlinked because the task itself was deleted, which has its own entry.
            if (value === null && !p.tasks.some((x) => x.id === from)) continue;
            changes[column] = [taskName(from), taskName(value)];
            continue;
          }
        }
        changes[column] = [from, value];
      }
      if (Object.keys(changes).length > 0)
        entry(p, kind, c, "change", changes);
    }
  }
  return out;
}

/** The signed-in manager's first name. Addresses never go into the history. */
export async function actorName(): Promise<string> {
  const email = sessionEmail((await cookies()).get(SESSION_COOKIE)?.value);
  const people = await loadPeople().catch(() => []);
  const person = people.find(
    (x) => x.email.toLowerCase() === email?.toLowerCase()
  );
  return person?.first_name ?? "PM";
}

export async function saveHistory(entries: NewEntry[]) {
  if (entries.length === 0) return;
  await query(
    `INSERT INTO history (actor, project_id, project_name, kind, item_id, item_name, action, changes)
     SELECT $1::text, e.project_id, e.project_name, e.kind, e.item_id, e.item_name, e.action, e.changes
       FROM jsonb_to_recordset($2::jsonb) AS e(
         project_id int, project_name text, kind text, item_id int, item_name text, action text, changes jsonb)`,
    [await actorName(), JSON.stringify(entries)]
  );
}

/**
 * Wraps a route that writes projects, tasks or deliverables so that what it did is
 * recorded. It compares the data on both sides of the call, so the server's own
 * follow-up changes are caught too. History never fails the edit it describes. The
 * calendars are brought up to date afterwards.
 */
export function recorded<Rest extends unknown[]>(
  handler: (req: Request, ...rest: Rest) => Promise<Response>
) {
  return async (req: Request, ...rest: Rest): Promise<Response> => {
    const before = await getAllProjects().catch(() => null);
    const res = await handler(req, ...rest);
    if (before && res.ok) {
      try {
        await saveHistory(historyEntries(before, await getAllProjects()));
      } catch (err) {
        console.error("history not recorded", err);
      }
    }
    // Once the answer is out, so that no edit waits for Google.
    if (res.ok)
      after(() =>
        syncCalendar().catch((err) => console.error("calendar not synced", err))
      );
    return res;
  };
}
