import type { HistoryEntry } from "./history";
import type { Milestone, Project, Task } from "./types";
import { nameKey, splitAssignees } from "./assignees";
import { mondayOf, parseDate, shiftDate } from "./dates";

export interface MeetingNote {
  project_id: number;
  week: string; // the Monday of the meeting
  text: string;
  author: string;
}

/** The Monday of the week a meeting is about; at a weekend that is the coming one. */
export function meetingMonday(today: string): string {
  const day = parseDate(today).getDay();
  const monday = mondayOf(today);
  return day === 0 || day === 6 ? shiftDate(monday, 7) : monday;
}

export type AgendaGroup = { name: string | null; projects: Project[] };

/**
 * The ongoing projects by who is responsible, in the dashboard's order. `keep` holds
 * those that were ongoing when the meeting opened, so finishing one leaves its screen.
 */
export function agenda(projects: Project[], keep: Set<number>): AgendaGroup[] {
  const groups = new Map<string, AgendaGroup>();
  for (const p of projects) {
    if (p.status === "done" && !keep.has(p.id)) continue;
    const name = p.responsible?.trim() || null;
    const key = name ? nameKey(name) : "";
    const group = groups.get(key) ?? { name, projects: [] };
    group.projects.push(p);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => Number(a.name === null) - Number(b.name === null)
  );
}

/** A task, or a deliverable with no task: one thing that has to be done. */
export type MeetingItem = {
  key: string;
  project: Project;
  name: string;
  start: string | null;
  due: string | null;
  done: boolean;
  deliverable: boolean;
  task?: Task;
  milestone?: Milestone; // set only when there is no task
};

