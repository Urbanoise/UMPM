import { DASHBOARD_VIEWS, type DashboardView } from "./viewMode";

// What the dashboard shows, kept in its address so that a copied link opens the
// same thing. Email links use `task` alone (lib/notifications.ts).
export type LinkState = {
  project: number | null;
  /** Projects ticked in the filter; left out when it is only the open project. */
  filter: number[];
  view: DashboardView | null;
  task: number | null;
  /** The meeting's screen: "week", a project's id or "wrap"; null when it is closed. */
  meeting: string | null;
};

const toId = (value: string | null) =>
  value && /^\d{1,9}$/.test(value) ? Number(value) : null;

export function readLink(search: string): LinkState {
  const params = new URLSearchParams(search);
  return {
    project: toId(params.get("project")),
    filter: (params.get("filter") ?? "")
      .split(".")
      .flatMap((x) => toId(x) ?? []),
    view: DASHBOARD_VIEWS.find((v) => v === params.get("view")) ?? null,
    task: toId(params.get("task")),
    meeting: /^(week|wrap|\d{1,9})$/.exec(params.get("meeting") ?? "")?.[0] ?? null,
  };
}

/** The address for a state, as "/" or "/?project=…". */
export function linkTo(state: Partial<LinkState>): string {
  const { project, view, task } = state;
  const filter = state.filter ?? [];
  const params = new URLSearchParams();
  if (project) params.set("project", String(project));
  if (filter.length > 0 && !(filter.length === 1 && filter[0] === project))
    params.set("filter", filter.join("."));
  if (view && view !== "gantt") params.set("view", view);
  if (task) params.set("task", String(task));
  if (state.meeting) params.set("meeting", state.meeting);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}
