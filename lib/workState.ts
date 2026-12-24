import { taskOf } from "./linked";
import { isStarted } from "./taskStatus";
import type { Milestone, Project, Task } from "./types";

// The one colour rule: a colour says how work stands, never which project it
// belongs to or what kind of item it is. Projects, tasks and deliverables share it.
export type WorkState = "overdue" | "progress" | "todo" | "done";

export function stateVar(state: WorkState) {
  return `var(--state-${state})`;
}

export function taskState(task: Task, today: string): WorkState {
  if (task.status === "done") return "done";
  if (task.end_date && task.end_date < today) return "overdue";
  return isStarted(task.status) ? "progress" : "todo";
}

/** Planned and on hold are both "to do": nobody is working on either now. */
export function projectState(p: Project, today: string): WorkState {
  if (p.status === "done") return "done";
  if (p.end_date < today) return "overdue";
  return p.status === "active" ? "progress" : "todo";
}

/** Only a linked task can say that an open deliverable is being worked on. */
export function deliverableState(
  p: Project,
  m: Milestone,
  today: string
): WorkState {
  if (m.done) return "done";
  if (m.due_date < today) return "overdue";
  const task = taskOf(p, m);
  return task && isStarted(task.status) ? "progress" : "todo";
}

/** The state of a row that is a task, else a deliverable, else the project. */
export function itemState(
  item: { project: Project; task?: Task | null; milestone?: Milestone | null },
  today: string
): WorkState {
  if (item.task) return taskState(item.task, today);
  if (item.milestone)
    return deliverableState(item.project, item.milestone, today);
  return projectState(item.project, today);
}
