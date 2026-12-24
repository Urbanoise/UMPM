"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { HistoryEntry } from "@/lib/history";
import type { Milestone, Project, ProjectStatus, Task } from "@/lib/types";
import { daysBetween, fmtShortDate, parseDate, shiftDate, todayStr } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import {
  agenda,
  byPerson,
  comingUp,
  lastWeek,
  meetingItems,
  meetingMonday,
  story,
  thisWeek,
  type AgendaGroup,
  type MeetingItem,
  type StoryLine,
} from "@/lib/meeting";
import { useMeetingNotes, type NoteState } from "@/lib/useMeetingNotes";
import { isWorkingDay } from "@/lib/workdays";
import { itemState, projectState, stateVar } from "@/lib/workState";
import Logo from "./Logo";
import SlipBadge from "./SlipBadge";

type Actions = {
  people: string[];
  onEditTask: (task: Task) => void;
  onEditProject: (id: number) => void;
  onMoveTask: (task: Task, status: string) => void;
  onSetDeliverableDone: (milestone: Milestone, done: boolean) => void;
  onReassign: (task: Task, assignee: string) => void;
  onMoveTaskDate: (task: Task, date: string) => void;
  onMoveDeliverable: (milestone: Milestone, date: string) => void;
};

function Dot({ item }: { item: Parameters<typeof itemState>[0] }) {
  return (
    <span
      className="inline-block h-3 w-3 shrink-0 rounded-sm"
      style={{ background: stateVar(itemState(item, todayStr())) }}
      aria-hidden
    />
  );
}

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card min-w-0 p-5">
      <h3 className="mb-3 text-lg font-semibold text-ink-2">{title}</h3>
      {children}
    </section>
  );
}

function Nothing({ children }: { children: ReactNode }) {
  return <p className="text-lg text-ink-3">{children}</p>;
}

const ICONS: Record<StoryLine["kind"], string> = {
  done: "✓",
  status: "●",
  moved: "→",
  assigned: "☺",
  added: "+",
  deleted: "✕",
};

