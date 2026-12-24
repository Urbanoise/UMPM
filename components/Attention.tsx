"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { Milestone, Project, ProjectStatus, Task } from "@/lib/types";
import { useCanEdit } from "@/lib/access";
import { attention } from "@/lib/attention";
import { daysBetween, todayStr } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { itemState, stateVar, type WorkState } from "@/lib/workState";
import { PANEL_IDS } from "./StatTiles";

const COLLAPSED_COUNT = 4;

function Group({ title, rows }: { title: string; rows: ReactNode[] }) {
  const { t } = useLang();
  const [expanded, setExpanded] = useState(false);
  if (rows.length === 0) return null;
  const hidden = expanded ? 0 : Math.max(rows.length - COLLAPSED_COUNT, 0);
  return (
    <section className="min-w-0 flex-1 basis-80">
      <h3 className="text-[16px] font-medium text-ink-2">
        {title} <span className="tabular-nums text-ink-3">{rows.length}</span>
      </h3>
      <ul className="mt-1">
        {hidden > 0 ? rows.slice(0, COLLAPSED_COUNT) : rows}
      </ul>
      {rows.length > COLLAPSED_COUNT && (
        <button
          type="button"
          className="px-1 py-1 text-xs font-medium text-[var(--accent)]"
          onClick={() => setExpanded((x) => !x)}
        >
          {hidden > 0 ? t("moreItems", { n: String(hidden) }) : t("showLess")}
        </button>
      )}
    </section>
  );
}

function Row({
  state,
  title,
  detail,
  onOpen,
  action,
}: {
  state: WorkState;
  title: string;
  detail: ReactNode;
  onOpen: () => void;
  action: ReactNode;
}) {
  return (
    <li className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-[var(--gridline)]/50">
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-sm"
        style={{ background: stateVar(state) }}
        aria-hidden
      />
      <button
        type="button"
        className="min-w-0 flex-1 cursor-pointer text-left"
        onClick={onOpen}
      >
        <span className="block truncate text-[16px]">{title}</span>
        <span className="block text-xs text-ink-3">{detail}</span>
      </button>
      {action}
    </li>
  );
}

/** Everything that needs someone to act, each with the fix beside it. */
export default function Attention({
  projects,
  people,
  onOpenProject,
  onEditProject,
  onEditTask,
  onSetStatus,
  onMoveTask,
  onSetDeliverableDone,
  onReassign,
}: {
  projects: Project[];
  people: string[];
  onOpenProject: (id: number) => void;
  onEditProject: (id: number) => void;
  onEditTask: (task: Task) => void;
  onSetStatus: (project: Project, status: ProjectStatus) => void;
  onMoveTask: (task: Task, status: string) => void;
  onSetDeliverableDone: (milestone: Milestone, done: boolean) => void;
  onReassign: (task: Task, assignee: string) => void;
}) {
  const { t } = useLang();
  const canEdit = useCanEdit();
  const today = todayStr();
  const { status, overdue, unassigned } = useMemo(
    () => attention(projects, today),
    [projects, today]
  );
  if (status.length + overdue.length + unassigned.length === 0) return null;

  const small = "btn shrink-0 whitespace-nowrap px-2 py-0.5 text-[15px]";
  return (
    <section
      id={PANEL_IDS.attention}
      className="card scroll-mt-4 p-4"
      aria-label={t("attentionTitle")}
    >
      <h2 className="text-sm font-semibold">{t("attentionTitle")}</h2>
      <div className="mt-2 flex flex-wrap gap-x-8 gap-y-4">
        <Group
          title={t("overdueWord")}
          rows={overdue.map((item) => (
            <Row
              key={item.key}
              state={itemState(item, today)}
              title={item.name}
              detail={
                <>
                  <span className="text-[var(--status-critical)]">
                    {t("daysLate", { n: String(daysBetween(item.date, today)) })}
                  </span>
                  {" · "}
                  {item.task?.assignee || item.project.name}
                </>
              }
              onOpen={() =>
                item.task ? onEditTask(item.task) : onOpenProject(item.project.id)
              }
              action={
                canEdit && (
                  <button
                    type="button"
                    className={small}
                    aria-label={`${t("markDone")} ${item.name}`}
                    onClick={() =>
                      item.task
                        ? onMoveTask(item.task, "done")
                        : onSetDeliverableDone(item.milestone!, true)
                    }
                  >
                    ✓ {t("tstatus_done")}
                  </button>
                )
              }
            />
          ))}
        />
        <Group
          title={t("unassigned")}
          rows={unassigned.map(({ project, task }) => (
            <Row
              key={task.id}
              state={itemState({ project, task }, today)}
              title={task.name}
              detail={project.name}
              onOpen={() => onEditTask(task)}
              action={
                canEdit && (
                  <select
                    className="w-32 shrink-0 px-1.5 py-0.5 text-[15px]"
                    value=""
                    aria-label={`${t("assignTo")}: ${task.name}`}
                    onChange={(e) => onReassign(task, e.target.value)}
                  >
                    <option value="">{t("assignTo")}</option>
                    {people.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                )
              }
            />
          ))}
        />
        <Group
          title={t("attentionStatus")}
          rows={status.map(({ project, reason, fix }) => (
            <Row
              key={project.id}
              state={itemState({ project }, today)}
              title={project.name}
              detail={t(`issue_${reason}`, {
                n: String(daysBetween(project.end_date, today)),
              })}
              onOpen={() => onOpenProject(project.id)}
              action={
                canEdit && (
                  <button
                    type="button"
                    className={small}
                    onClick={() =>
                      fix ? onSetStatus(project, fix) : onEditProject(project.id)
                    }
                  >
                    {fix ? `→ ${t(`status_${fix}`)}` : t("changeDates")}
                  </button>
                )
              }
            />
          ))}
        />
      </div>
    </section>
  );
}