export function meetingItems(p: Project): MeetingItem[] {
  const linked = new Set(p.milestones.map((m) => m.task_id));
  return [
    ...p.tasks.map((task) => ({
      key: `t${task.id}`,
      project: p,
      name: task.name,
      start: task.start_date,
      due: task.end_date,
      done: task.status === "done",
      deliverable: linked.has(task.id),
      task,
    })),
    ...p.milestones
      .filter((m) => m.task_id === null)
      .map((m) => ({
        key: `m${m.id}`,
        project: p,
        name: m.name,
        start: null,
        due: m.due_date,
        done: !!m.done,
        deliverable: true,
        milestone: m,
      })),
  ].sort(
    (a, b) =>
      (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
      a.name.localeCompare(b.name)
  );
}

/**
 * What a project has on in the week from `monday`: late work, what is due and what is
 * under way. `keep` has the keys of items ticked off during the meeting, which stay in view.
 */
export function thisWeek(
  p: Project,
  monday: string,
  keep?: ReadonlyMap<string, unknown>
): MeetingItem[] {
  const sunday = shiftDate(monday, 6);
  return meetingItems(p).filter((item) => {
    if (keep?.has(item.key)) return true;
    const from = item.start ?? item.due;
    if (item.done) return !!item.due && item.due >= monday && item.due <= sunday;
    return !!from && from <= sunday;
  });
}

/** What follows that week: the next deliverable, what starts the week after, and what
 * has no dates yet. */
export function comingUp(p: Project, monday: string) {
  const sunday = shiftDate(monday, 6);
  const later = meetingItems(p).filter((x) => !x.done && x.due && x.due > sunday);
  const next = later.find((x) => x.deliverable) ?? null;
  const starting = later.filter(
    (x) => x.start && x.start > sunday && x.start <= shiftDate(sunday, 7)
  );
  return {
    next,
    starting: starting.filter((x) => x !== next),
    undated: meetingItems(p).filter((x) => !x.done && !x.start && !x.due),
  };
}

export type StoryLine = {
  key: string;
  kind: "done" | "moved" | "added" | "deleted" | "assigned" | "status";
  name: string;
  from?: string | null;
  to?: string | null;
};

const ORDER: StoryLine["kind"][] = [
  "done",
  "status",
  "moved",
  "assigned",
  "added",
  "deleted",
];

/**
 * What `entries` add up to for one project: each item's net result, so a date moved
 * twice is one move and a change that was put back is none.
 */
export function story(p: Project, entries: HistoryEntry[]): StoryLine[] {
  const own = entries
    .filter((e) => e.project_id === p.id && e.action !== "plan")
    .sort((a, b) => a.id - b.id);
  // A project that is itself new is one line, not one per row in it.
  if (own.some((e) => e.kind === "projects" && e.action === "add"))
    return [{ key: "new", kind: "added", name: p.name }];

  const items = new Map<string, HistoryEntry[]>();
  for (const e of own) {
    const key = `${e.kind}${e.item_id}`;
    items.set(key, [...(items.get(key) ?? []), e]);
  }
  const lines: StoryLine[] = [];
  for (const [key, list] of items) {
    const { kind, item_id, item_name } = list[list.length - 1];
    const row =
      kind === "projects"
        ? p
        : p[kind as "tasks"].find((x) => x.id === item_id);
    const isNew = list[0].action === "add";
    if (!row) {
      if (!isNew) lines.push({ key, kind: "deleted", name: item_name });
      continue;
    }
    // From the first value before to the last one after.
    const net = (column: string) => {
      const seen = list.flatMap((e) => (column in e.changes ? [e.changes[column]] : []));
      if (seen.length === 0) return null;
      const from = seen[0][0];
      const to = seen[seen.length - 1][1];
      return from === to ? null : { from, to };
    };
    const text = (value: unknown) => (value === null ? null : String(value));
    const add = (type: StoryLine["kind"], change: ReturnType<typeof net>) => {
      if (change)
        lines.push({
          key: `${key}${type}`,
          kind: type,
          name: row.name,
          from: text(change.from),
          to: text(change.to),
        });
    };

    const status = net("status");
    const ticked = net("done");
    if (kind !== "projects" && (status?.to === "done" || ticked?.to === 1)) {
      lines.push({ key: `${key}done`, kind: "done", name: row.name });
      continue; // finished work's other changes no longer matter
    }
    if (isNew) {
      lines.push({ key, kind: "added", name: row.name });
      continue;
    }
    if (kind === "projects") add("status", status);
    add("moved", net(kind === "milestones" ? "due_date" : "end_date"));
    if (kind === "tasks") add("assigned", net("assignee"));
  }
  return lines.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/**
 * Last week's story. Work due then and done now is added even where no history covers
 * it, so the weeks before history began are not blank.
 */
export function lastWeek(
  p: Project,
  entries: HistoryEntry[],
  monday: string
): StoryLine[] {
  const lines = story(p, entries);
  const told = new Set(lines.filter((x) => x.kind === "done").map((x) => x.name));
  const more = meetingItems(p)
    .filter(
      (x) =>
        x.done &&
        x.due &&
        x.due >= shiftDate(monday, -7) &&
        x.due < monday &&
        !told.has(x.name)
    )
    .map((x): StoryLine => ({ key: `${x.key}due`, kind: "done", name: x.name }));
  return [...more, ...lines];
}

/** The week's open work by person, for the wrap-up. Unassigned work comes last. */
export function byPerson(projects: Project[], monday: string) {
  const out = new Map<string, { name: string | null; items: MeetingItem[] }>();
  for (const p of projects) {
    if (p.status === "done" || p.status === "on-hold") continue;
    for (const item of thisWeek(p, monday)) {
      if (item.done) continue;
      const names = splitAssignees(item.task?.assignee);
      for (const name of names.length > 0 ? names : [null]) {
        const key = name === null ? "" : nameKey(name);
        const person = out.get(key) ?? { name, items: [] };
        person.items.push(item);
        out.set(key, person);
      }
    }
  }
  return [...out.values()].sort(
    (a, b) =>
      Number(a.name === null) - Number(b.name === null) ||
      (a.name ?? "").localeCompare(b.name ?? "")
  );
}
