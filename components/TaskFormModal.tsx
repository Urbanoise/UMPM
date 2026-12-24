"use client";

import { useState } from "react";
import type { Task, TaskCategory, TaskStatus } from "@/lib/types";
import { useCanEdit } from "@/lib/access";
import { useLang } from "@/lib/i18n";
import { normalizeAssignees } from "@/lib/assignees";
import { statusLabel, statusOrder } from "@/lib/taskStatus";
import type { TrackEdit } from "@/lib/undo";
import ComboBox from "./ComboBox";

export default function TaskFormModal({
  task,
  people,
  categories,
  onClose,
  onSaved,
  track,
}: {
  task: Task;
  people: string[];
  categories: TaskCategory[];
  onClose: () => void;
  onSaved: () => void;
  track: TrackEdit;
}) {
  const { t } = useLang();
  const canEdit = useCanEdit();
  const [name, setName] = useState(task.name);
  const [assignee, setAssignee] = useState(task.assignee ?? "");
  const [startDate, setStartDate] = useState(task.start_date ?? "");
  const [endDate, setEndDate] = useState(task.end_date ?? "");
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [note, setNote] = useState(task.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);
    if (!name.trim()) {
      setError(t("errTaskRequired"));
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError(t("errDates"));
      return;
    }
    setSaving(true);
    const res = await track(() =>
      fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          assignee: normalizeAssignees(assignee),
          start_date: startDate,
          end_date: endDate,
          status,
          note,
        }),
      })
    );
    setSaving(false);
    if (!res.ok) {
      setError(t("errSave"));
      return;
    }
    onSaved();
  }

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="card max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-visible max-sm:overflow-y-auto p-4 shadow-xl sm:p-6"
      >
        <h2 className="text-lg font-semibold">
          {t(canEdit ? "formTitleEditTask" : "formTitleViewTask")}
        </h2>

        {/* Several panels show a task's note only here, so guests still get this
            form, with every field locked. */}
        <fieldset disabled={!canEdit} className="contents">
        <label className="mt-4 block text-sm">
          <span className="text-ink-2">{t("fieldTaskName")}</span>
          <input
            className="mt-1 w-full"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </label>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-ink-2">{t("taskStart")}</span>
            <input
              type="date"
              className="mt-1 w-full"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-ink-2">{t("taskEnd")}</span>
            <input
              type="date"
              className="mt-1 w-full"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-ink-2">{t("fieldStatus")}</span>
            <select
              className="mt-1 w-full"
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
            >
              {statusOrder(categories).map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s, categories, t)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-ink-2">{t("assignee")}</span>
            <ComboBox
              multi
              className="mt-1"
              placeholder={t("assignee")}
              value={assignee}
              onChange={setAssignee}
              options={people}
            />
          </label>
        </div>

        <label className="mt-3 block text-sm">
          <span className="text-ink-2">{t("fieldTaskNote")}</span>
          <textarea
            className="mt-1 block w-full"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        </fieldset>

        {error && (
          <p className="mt-3 text-sm text-[var(--status-critical)]">{error}</p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            {t(canEdit ? "cancel" : "close")}
          </button>
          {canEdit && (
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? t("saving") : t("saveChanges")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
