"use client";

import { useMemo, useState } from "react";
import type { Milestone, Project, Task } from "@/lib/types";
import { fmtShortDate, shiftDate, todayStr } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { PANEL_IDS } from "./StatTiles";
import { linkedTaskIds } from "@/lib/linked";
import { itemState, stateVar } from "@/lib/workState";
import ProjectFilter from "./ProjectFilter";

const HORIZON_DAYS = 42;
const COLLAPSED_COUNT = 12;

type Item = {
  key: string;
  kind: "milestone" | "task";
  name: string;
  date: string;
  project: Project;
  overdue: boolean;
  task?: Task;
  milestone?: Milestone;
};

export function KindMark({ kind, color }: { kind: Item["kind"]; color: string }) {
  return (
    <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden>
      {kind === "milestone" ? (
        <rect
          x={-3.6}
          y={-3.6}
          width={7.2}
          height={7.2}
          rx={1}
          transform="translate(6 6) rotate(45)"
          fill={color}
        />
      ) : (
        <circle cx={6} cy={6} r={4} fill={color} />
      )}
    </svg>
  );
}

export default function Deadlines({
  projects,
  filterIds,
  onFilter,
  onSelect,
  onEditTask,
}: {
  projects: Project[];
  filterIds: Set<number>;
  onFilter: (ids: Set<number>, ticked?: number) => void;
  onSelect: (id: number) => void;
  onEditTask: (task: Task) => void;
}) {
  const { t, locale } = useLang();
  const [expanded, setExpanded] = useState(false);
  const today = todayStr();

  const items = useMemo(() => {
    const horizon = shiftDate(today, HORIZON_DAYS);
    const items: Item[] = [];
    for (const p of projects) {
      for (const m of p.milestones) {
        if (m.done) continue;
        if (m.due_date <= horizon) {
          items.push({
            key: `m${m.id}`,
            kind: "milestone",
            name: m.name,
            date: m.due_date,
            project: p,
            overdue: m.due_date < today,
            milestone: m,
          });
        }
      }
      if (p.status === "done") continue;
      // A task linked to a deliverable is listed once, as the
      // deliverable — which also means the deliverable's done tick is what
      // decides whether the pair still counts as a deadline.
      const linked = linkedTaskIds(p);
      for (const task of p.tasks) {
        if (task.status === "done" || !task.end_date) continue;
        if (linked.has(task.id)) continue;
        if (task.end_date <= horizon) {
          items.push({
            key: `t${task.id}`,
            kind: "task",
            name: task.name,
            date: task.end_date,
            project: p,
            overdue: task.end_date < today,
            task,
          });
        }
      }
    }
    items.sort((a, b) => a.date.localeCompare(b.date));
    return items;
  }, [projects, today]);

  // Only projects that actually have something in the horizon — an option that
  // filters down to nothing is a dead end in this panel's own dropdown.
  const relevant = useMemo(
    () => new Set(items.map((i) => i.project.id)),
    [items]
  );

  const all = useMemo(() => {
    const list =
      filterIds.size === 0
        ? items
        : items.filter((i) => filterIds.has(i.project.id));
    return [...list.filter((i) => i.overdue), ...list.filter((i) => !i.overdue)];
  }, [items, filterIds]);

  const shown = expanded ? all : all.slice(0, COLLAPSED_COUNT);
  const hidden = all.length - shown.length;

  function row(item: Item) {
    const color = stateVar(itemState(item, today));
    return (
      <li key={item.key}>
        <button
          className="flex w-full items-center gap-2.5 rounded-md px-1 py-1 text-left hover:bg-[var(--gridline)]"
          onClick={() => {
            onSelect(item.project.id);
            if (item.task) onEditTask(item.task);
          }}
          aria-label={`${
            item.kind === "milestone" ? t("typeMilestone") : t("typeTask")
          }: ${item.name}, ${fmtShortDate(item.date, locale)}, ${item.project.name}`}
        >
          <span
            className={`w-[4.75rem] shrink-0 whitespace-nowrap text-xs tabular-nums ${
              item.overdue
                ? "font-semibold text-[var(--status-critical)]"
                : "text-ink-2"
            }`}
          >
            {item.overdue && "⚠ "}
            {fmtShortDate(item.date, locale)}
          </span>
          <KindMark kind={item.kind} color={color} />
          <span className="min-w-0 flex-1 truncate text-[16px]">
            {item.name}
          </span>
          <span className="max-w-32 shrink-0 truncate text-xs text-ink-3">
            {item.project.name}
          </span>
        </button>
      </li>
    );
  }

  return (
    <section id={PANEL_IDS.deadlines} className="card min-w-0 scroll-mt-4 p-4" aria-label={t("deadlinesTitle")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">{t("deadlinesTitle")}</h2>
          <ProjectFilter
            projects={projects}
            relevant={relevant}
            value={filterIds}
            onChange={onFilter}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 text-xs text-ink-2">
          <span className="flex items-center gap-1.5">
            <KindMark kind="milestone" color="var(--text-muted)" />
            {t("typeMilestone")}
          </span>
          <span className="flex items-center gap-1.5">
            <KindMark kind="task" color="var(--text-muted)" />
            {t("typeTask")}
          </span>
        </div>
      </div>

      {all.length === 0 ? (
        <p className="mt-3 text-sm text-ink-3">{t("deadlinesEmpty")}</p>
      ) : (
        <ul className="mt-2 space-y-0.5">
          {shown.map(row)}
          {hidden > 0 && (
            <li>
              <button
                className="px-1 py-1 text-xs font-medium text-[var(--accent)]"
                onClick={() => setExpanded(true)}
              >
                {t("moreItems", { n: String(hidden) })}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
