import type { Milestone, Project, ProjectStatus, Task } from "./types";

export type StatusIssue = {
  project: Project;
  reason: "allDone" | "ended" | "started";
  /** The status that settles it; null when only new dates or finished work can. */
  fix: ProjectStatus | null;
};
export type OverdueItem = {
  key: string;
  project: Project;
  name: string;
  date: string;
  task?: Task;
  milestone?: Milestone; // set on a deliverable with no task
};
export type UnassignedItem = { project: Project; task: Task };

const isOpen = (task: Task) => task.status !== "done";

/** A project whose status no longer agrees with its dates or its work. */
function statusIssue(p: Project, today: string): StatusIssue | null {
  const count = p.tasks.length + p.milestones.length;
  const open =
    p.tasks.filter(isOpen).length + p.milestones.filter((m) => !m.done).length;
  if (count > 0 && open === 0) return { project: p, reason: "allDone", fix: "done" };
  if (p.status === "on-hold") return null;
  if (p.end_date < today) return { project: p, reason: "ended", fix: null };
  if (p.status === "planned" && !p.tentative && p.start_date <= today)
    return { project: p, reason: "started", fix: "active" };
  return null;
}

/** What in the unfinished projects needs someone to act. */
export function attention(projects: Project[], today: string) {
  const status: StatusIssue[] = [];
  const overdue: OverdueItem[] = [];
  const unassigned: UnassignedItem[] = [];
  for (const p of projects) {
    if (p.status === "done") continue;
    const issue = statusIssue(p, today);
    if (issue) status.push(issue);
    for (const m of p.milestones) {
      // A linked deliverable is covered by its task, listed below.
      if (m.done || m.due_date >= today || m.task_id !== null) continue;
      overdue.push({
        key: `m${m.id}`,
        project: p,
        name: m.name,
        date: m.due_date,
        milestone: m,
      });
    }
    for (const task of p.tasks.filter(isOpen)) {
      if (task.end_date && task.end_date < today)
        overdue.push({
          key: `t${task.id}`,
          project: p,
          name: task.name,
          date: task.end_date,
          task,
        });
      if (!task.assignee?.trim() && p.status !== "on-hold")
        unassigned.push({ project: p, task });
    }
  }
  overdue.sort((a, b) => a.date.localeCompare(b.date));
  unassigned.sort((a, b) =>
    (a.task.end_date ?? "9999").localeCompare(b.task.end_date ?? "9999")
  );
  return { status, overdue, unassigned };
}
