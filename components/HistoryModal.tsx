"use client";

import { useEffect, useState } from "react";
import type { HistoryEntry } from "@/lib/history";
import type { ProjectStatus, TaskCategory } from "@/lib/types";
import { fmtDate } from "@/lib/dates";
import { useLang, type StrKey } from "@/lib/i18n";
import { statusLabel } from "@/lib/taskStatus";
import type { UndoValue } from "@/lib/undo";

const FIELDS: Record<string, StrKey> = {
  name: "colName",
  description: "fieldDescription",
  start_date: "colStart",
  end_date: "colEnd",
  due_date: "colDue",
  status: "fieldStatus",
  responsible: "fieldResponsible",
  tentative: "fieldTentative",
  assignee: "assignee",
  note: "fieldTaskNote",
  done: "tstatus_done",
  task_id: "deliverableTask",
};
const KINDS: Record<HistoryEntry["kind"], StrKey> = {
  projects: "colProject",
  tasks: "typeTask",
  milestones: "typeMilestone",
};

async function load(projectId: number | null, before?: number) {
  const params = new URLSearchParams();
  if (projectId !== null) params.set("project", String(projectId));
  if (before) params.set("before", String(before));
  const res = await fetch(`/api/history?${params}`);
  if (!res.ok) throw new Error(res.statusText);
  return (await res.json()) as { entries: HistoryEntry[]; more: boolean };
}

/** Who changed what and when, for one project or all of them. */
export default function HistoryModal({
  project,
  categories,
  onClose,
}: {
  project: { id: number; name: string } | null;
  categories: TaskCategory[];
  onClose: () => void;
}) {
  const { t, locale } = useLang();
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const projectId = project?.id ?? null;

  useEffect(() => {
    let cancelled = false;
    load(projectId)
      .then((page) => {
        if (cancelled) return;
        setEntries(page.entries);
        setMore(page.more);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  async function loadMore() {
    if (!entries) return;
    try {
      const page = await load(projectId, entries[entries.length - 1].id);
      setEntries([...entries, ...page.entries]);
      setMore(page.more);
    } catch {
      setFailed(true);
    }
  }

  function show(entry: HistoryEntry, column: string, value: UndoValue) {
    if (column === "done" || column === "tentative")
      return t(value ? "yes" : "no");
    if (value === null || value === "") return "—";
    if (column.endsWith("_date")) return fmtDate(String(value), locale);
    if (column === "status")
      return entry.kind === "projects"
        ? t(`status_${value as ProjectStatus}`)
        : statusLabel(String(value), categories, t);
    return String(value);
  }

  const when = (at: string) => {
    const d = new Date(at);
    const day = [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return `${fmtDate(day, locale)}, ${time}`;
  };

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={t("historyTitle")}
        onClick={(e) => e.stopPropagation()}
        className="card flex max-h-[85vh] w-full max-w-2xl flex-col p-6 shadow-xl"
      >
        <h2 className="text-lg font-semibold">{t("historyTitle")}</h2>
        {project && <p className="text-sm text-ink-2">{project.name}</p>}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {failed && (
            <p className="text-sm text-[var(--status-critical)]">
              {t("historyFailed")}
            </p>
          )}
          {!entries && !failed && (
            <p className="text-sm text-ink-3">{t("loading")}</p>
          )}
          {entries?.length === 0 && (
            <p className="text-sm text-ink-3">{t("historyEmpty")}</p>
          )}
          <ul className="divide-y divide-edge">
            {entries?.map((entry) => (
              <li key={entry.id} className="py-2 text-[16px]">
                <div className="flex flex-wrap justify-between gap-x-3 text-xs text-ink-3">
                  <span>
                    <span className="font-medium text-ink-2">{entry.actor}</span>
                    {project === null &&
                      entry.kind !== "projects" &&
                      ` · ${entry.project_name}`}
                  </span>
                  <time dateTime={entry.at}>{when(entry.at)}</time>
                </div>
                <div className="break-words">
                  {t(`history_${entry.action}`)} {t(KINDS[entry.kind])}:{" "}
                  <span className="font-medium">{entry.item_name}</span>
                </div>
                {Object.entries(entry.changes).map(([column, [from, to]]) => (
                  <div key={column} className="break-words text-ink-2">
                    {FIELDS[column] ? t(FIELDS[column]) : column}:{" "}
                    <span className="text-ink-3">{show(entry, column, from)}</span>
                    {" → "}
                    {show(entry, column, to)}
                  </div>
                ))}
              </li>
            ))}
          </ul>
          {more && (
            <button type="button" className="btn mt-2" onClick={loadMore}>
              {t("historyMore")}
            </button>
          )}
        </div>
        <div className="mt-4 flex justify-end">
          <button type="button" className="btn" onClick={onClose}>
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
}