function Story({ lines }: { lines: StoryLine[] }) {
  const { t, locale } = useLang();
  function detail({ kind, from, to }: StoryLine) {
    const status = (s?: string | null) => (s ? t(`status_${s as ProjectStatus}`) : "—");
    if (kind === "moved") {
      const date = (d?: string | null) => (d ? fmtShortDate(d, locale) : "—");
      const days = from && to ? daysBetween(from, to) : 0;
      const by = days
        ? ` (${t("slipDays", { n: `${days > 0 ? "+" : "−"}${Math.abs(days)}` })})`
        : "";
      return `${date(from)} → ${date(to)}${by}`;
    }
    if (kind === "status") return `${status(from)} → ${status(to)}`;
    if (kind === "assigned") return `${from || "—"} → ${to || "—"}`;
    return kind === "done" ? null : t(`history_${kind === "added" ? "add" : "delete"}`);
  }
  return (
    <ul className="space-y-2 text-lg">
      {lines.map((line) => {
        const more = detail(line);
        return (
          <li key={line.key} className="flex gap-2">
            <span
              aria-hidden
              className="w-5 shrink-0 text-center font-semibold"
              style={{
                color:
                  line.kind === "done"
                    ? "var(--state-done)"
                    : "var(--text-muted)",
              }}
            >
              {ICONS[line.kind]}
            </span>
            <span className="min-w-0 break-words">
              {line.name}
              {more && <span className="block text-sm text-ink-2">{more}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** A date saved on leaving the box, since typing one passes through half-typed dates. */
function DateBox({
  value,
  label,
  onSave,
}: {
  value: string | null;
  label: string;
  onSave: (date: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  function commit() {
    if (draft && draft !== value) onSave(draft);
    setDraft(null);
  }
  return (
    <input
      type="date"
      className="px-1.5 py-0.5 text-sm"
      aria-label={label}
      value={draft ?? value ?? ""}
      min="2000-01-01"
      max="2099-12-31"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={(e) => (e.target.validity.valid ? commit() : setDraft(null))}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

function WorkRow({
  item,
  today,
  onTick,
  actions,
}: {
  item: MeetingItem;
  today: string;
  onTick: (item: MeetingItem) => void;
  actions: Actions;
}) {
  const { t } = useLang();
  const { task, milestone } = item;
  const late = !item.done && !!item.due && item.due < today;
  return (
    <li className="flex gap-3 py-2.5">
      <input
        type="checkbox"
        className="mt-1 h-5 w-5 shrink-0"
        checked={item.done}
        aria-label={`${t("markDone")} ${item.name}`}
        onChange={() => onTick(item)}
      />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          className={`block max-w-full cursor-pointer break-words text-left text-lg hover:underline ${
            item.done ? "text-ink-3 line-through" : ""
          }`}
          onClick={() =>
            task ? actions.onEditTask(task) : actions.onEditProject(item.project.id)
          }
        >
          {item.deliverable && <span title={t("typeMilestone")}>◆ </span>}
          {item.name}
        </button>
        {!item.done && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {task && (
              <select
                className="max-w-52 px-1.5 py-0.5 text-sm"
                aria-label={`${t("assignee")}: ${item.name}`}
                value={task.assignee ?? ""}
                onChange={(e) => actions.onReassign(task, e.target.value)}
              >
                <option value="">{t("unassigned")}</option>
                {task.assignee && !actions.people.includes(task.assignee) && (
                  <option value={task.assignee}>{task.assignee}</option>
                )}
                {actions.people.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            <DateBox
              value={item.due}
              label={`${t("colDue")}: ${item.name}`}
              onSave={(date) =>
                task
                  ? actions.onMoveTaskDate(task, date)
                  : actions.onMoveDeliverable(milestone!, date)
              }
            />
            {late && (
              <span className="text-sm font-medium text-[var(--status-critical)]">
                {t("daysLate", { n: String(daysBetween(item.due!, today)) })}
              </span>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** Where the project stands: its state, this week, and its deliverables. */
function Timeline({
  project,
  monday,
  today,
}: {
  project: Project;
  monday: string;
  today: string;
}) {
  const { t, locale } = useLang();
  const deliverables = meetingItems(project).filter((x) => x.deliverable && x.due);
  const dates = [
    project.start_date,
    project.end_date,
    project.planned_end ?? project.end_date,
    ...deliverables.map((x) => x.due!),
  ].sort();
  const first = dates[0];
  const total = Math.max(1, daysBetween(first, dates[dates.length - 1]));
  const at = (date: string) =>
    Math.min(100, Math.max(0, (daysBetween(first, date) / total) * 100));
  const start = at(project.start_date);
  const end = at(project.end_date);
  const from = at(monday);
  const to = at(shiftDate(monday, 6));
  const planned =
    !project.tentative &&
    project.planned_end &&
    project.planned_end !== project.end_date
      ? project.planned_end
      : null;
  return (
    <section className="card px-10 py-5" aria-label={t("meetingTimeline")}>
      <div className="relative h-24">
        {to > from && (
          <div
            className="absolute inset-y-0 rounded bg-grid"
            style={{ left: `${from}%`, width: `max(4px, ${to - from}%)` }}
            title={t("thisWeek")}
          />
        )}
        <div
          className="absolute top-10 h-4 rounded"
          style={{
            left: `${start}%`,
            width: `${end - start}%`,
            background: stateVar(projectState(project, today)),
          }}
        />
        {planned && (
          <div
            className="absolute top-8 h-8 border-l-2 border-dashed"
            style={{ left: `${at(planned)}%`, borderColor: "var(--text-secondary)" }}
            title={t("plannedWas", { date: fmtShortDate(planned, locale) })}
          />
        )}
        {deliverables.map((item, i) => {
          const late = !item.done && item.due! < today;
          return (
            <div
              key={item.key}
              className="absolute inset-y-0"
              style={{ left: `${at(item.due!)}%` }}
              title={item.name}
            >
              <span
                className="absolute top-10 h-4 w-4 -translate-x-1/2 rotate-45 border-2 border-surface"
                style={{ background: stateVar(itemState(item, today)) }}
              />
              <span
                className={`absolute -translate-x-1/2 whitespace-nowrap text-sm ${
                  i % 2 === 0 ? "top-1" : "bottom-1"
                } ${late ? "text-[var(--status-critical)]" : "text-ink-2"}`}
              >
                {fmtShortDate(item.due!, locale)}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function WeekScreen({
  groups,
  monday,
  today,
  onOpen,
}: {
  groups: AgendaGroup[];
  monday: string;
  today: string;
  onOpen: (id: number) => void;
}) {
  const { t, lang, locale } = useLang();
  const items = groups
    .flatMap((g) => g.projects)
    .filter((p) => p.status !== "on-hold" && p.status !== "done")
    .flatMap(meetingItems)
    .filter((x) => x.due);
  const dueOn = (date: string) => items.filter((x) => x.due === date);
  const late = items
    .filter((x) => !x.done && x.due! < monday)
    .sort((a, b) => a.due!.localeCompare(b.due!));
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(monday, i)).filter(
    (date, i) => i < 5 || dueOn(date).length > 0
  );
  const weekday = (date: string) =>
    lang === "ka"
      ? ["კვირა", "ორშაბათი", "სამშაბათი", "ოთხშაბათი", "ხუთშაბათი", "პარასკევი", "შაბათი"][
          parseDate(date).getDay()
        ]
      : parseDate(date).toLocaleDateString(locale, { weekday: "long" });

  const card = (item: MeetingItem, detail?: string) => {
    const overdue = !item.done && item.due! < today;
    return (
      <li key={item.key}>
        <button
          type="button"
          onClick={() => onOpen(item.project.id)}
          className="w-full cursor-pointer rounded-lg border border-edge bg-page p-2.5 text-left hover:border-ink-3"
          style={{ borderLeft: `6px solid ${stateVar(itemState(item, today))}` }}
        >
          <span
            className={`block break-words text-[17px] font-medium ${
              item.done ? "text-ink-3 line-through" : ""
            }`}
          >
            {item.deliverable && "◆ "}
            {item.name}
          </span>
          <span className="block break-words text-sm text-ink-2">{item.project.name}</span>
          <span className="block text-sm text-ink-3">
            {item.task && (item.task.assignee || t("unassigned"))}
          </span>
          {(detail || overdue) && (
            <span className="block text-sm font-medium text-[var(--status-critical)]">
              {detail ?? t("overdueWord")}
            </span>
          )}
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-5 xl:flex-row">
        <div className="grid min-w-0 flex-1 gap-3 md:auto-cols-fr md:grid-flow-col">
          {days.map((date) => (
            <section
              key={date}
              className={`card min-w-0 p-3 ${date === today ? "border-2 border-accent" : ""}`}
            >
              <h3 className="text-lg font-semibold">{weekday(date)}</h3>
              <p className="mb-3 text-sm text-ink-2">
                {fmtShortDate(date, locale)}
                {!isWorkingDay(date) && ` · ${t("dayOff")}`}
              </p>
              <ul className="space-y-2 md:min-h-40">{dueOn(date).map((x) => card(x))}</ul>
            </section>
          ))}
        </div>
        {late.length > 0 && (
          <section className="card min-w-0 p-3 xl:w-72">
            <h3 className="mb-3 text-lg font-semibold text-[var(--status-critical)]">
              {t("overdueWord")} {late.length}
            </h3>
            <ul className="space-y-2">
              {late.map((x) =>
                card(x, t("daysLate", { n: String(daysBetween(x.due!, today)) }))
              )}
            </ul>
          </section>
        )}
      </div>
      <section className="card p-5" aria-label={t("meetingAgenda")}>
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          {groups.map((group) => (
            <div key={group.name ?? ""}>
              <h3 className="mb-2 text-lg font-semibold">
                {group.name ?? t("meetingNoPm")}
              </h3>
              <ul className="space-y-1.5">
                {group.projects.map((p) => {
                  const week = thisWeek(p, monday).filter((x) => !x.done);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        className="flex cursor-pointer items-center gap-2 text-left text-lg hover:underline"
                        onClick={() => onOpen(p.id)}
                      >
                        <Dot item={{ project: p }} />
                        {p.name}
                        <span className="text-sm text-ink-3">
                          {p.status === "on-hold"
                            ? t("status_on-hold")
                            : t("meetingTasksNow", { n: String(week.length) })}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ProjectScreen({
  project,
  monday,
  today,
  entries,
  ticked,
  onTick,
  notes,
  actions,
}: {
  project: Project;
  monday: string;
  today: string;
  entries: HistoryEntry[];
  ticked: ReadonlyMap<string, string>;
  onTick: (item: MeetingItem) => void;
  notes: ReturnType<typeof useMeetingNotes>;
  actions: Actions;
}) {
  const { t, locale } = useLang();
  const past = lastWeek(project, entries, monday);
  const now = thisWeek(project, monday, ticked);
  const { next, starting, undated } = comingUp(project, monday);
  const previous = notes.previous.get(project.id);
  const state: NoteState | undefined = notes.states[project.id];
  const nameOf = (item: MeetingItem) =>
    item.task ? (
      <button
        type="button"
        className="cursor-pointer break-words text-left hover:underline"
        onClick={() => actions.onEditTask(item.task!)}
      >
        {item.name}
      </button>
    ) : (
      item.name
    );
  return (
    <div className="space-y-5">
      <div
        className="card flex flex-wrap items-center gap-x-5 gap-y-2 p-5"
        style={{ borderLeft: `10px solid ${stateVar(projectState(project, today))}` }}
      >
        <h2 className="min-w-0 break-words text-3xl font-semibold leading-tight">
          {project.name}
        </h2>
        <span className="text-lg text-ink-2">
          {project.responsible || t("meetingNoPm")} · {t(`status_${project.status}`)} ·{" "}
          {fmtShortDate(project.start_date, locale)} →{" "}
          {fmtShortDate(project.end_date, locale)}
          {!!project.tentative && ` · ${t("fieldTentative")}`}
        </span>
        {!project.tentative && (
          <SlipBadge planned={project.planned_end} current={project.end_date} />
        )}
        <button
          type="button"
          className="btn ml-auto"
          onClick={() => actions.onEditProject(project.id)}
        >
          {t("edit")}
        </button>
      </div>

      <Timeline project={project} monday={monday} today={today} />

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr_1fr]">
        <Column title={t("lastWeek")}>
          {past.length > 0 ? (
            <Story lines={past} />
          ) : (
            <Nothing>{t("meetingNoChanges")}</Nothing>
          )}
        </Column>
        <Column title={t("thisWeek")}>
          {now.length > 0 ? (
            <ul className="divide-y divide-edge">
              {now.map((item) => (
                <WorkRow
                  key={item.key}
                  item={item}
                  today={today}
                  onTick={onTick}
                  actions={actions}
                />
              ))}
            </ul>
          ) : (
            <Nothing>{t("meetingNothingNow")}</Nothing>
          )}
        </Column>
        <Column title={t("comingUp")}>
          {next && (
            <div className="mb-4">
              <p className="text-sm text-ink-2">{t("nextDeliverable")}</p>
              <p className="text-3xl font-semibold leading-tight">
                {t("inDays", { n: String(daysBetween(today, next.due!)) })}
              </p>
              <p className="mt-1 text-lg">
                ◆ {nameOf(next)}{" "}
                <span className="whitespace-nowrap text-ink-2">
                  {fmtShortDate(next.due!, locale)}
                </span>
              </p>
            </div>
          )}
          {starting.length > 0 && (
            <>
              <p className="text-sm text-ink-2">{t("startsNextWeek")}</p>
              <ul className="mb-4 mt-1 space-y-1.5 text-lg">
                {starting.map((x) => (
                  <li key={x.key}>{nameOf(x)}</li>
                ))}
              </ul>
            </>
          )}
          {undated.length > 0 && (
            <>
              <p className="text-sm text-ink-2">{t("noDate")}</p>
              <ul className="mt-1 space-y-1.5 text-lg">
                {undated.map((x) => (
                  <li key={x.key}>{nameOf(x)}</li>
                ))}
              </ul>
            </>
          )}
          {!next && starting.length + undated.length === 0 && (
            <Nothing>{t("meetingNothingNext")}</Nothing>
          )}
        </Column>
      </div>

      <section className="card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="text-lg font-semibold text-ink-2">{t("meetingAgreed")}</h3>
          <span
            className={`text-sm ${
              state === "failed" ? "text-[var(--status-critical)]" : "text-ink-3"
            }`}
            role="status"
          >
            {notes.loaded === false
              ? t("meetingNotesOff")
              : state && t(`note_${state}`)}
          </span>
        </div>
        {previous && (
          <blockquote className="mt-2 border-l-4 border-edge pl-3 text-lg text-ink-2">
            <span className="block text-sm text-ink-3">
              {t("meetingLastNote", { date: fmtShortDate(previous.week, locale) })} ·{" "}
              {previous.author}
            </span>
            <span className="whitespace-pre-wrap break-words">{previous.text}</span>
          </blockquote>
        )}
        <textarea
          className="mt-3 w-full text-lg"
          rows={2}
          maxLength={3500}
          placeholder={t("meetingNotePlaceholder")}
          aria-label={t("meetingAgreed")}
          disabled={!notes.loaded}
          value={notes.texts[project.id] ?? ""}
          onChange={(e) => notes.write(project.id, e.target.value)}
          onBlur={() => notes.save(project.id)}
        />
      </section>
    </div>
  );
}

function WrapScreen({
  projects,
  monday,
  entries,
  texts,
  outboxCount,
  onOutbox,
  onOpen,
}: {
  projects: Project[];
  monday: string;
  entries: HistoryEntry[];
  texts: Record<number, string>;
  outboxCount: number;
  onOutbox: () => void;
  onOpen: (id: number) => void;
}) {
  const { t, locale } = useLang();
  const agreed = projects
    .map((project) => ({
      project,
      lines: story(project, entries),
      note: texts[project.id]?.trim(),
    }))
    .filter((x) => x.lines.length > 0 || x.note);
  const persons = byPerson(projects, monday);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Column title={t("meetingChanged")}>
        {agreed.length === 0 && <Nothing>{t("meetingNoChanges")}</Nothing>}
        <div className="space-y-5">
          {agreed.map(({ project, lines, note }) => (
            <div key={project.id}>
              <button
                type="button"
                className="mb-1 flex cursor-pointer items-center gap-2 text-left text-lg font-semibold hover:underline"
                onClick={() => onOpen(project.id)}
              >
                <Dot item={{ project }} />
                {project.name}
              </button>
              {note && (
                <p className="mb-2 whitespace-pre-wrap break-words border-l-4 border-edge pl-3 text-lg">
                  {note}
                </p>
              )}
              <Story lines={lines} />
            </div>
          ))}
        </div>
        {outboxCount > 0 && (
          <button type="button" className="btn btn-primary mt-5" onClick={onOutbox}>
            {t("outboxButton", { n: String(outboxCount) })}
          </button>
        )}
      </Column>
      <Column title={t("meetingWho")}>
        {persons.length === 0 && <Nothing>{t("meetingNothingNow")}</Nothing>}
        <div className="space-y-5">
          {persons.map(({ name, items }) => (
            <div key={name ?? ""}>
              <h4 className="mb-1 text-lg font-semibold">{name ?? t("unassigned")}</h4>
              <ul className="space-y-1 text-lg">
                {items.map((x) => (
                  <li key={x.key} className="flex items-baseline gap-2">
                    <Dot item={x} />
                    <span className="min-w-0 flex-1 break-words">{x.name}</span>
                    <span className="shrink-0 text-sm text-ink-2">
                      {x.due ? fmtShortDate(x.due, locale) : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Column>
    </div>
  );
}

/**
 * The Monday meeting, stepped through on a shared screen: the week, one screen per
 * ongoing project by who is responsible, and a wrap-up. Edits go through the
 * dashboard's own, so undo, history and emails work as they do there.
 */
export default function Meeting({
  projects,
  screen,
  onScreen,
  onClose,
  dialogOpen,
  outboxCount,
  onOutbox,
  ...actions
}: {
  projects: Project[];
  /** "week", a project's id, or "wrap". */
  screen: string;
  onScreen: (screen: string) => void;
  onClose: () => void;
  dialogOpen: boolean;
  outboxCount: number;
  onOutbox: () => void;
} & Actions) {
  const { t, locale } = useLang();
  const today = todayStr();
  const monday = meetingMonday(today);
  const [opened] = useState(
    () => new Set(projects.filter((p) => p.status !== "done").map((p) => p.id))
  );
  // What was ticked or unticked here, with the status to go back to.
  const [ticked, setTicked] = useState<Map<string, string>>(() => new Map());
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [historyFailed, setHistoryFailed] = useState(false);
  const notes = useMeetingNotes(monday);

  const groups = useMemo(() => agenda(projects, opened), [projects, opened]);
  const ordered = groups.flatMap((g) => g.projects);
  const screens = ["week", ...ordered.map((p) => String(p.id)), "wrap"];
  const index = Math.max(0, screens.indexOf(screen)); // a deleted project's id too
  const project = ordered.find((p) => String(p.id) === screens[index]);

  // Every save ends in a re-read of the projects, so this follows the edits.
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/history?since=${shiftDate(monday, -7)}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(res.statusText);
        return res.json();
      })
      .then((data: { entries: HistoryEntry[] }) => {
        setEntries(data.entries);
        setHistoryFailed(false);
      })
      .catch(() => !controller.signal.aborted && setHistoryFailed(true));
    return () => controller.abort();
  }, [projects, monday]);
  const cut = parseDate(monday).getTime();
  const before = entries.filter((e) => new Date(e.at).getTime() < cut);
  const since = entries.filter((e) => new Date(e.at).getTime() >= cut);

  const previous = index > 0 ? screens[index - 1] : null;
  const next = index < screens.length - 1 ? screens[index + 1] : null;
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target;
      if (
        el instanceof HTMLElement &&
        el.matches("textarea, select, input:not([type=checkbox])")
      )
        return;
      // Page keys are what a presentation clicker sends.
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        if (next) onScreen(next);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        if (previous) onScreen(previous);
      } else if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialogOpen, next, previous, onScreen, onClose]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  // A late task ticked off here stays in view, to be seen done or unticked.
  function tick(item: MeetingItem) {
    const { key, task } = item;
    const back = ticked.get(key) ?? "todo";
    setTicked((cur) => new Map(cur).set(key, item.done ? back : (task?.status ?? "")));
    if (task) actions.onMoveTask(task, item.done ? back : "done");
    else actions.onSetDeliverableDone(item.milestone!, !item.done);
  }

  const titleOf = (id: string) =>
    id === "week"
      ? t("meetingWeek")
      : id === "wrap"
        ? t("meetingWrap")
        : (ordered.find((p) => String(p.id) === id)?.name ?? "");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[120rem] flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Logo />
        <h1 className="text-2xl font-semibold">
          {t("meetingTitle")}{" "}
          <span className="font-normal text-ink-2">
            {fmtShortDate(monday, locale)} – {fmtShortDate(shiftDate(monday, 4), locale)}
          </span>
        </h1>
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn max-sm:hidden" onClick={toggleFullscreen}>
            {t("fullScreen")}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {t("close")}
          </button>
        </div>
      </header>

      <div className="flex-1">
        {historyFailed && (
          <p className="mb-3 text-sm text-[var(--status-critical)]">{t("historyFailed")}</p>
        )}
        {project ? (
          <ProjectScreen
            key={project.id}
            project={project}
            monday={monday}
            today={today}
            entries={before}
            ticked={ticked}
            onTick={tick}
            notes={notes}
            actions={actions}
          />
        ) : screens[index] === "wrap" ? (
          <WrapScreen
            projects={ordered}
            monday={monday}
            entries={since}
            texts={notes.texts}
            outboxCount={outboxCount}
            onOutbox={onOutbox}
            onOpen={(id) => onScreen(String(id))}
          />
        ) : (
          <WeekScreen
            groups={groups}
            monday={monday}
            today={today}
            onOpen={(id) => onScreen(String(id))}
          />
        )}
      </div>

      <nav
        className="card sticky bottom-3 z-10 flex items-center justify-between gap-3 p-2 shadow-lg"
        aria-label={t("meetingTitle")}
      >
        <button
          type="button"
          className="btn disabled:opacity-40"
          disabled={!previous}
          onClick={() => previous && onScreen(previous)}
          aria-label={t("meetingBack")}
        >
          ←
        </button>
        <div className="flex min-w-0 flex-wrap justify-center gap-1.5">
          {screens.map((id, i) => (
            <button
              key={id}
              type="button"
              onClick={() => onScreen(id)}
              aria-current={i === index ? "step" : undefined}
              aria-label={titleOf(id)}
              title={titleOf(id)}
              className={`h-4 cursor-pointer rounded-full ${i === index ? "w-10" : "w-4"}`}
              style={{
                background:
                  i === index
                    ? "var(--accent)"
                    : i < index
                      ? "var(--text-muted)"
                      : "var(--baseline)",
              }}
            />
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary min-w-0 truncate disabled:opacity-40"
          disabled={!next}
          onClick={() => next && onScreen(next)}
        >
          {next ? `${titleOf(next)} →` : "→"}
        </button>
      </nav>
    </main>
  );
}
