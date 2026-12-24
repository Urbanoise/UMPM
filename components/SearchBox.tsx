"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Milestone, Project, Task } from "@/lib/types";
import { linkedTaskIds } from "@/lib/linked";
import { useLang } from "@/lib/i18n";
import { todayStr } from "@/lib/dates";
import { itemState, stateVar } from "@/lib/workState";

const MAX_RESULTS = 12;

type Result = {
  key: string;
  project: Project;
  name: string;
  task?: Task;
  milestone?: Milestone;
};

/** Finds projects, tasks and deliverables by name, and tasks by assignee too. */
function search(projects: Project[], query: string): Result[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const matches = (...fields: (string | null)[]) => {
    const text = fields.join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  };
  const found: Result[] = [];
  for (const p of projects)
    if (matches(p.name)) found.push({ key: `p${p.id}`, project: p, name: p.name });
  // Live work first; finished projects are still found, below it.
  const ordered = [...projects].sort(
    (a, b) => Number(a.status === "done") - Number(b.status === "done")
  );
  for (const p of ordered) {
    for (const task of p.tasks)
      if (matches(task.name, task.assignee))
        found.push({ key: `t${task.id}`, project: p, name: task.name, task });
    const linked = linkedTaskIds(p);
    for (const m of p.milestones) {
      const task = p.tasks.find((x) => x.id === m.task_id);
      // A pair under one name is one result.
      if (task && linked.has(task.id) && task.name === m.name) continue;
      if (matches(m.name))
        found.push({ key: `m${m.id}`, project: p, name: `◆ ${m.name}`, milestone: m });
    }
  }
  return found.slice(0, MAX_RESULTS);
}

export default function SearchBox({
  projects,
  onOpenProject,
  onOpenTask,
}: {
  projects: Project[];
  onOpenProject: (id: number) => void;
  onOpenTask: (task: Task) => void;
}) {
  const { t } = useLang();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const results = useMemo(() => search(projects, query), [projects, query]);
  const current = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    if (!open) return;
    function onDocPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, [open]);

  function pick(result: Result | undefined) {
    if (!result) return;
    setOpen(false);
    setQuery("");
    onOpenProject(result.project.id);
    if (result.task) onOpenTask(result.task);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "Enter") pick(results[current]);
    else if (e.key === "ArrowDown")
      setActive(Math.min(current + 1, results.length - 1));
    else if (e.key === "ArrowUp") setActive(Math.max(current - 1, 0));
    else return;
    if (e.key !== "Escape") e.preventDefault();
  }

  const shown = open && query.trim() !== "";
  return (
    <div ref={rootRef} className="relative w-full sm:w-44">
      <input
        type="search"
        className="w-full"
        placeholder={t("search")}
        aria-label={t("searchLabel")}
        role="combobox"
        aria-expanded={shown}
        aria-controls="search-results"
        aria-activedescendant={
          shown && results.length > 0 ? `search-${results[current].key}` : undefined
        }
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <ul
          id="search-results"
          role="listbox"
          className="absolute left-0 top-full z-20 mt-1 max-h-96 w-full overflow-auto rounded-lg border border-edge bg-surface py-1 shadow-lg sm:w-96"
        >
          {results.length === 0 && (
            <li className="px-3 py-2 text-sm text-ink-3">{t("searchNone")}</li>
          )}
          {results.map((result, i) => (
            <li
              key={result.key}
              id={`search-${result.key}`}
              role="option"
              aria-selected={i === current}
              className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 ${
                i === current ? "bg-[var(--gridline)]/60" : ""
              }`}
              onPointerMove={() => setActive(i)}
              onClick={() => pick(result)}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ background: stateVar(itemState(result, todayStr())) }}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px]">{result.name}</span>
                {!result.key.startsWith("p") && (
                  <span className="block truncate text-xs text-ink-3">
                    {result.project.name}
                    {result.task?.assignee && ` · ${result.task.assignee}`}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
