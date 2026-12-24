"use client";

import { useState } from "react";
import type { Project, Task, TaskCategory, TaskStatus } from "@/lib/types";
import { statusLabel, statusOrder } from "@/lib/taskStatus";
import { TASK_NAME_PRESETS } from "@/lib/presets";
import { fmtDate, todayStr } from "@/lib/dates";
import { useCanEdit } from "@/lib/access";
import { useLang } from "@/lib/i18n";
import { normalizeAssignees } from "@/lib/assignees";
import { slipDays } from "@/lib/slip";
import type { TrackEdit } from "@/lib/undo";
import ComboBox from "./ComboBox";
import BulkTaskModal from "./BulkTaskModal";
import { projectState, stateVar } from "@/lib/workState";
import SlipBadge from "./SlipBadge";
import TaskNote from "./TaskNote";

// Shared empty selection, so "nothing selected" keeps a stable identity.
const EMPTY_IDS: Set<number> = new Set();

const STATUS_ICONS: Record<Project["status"], string> = {
  planned: "○",
  active: "●",
  "on-hold": "◐",
  done: "✓",
};

async function api(path: string, method: string, body?: unknown) {
  await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
}

export default function ProjectPanel({
  project,
  people,
  onChanged,
  onEdit,
  onCopyLink,
  onHistory,
  onEditTask,
  onDeleted,
  track,
  categories,
}: {
  project: Project;
  people: string[];
  onChanged: () => void;
  onEdit: () => void;
  onCopyLink: () => void;
  onHistory: () => void;
  onEditTask: (task: Task) => void;
  onDeleted: () => void;
  track: TrackEdit;
  categories: TaskCategory[];
}) {
  const { t, lang, locale } = useLang();
  const canEdit = useCanEdit();
  const today = todayStr();
  const p = project;
  const doneTasks = p.tasks.filter((task) => task.status === "done").length;
  const progress = p.tasks.length ? doneTasks / p.tasks.length : null;

  // add-milestone form
  const [msName, setMsName] = useState("");
  const [msDate, setMsDate] = useState("");
  // add-task form
  const [tName, setTName] = useState("");
  const [tAssignee, setTAssignee] = useState("");
  const [tStart, setTStart] = useState("");
  const [tEnd, setTEnd] = useState("");
  // Bulk task selection. The panel is reused when another project is picked,
  // so the selection carries the project it belongs to and is read as empty
  // once that no longer matches — no reset effect needed.
  const [sel, setSel] = useState<{
    projectId: number;
    ids: Set<number>;
    bulkOpen: boolean;
  }>({ projectId: p.id, ids: EMPTY_IDS, bulkOpen: false });
  const current = sel.projectId === p.id ? sel : null;
  const selectedIds = current?.ids ?? EMPTY_IDS;
  const bulkOpen = current?.bulkOpen ?? false;

  function setSelection(ids: Set<number>, bulkOpen = false) {
    setSel({ projectId: p.id, ids, bulkOpen });
  }

  // outcome of the last copy-to-deliverables run, shown next to the button
  const [copying, setCopying] = useState(false);
  const [copyResult, setCopyResult] = useState<string | null>(null);

  async function copyToDeliverables(ids: number[]) {
    setCopying(true);
    setCopyResult(null);
    const res = await fetch("/api/tasks/copy-to-deliverables", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    setCopying(false);
    if (!res.ok) {
      setCopyResult(t("errSave"));
      return;
    }
    const { created, skipped } = await res.json();
    setCopyResult(
      t("copyResult", { created: String(created), skipped: String(skipped) })
    );
    setSelection(EMPTY_IDS);
    onChanged();
  }

  // Ignore ids of tasks that have since been deleted elsewhere.
  const selectedTasks = p.tasks.filter((task) => selectedIds.has(task.id));
  const allSelected =
    p.tasks.length > 0 && selectedTasks.length === p.tasks.length;

  function toggleTask(id: number, on: boolean) {
    const next = new Set(selectedIds);
    if (on) next.add(id);
    else next.delete(id);
    setSelection(next, bulkOpen);
  }

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!msName.trim() || !msDate) return;
    await api(`/api/projects/${p.id}/milestones`, "POST", {
      name: msName,
      due_date: msDate,
    });
    setMsName("");
    setMsDate("");
    onChanged();
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!tName.trim()) return;
    await api(`/api/projects/${p.id}/tasks`, "POST", {
      name: tName,
      assignee: normalizeAssignees(tAssignee),
      start_date: tStart,
      end_date: tEnd,
    });
    setTName("");
    setTAssignee("");
    setTStart("");
    setTEnd("");
    onChanged();
  }

  // Anything still open — the button is hidden once the whole project is done.
  const openCount =
    p.tasks.filter((task) => task.status !== "done").length +
    p.milestones.filter((m) => !m.done).length;
  const fullyDone = p.status === "done" && openCount === 0;

  async function completeProject() {
    if (
      openCount > 0 &&
      !confirm(t("confirmComplete", { name: p.name, n: String(openCount) }))
    )
      return;
    await track(() => api(`/api/projects/${p.id}/complete`, "POST"));
    onChanged();
  }

  // Until its start is confirmed a project's dates are a guess, not a plan.
  const planOf = (row: { planned_end?: string | null }) =>
    p.tentative ? null : row.planned_end;
  const slipped =
    slipDays(planOf(p), p.end_date) !== 0 ||
    p.tasks.some((x) => slipDays(planOf(x), x.end_date) !== 0) ||
    p.milestones.some((m) => slipDays(planOf(m), m.due_date) !== 0);

  async function acceptPlan() {
    if (!confirm(t("confirmAcceptPlan", { name: p.name }))) return;
    await api(`/api/projects/${p.id}/plan`, "POST");
    onChanged();
  }

  async function deleteProject() {
    if (!confirm(t("confirmDelete", { name: p.name }))) return;
    await track(() => api(`/api/projects/${p.id}`, "DELETE"));
    onDeleted();
  }

  return (
    <div className="card p-4 sm:p-5">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{p.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
            <span>
              <span style={{ color: stateVar(projectState(p, today)) }}>
                {STATUS_ICONS[p.status]}
              </span>{" "}
              <span>{t(`status_${p.status}`)}</span>
            </span>
            <span>
              {fmtDate(p.start_date, locale)} → {fmtDate(p.end_date, locale)}
            </span>
            <SlipBadge planned={planOf(p)} current={p.end_date} />
            {p.responsible && (
              <span>
                {t("responsiblePrefix")} {p.responsible}
              </span>
            )}
          </div>
          {p.description && (
            <p className="mt-2 max-w-2xl text-sm text-ink-2">{p.description}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={onCopyLink}>
            {t("copyLink")}
          </button>
          {canEdit && (
            <>
              {!fullyDone && (
                <button className="btn btn-primary" onClick={completeProject}>
                  ✓ {t("markProjectDone")}
                </button>
              )}
              {slipped && (
                <button className="btn" onClick={acceptPlan}>
                  {t("acceptPlan")}
                </button>
              )}
              <button className="btn" onClick={onHistory}>
                {t("historyButton")}
              </button>
              <button className="btn" onClick={onEdit}>
                {t("edit")}
              </button>
              <button className="btn btn-danger" onClick={deleteProject}>
                {t("delete")}
              </button>
            </>
          )}
        </div>
      </div>

      {/* progress meter */}
      {progress !== null && (
        <div className="mt-4 max-w-md">
          <div className="flex justify-between text-[16px] text-ink-2">
            <span>{t("taskProgress")}</span>
            <span className="font-medium text-ink">
              {doneTasks}/{p.tasks.length} {t("doneWord")}
            </span>
          </div>
          <div
            className="mt-1 h-2 overflow-hidden rounded-full"
            style={{ background: "var(--state-todo)" }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.round(progress * 100)}%`,
                background: "var(--state-done)",
              }}
            />
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        {/* milestones */}
        <section className="min-w-0">
          <h3 className="text-sm font-semibold tracking-wide text-ink-2">
            {t("milestones")}
          </h3>
          <ul className="mt-2 space-y-1">
            {p.milestones.map((m) => {
              const overdue = !m.done && m.due_date < today;
              return (
                <li
                  key={m.id}
                  className="group flex items-center gap-2 rounded-lg px-2 py-1.5 sm:gap-3 hover:bg-[var(--gridline)]/40"
                >
                  <input
                    type="checkbox"
                    checked={!!m.done}
                    disabled={!canEdit}
                    onChange={async (e) => {
                      const done = e.target.checked;
                      await track(() =>
                        api(`/api/milestones/${m.id}`, "PATCH", { done })
                      );
                      onChanged();
                    }}
                    aria-label={`${t("markDone")} ${m.name}`}
                  />
                  <div className="min-w-0 flex-1">
                    <span
                      className={`block text-sm ${m.done ? "text-ink-3 line-through" : ""}`}
                    >
                      {m.name}
                    </span>
                    <select
                      className="mt-1 max-w-full text-xs"
                      aria-label={`${t("deliverableTask")}: ${m.name}`}
                      title={t("deliverableTask")}
                      value={m.task_id ?? ""}
                      disabled={!canEdit}
                      onChange={async (e) => {
                        const task_id = e.target.value
                          ? Number(e.target.value)
                          : null;
                        await track(() =>
                          api(`/api/milestones/${m.id}`, "PATCH", { task_id })
                        );
                        onChanged();
                      }}
                    >
                      <option value="">{t("deliverableNoTask")}</option>
                      {p.tasks
                        .filter(
                          (task) =>
                            task.id === m.task_id ||
                            !p.milestones.some((x) => x.task_id === task.id)
                        )
                        .map((task) => (
                          <option key={task.id} value={task.id}>
                            {task.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <span
                    className={`text-[16px] ${
                      overdue
                        ? "font-medium text-[var(--status-critical)]"
                        : "text-ink-2"
                    }`}
                  >
                    {overdue && "⚠ "}
                    {fmtDate(m.due_date, locale)}
                  </span>
                  <SlipBadge planned={planOf(m)} current={m.due_date} />
                  {canEdit && (
                    <button
                      className="text-ink-3 hover:text-[var(--status-critical)] [@media(hover:hover)]:invisible [@media(hover:hover)]:focus-visible:visible [@media(hover:hover)]:group-hover:visible"
                      aria-label={`${t("deleteMilestone")} ${m.name}`}
                      onClick={async () => {
                        await track(() =>
                          api(`/api/milestones/${m.id}`, "DELETE")
                        );
                        onChanged();
                      }}
                    >
                      ✕
                    </button>
                  )}
                </li>
              );
            })}
            {p.milestones.length === 0 && (
              <li className="px-2 py-1 text-sm text-ink-3">
                {t("noMilestones")}
              </li>
            )}
          </ul>
          {canEdit && (
          <form onSubmit={addMilestone} className="mt-2 flex flex-wrap gap-2">
            <input
              className="min-w-0 flex-1 basis-48 text-sm"
              placeholder={t("newMilestone")}
              value={msName}
              onChange={(e) => setMsName(e.target.value)}
            />
            <input
              type="date"
              className="text-sm"
              value={msDate}
              onChange={(e) => setMsDate(e.target.value)}
            />
            <button className="btn" type="submit">
              {t("add")}
            </button>
          </form>
          )}
        </section>

        {/* tasks */}
        <section className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold tracking-wide text-ink-2">
              {t("tasks")}
            </h3>
            {canEdit && p.tasks.length > 0 && (
              <label className="flex items-center gap-2 text-[16px] text-ink-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(e) =>
                    setSelection(
                      e.target.checked
                        ? new Set(p.tasks.map((task) => task.id))
                        : EMPTY_IDS,
                      bulkOpen
                    )
                  }
                />
                {t("selectAllTasks")}
              </label>
            )}
          </div>

          {canEdit && selectedTasks.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-edge px-2 py-1.5">
              <span className="text-[16px] font-medium">
                {t("nSelected", { n: String(selectedTasks.length) })}
              </span>
              <button
                type="button"
                className="btn ml-auto py-1 text-[16px]"
                disabled={copying}
                onClick={() =>
                  copyToDeliverables(selectedTasks.map((task) => task.id))
                }
              >
                {copying ? t("copying") : t("copyToDeliverables")}
              </button>
              <button
                type="button"
                className="btn btn-primary py-1 text-[16px]"
                onClick={() => setSelection(selectedIds, true)}
              >
                {t("bulkEdit")}
              </button>
              <button
                type="button"
                className="btn py-1 text-[16px]"
                onClick={() => setSelection(EMPTY_IDS)}
              >
                {t("clearSelection")}
              </button>
            </div>
          )}

          {copyResult && (
            <p className="mt-2 px-2 text-[16px] text-ink-2">{copyResult}</p>
          )}

          <ul className="mt-2 space-y-1">
            {p.tasks.map((task) => {
              const overdue =
                task.status !== "done" && task.end_date && task.end_date < today;
              return (
                <li
                  key={task.id}
                  className="group flex flex-wrap items-center gap-x-3 rounded-lg px-2 py-1.5 hover:bg-[var(--gridline)]/40"
                >
                  {canEdit && (
                    <input
                      type="checkbox"
                      checked={selectedIds.has(task.id)}
                      aria-label={`${t("selectTask")} ${task.name}`}
                      onChange={(e) => toggleTask(task.id, e.target.checked)}
                    />
                  )}
                  <select
                    className="px-1.5 py-0.5 text-[15px]"
                    value={task.status}
                    disabled={!canEdit}
                    aria-label={`${t("statusOf")} ${task.name}`}
                    onChange={async (e) => {
                      const status = e.target.value as TaskStatus;
                      await track(() =>
                        api(`/api/tasks/${task.id}`, "PATCH", { status })
                      );
                      onChanged();
                    }}
                  >
                    {statusOrder(categories).map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s, categories, t)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={`min-w-0 flex-1 cursor-pointer text-left text-sm hover:underline max-sm:basis-1/3 ${
                      task.status === "done" ? "text-ink-3 line-through" : ""
                    }`}
                    aria-label={canEdit ? `${t("edit")}: ${task.name}` : task.name}
                    onClick={() => onEditTask(task)}
                  >
                    {task.name}
                  </button>
                  {task.assignee && (
                    <span className="text-[16px] text-ink-2">
                      {task.assignee}
                    </span>
                  )}
                  {(task.start_date || task.end_date) && (
                    <span
                      className={`text-[16px] ${
                        overdue
                          ? "font-medium text-[var(--status-critical)]"
                          : "text-ink-3"
                      }`}
                    >
                      {overdue && "⚠ "}
                      {task.start_date
                        ? fmtDate(task.start_date, locale)
                        : "…"}{" "}
                      – {task.end_date ? fmtDate(task.end_date, locale) : "…"}
                    </span>
                  )}
                  <SlipBadge planned={planOf(task)} current={task.end_date} />
                  {canEdit && (
                    <button
                      className="text-ink-3 hover:text-[var(--status-critical)] [@media(hover:hover)]:invisible [@media(hover:hover)]:focus-visible:visible [@media(hover:hover)]:group-hover:visible"
                      aria-label={`${t("deleteTask")} ${task.name}`}
                      onClick={async () => {
                        await track(() =>
                          api(`/api/tasks/${task.id}`, "DELETE")
                        );
                        onChanged();
                      }}
                    >
                      ✕
                    </button>
                  )}
                  {/* Its own line: the dates leave the name column too narrow. */}
                  {task.note && (
                    <div className="basis-full pl-7">
                      <TaskNote note={task.note} />
                    </div>
                  )}
                </li>
              );
            })}
            {p.tasks.length === 0 && (
              <li className="px-2 py-1 text-sm text-ink-3">{t("noTasks")}</li>
            )}
          </ul>
          {canEdit && (
          <form onSubmit={addTask} className="mt-2 grid gap-2 sm:grid-cols-2">
            {/* preset values follow the UI language */}
            <ComboBox
              className="w-full"
              placeholder={t("newTask")}
              value={tName}
              onChange={setTName}
              options={TASK_NAME_PRESETS.map((preset) =>
                lang === "ka" ? preset.ge : preset.en
              )}
            />
            <ComboBox
              multi
              className="w-full"
              placeholder={t("assignee")}
              value={tAssignee}
              onChange={setTAssignee}
              options={people}
            />
            <input
              type="date"
              className="text-sm"
              aria-label={t("taskStart")}
              value={tStart}
              onChange={(e) => setTStart(e.target.value)}
            />
            <div className="flex gap-2">
              <input
                type="date"
                className="w-full min-w-0 text-sm"
                aria-label={t("taskEnd")}
                value={tEnd}
                onChange={(e) => setTEnd(e.target.value)}
              />
              <button className="btn" type="submit">
                {t("add")}
              </button>
            </div>
          </form>
          )}
        </section>
      </div>

      {canEdit && bulkOpen && selectedTasks.length > 0 && (
        <BulkTaskModal
          tasks={selectedTasks}
          people={people}
          onClose={() => setSelection(selectedIds)}
          onSaved={() => {
            setSelection(EMPTY_IDS);
            onChanged();
          }}
          track={track}
        />
      )}
    </div>
  );
}
