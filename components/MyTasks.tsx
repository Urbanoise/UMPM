"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Project, Task, TaskCategory } from "@/lib/types";
import { nameKey, splitAssignees } from "@/lib/assignees";
import { fmtDate, mondayOf, shiftDate, todayStr } from "@/lib/dates";
import { useLang, type StrKey } from "@/lib/i18n";
import { deliverableOf } from "@/lib/linked";
import { linkTo } from "@/lib/linkState";
import { statusLabel } from "@/lib/taskStatus";
import { tasksByDueDate } from "@/lib/workItems";
import { stateVar, taskState } from "@/lib/workState";
import Logo from "./Logo";
import TaskNote from "./TaskNote";
import { LangToggle, ThemeToggle } from "./Toggles";

const PERSON_KEY = "my-tasks-person";
const GROUPS = ["late", "thisWeek", "nextWeek", "later", "undated", "done"] as const;
type Group = (typeof GROUPS)[number];
const TITLES: Record<Group, StrKey> = {
  late: "overdueWord",
  thisWeek: "thisWeek",
  nextWeek: "nextWeek",
  later: "later",
  undated: "noDate",
  done: "tstatus_done",
};

function groupOf(task: Task, today: string): Group {
  if (task.status === "done") return "done";
  if (!task.end_date) return "undated";
  if (task.end_date < today) return "late";
  const nextMonday = shiftDate(mondayOf(today), 7);
  if (task.end_date < nextMonday) return "thisWeek";
  return task.end_date < shiftDate(nextMonday, 7) ? "nextWeek" : "later";
}

async function read<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}

/**
 * One person's work, by due date. The name is in the address (?name=), so the page
 * can be bookmarked, and is remembered in this browser. It needs no login: it only
 * rearranges what the dashboard already shows everyone.
 */
export default function MyTasks() {
  const { t, locale } = useLang();
  const [data, setData] = useState<{
    projects: Project[];
    categories: TaskCategory[];
    directory: string[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [person, setPerson] = useState("");
  const [showDone, setShowDone] = useState(false);
  const today = todayStr();

  useEffect(() => {
    Promise.all([
      read<Project[]>("/api/projects"),
      read<TaskCategory[]>("/api/task-categories"),
      read<string[]>("/api/people").catch(() => []),
    ])
      .then(([projects, categories, directory]) => {
        const asked = new URLSearchParams(window.location.search).get("name");
        setPerson(asked ?? localStorage.getItem(PERSON_KEY) ?? "");
        setData({ projects, categories, directory });
      })
      .catch(() => setFailed(true));
  }, []);

  function choose(name: string) {
    setPerson(name);
    localStorage.setItem(PERSON_KEY, name);
    window.history.replaceState(
      null,
      "",
      name ? `/my?name=${encodeURIComponent(name)}` : "/my"
    );
  }

  // One entry per person, in the directory's spelling where it has one.
  const names = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const name of data?.directory ?? []) byKey.set(nameKey(name), name);
    for (const p of data?.projects ?? [])
      for (const task of p.tasks)
        for (const name of splitAssignees(task.assignee))
          if (!byKey.has(nameKey(name))) byKey.set(nameKey(name), name);
    return byKey;
  }, [data]);
  const key = nameKey(person);

  const groups = useMemo(() => {
    const out = new Map<Group, { project: Project; task: Task }[]>();
    const mine = (data?.projects ?? []).flatMap((project) =>
      project.tasks
        .filter((task) =>
          splitAssignees(task.assignee).some((name) => nameKey(name) === key)
        )
        // Work left open in a finished project is not waiting for anyone.
        .filter((task) => project.status !== "done" || task.status === "done")
        .map((task) => ({ project, task }))
    );
    const projectOf = new Map(mine.map((x) => [x.task.id, x.project]));
    for (const task of tasksByDueDate(mine.map((x) => x.task))) {
      const group = groupOf(task, today);
      out.set(group, [
        ...(out.get(group) ?? []),
        { project: projectOf.get(task.id)!, task },
      ]);
    }
    // The latest finished work is the most useful, so that group runs backwards.
    out.get("done")?.reverse();
    return out;
  }, [data, key, today]);

  const doneCount = groups.get("done")?.length ?? 0;
  const openCount = [...groups].reduce(
    (sum, [group, list]) => sum + (group === "done" ? 0 : list.length),
    0
  );

  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/" aria-label={t("toDashboard")}>
          <Logo />
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <ThemeToggle />
          <LangToggle />
          <Link className="btn" href="/">
            {t("toDashboard")}
          </Link>
        </div>
      </header>

      <div className="card p-4">
        <h1 className="text-lg font-semibold">{t("myTasks")}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <select
            className="min-w-48"
            aria-label={t("chooseName")}
            value={names.get(key) ?? ""}
            disabled={!data}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">{t("chooseName")}</option>
            {[...names.values()].sort((a, b) => a.localeCompare(b)).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          {doneCount > 0 && (
            <label className="flex items-center gap-2 text-[16px] text-ink-2">
              <input
                type="checkbox"
                checked={showDone}
                onChange={(e) => setShowDone(e.target.checked)}
              />
              {t("showCompleted")} ({doneCount})
            </label>
          )}
        </div>
      </div>

      {failed ? (
        <p className="text-sm text-[var(--status-critical)]">{t("errLoad")}</p>
      ) : !data ? (
        <p className="text-sm text-ink-3">{t("loading")}</p>
      ) : (
        <>
          {key !== "" && openCount === 0 && (
            <p className="px-1 text-sm text-ink-3">{t("myTasksNone")}</p>
          )}
          {GROUPS.map((group) => {
            const list = groups.get(group);
            if (key === "" || !list || (group === "done" && !showDone)) return null;
            return (
              <section key={group} className="card p-4">
                <h2
                  className={`text-sm font-semibold ${
                    group === "late" ? "text-[var(--status-critical)]" : ""
                  }`}
                >
                  {t(TITLES[group])}{" "}
                  <span className="font-normal text-ink-3">{list.length}</span>
                </h2>
                <ul className="mt-1 divide-y divide-edge">
                  {list.map(({ project, task }) => (
                    <li key={task.id} className="py-2">
                      <Link
                        href={linkTo({ project: project.id, task: task.id })}
                        className="flex items-start justify-between gap-3 hover:underline"
                      >
                        <span
                          className={
                            group === "done" ? "text-ink-3 line-through" : ""
                          }
                        >
                          {deliverableOf(project, task) && (
                            <span title={t("typeMilestone")}>◆ </span>
                          )}
                          {task.name}
                        </span>
                        <span className="shrink-0 text-[16px] text-ink-2">
                          {fmtDate(task.end_date, locale)}
                        </span>
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
                        <span
                          className="h-2.5 w-2.5 rounded-sm"
                          style={{ background: stateVar(taskState(task, today)) }}
                          aria-hidden
                        />
                        <span>{project.name}</span>
                        {group !== "done" && (
                          <span>· {statusLabel(task.status, data.categories, t)}</span>
                        )}
                      </div>
                      {task.note && <TaskNote note={task.note} />}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </main>
  );
}
