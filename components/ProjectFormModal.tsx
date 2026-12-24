"use client";

import { useState } from "react";
import type { Project, ProjectStatus } from "@/lib/types";
import { PROJECT_STATUSES } from "@/lib/types";
import { daysBetween, shiftDate, todayStr } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { STANDARD_STAGES, standardPlan } from "@/lib/templates";
import type { TrackEdit } from "@/lib/undo";

const BLANK = "blank";
const STANDARD = "standard";

export default function ProjectFormModal({
  initial,
  people,
  projects,
  onUploadContract,
  onClose,
  onSaved,
  track,
}: {
  initial: Project | null;
  people: string[];
  /** Offered as the basis of a new project. */
  projects: Project[];
  /** Offered above the form when creating; omitted when editing. */
  onUploadContract?: () => void;
  onClose: () => void;
  /** Gets the new project's id after creating one. */
  onSaved: (createdId?: number) => void;
  track: TrackEdit;
}) {
  const { t, lang } = useLang();
  const [name, setName] = useState(initial?.name ?? "");
  const [startDate, setStartDate] = useState(initial?.start_date ?? todayStr());
  const [endDate, setEndDate] = useState(initial?.end_date ?? "");
  const [status, setStatus] = useState<ProjectStatus>(initial?.status ?? "planned");
  const [responsible, setResponsible] = useState(initial?.responsible ?? "");
  const [tentative, setTentative] = useState<boolean>(!!initial?.tentative);
  // What a new project starts from: nothing, the standard stages, or a project id.
  const [basis, setBasis] = useState(BLANK);
  const [keepAssignees, setKeepAssignees] = useState(false);
  const [endTouched, setEndTouched] = useState(false);
  const source = projects.find((p) => String(p.id) === basis) ?? null;
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // A copy lasts as long as its source until the end date is set by hand.
  function suggestEnd(from: Project | null, start: string) {
    if (from && start && !endTouched)
      setEndDate(shiftDate(start, daysBetween(from.start_date, from.end_date)));
  }

  function create(payload: { start_date: string; end_date: string }) {
    const [path, body] = source
      ? [`/api/projects/${source.id}/copy`, { keep_assignees: keepAssignees }]
      : basis === STANDARD
        ? [
            "/api/contracts/create",
            standardPlan(payload.start_date, payload.end_date, lang),
          ]
        : ["/api/projects", {}];
    return fetch(path as string, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, ...(body as object) }),
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !startDate || !endDate) {
      setError(t("errRequired"));
      return;
    }
    if (endDate < startDate) {
      setError(t("errDates"));
      return;
    }
    setSaving(true);
    const payload = {
      name,
      start_date: startDate,
      end_date: endDate,
      status,
      responsible,
      tentative,
    };
    const res = initial
      ? await track(() =>
          fetch(`/api/projects/${initial.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        )
      : await create(payload);
    setSaving(false);
    if (!res.ok) {
      setError(t("errSave"));
      return;
    }
    onSaved(initial ? undefined : (await res.json()).id);
  }

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="card max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto p-4 shadow-xl sm:p-6"
      >
        <h2 className="text-lg font-semibold">
          {initial ? t("formTitleEdit") : t("formTitleNew")}
        </h2>

        {onUploadContract && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 rounded-lg border border-dashed border-edge px-3 py-2.5 text-sm">
            <span className="text-ink-3">{t("contractPrompt")}</span>
            <button
              type="button"
              className="btn py-1"
              onClick={onUploadContract}
            >
              {t("uploadContract")}
            </button>
          </div>
        )}

        {!initial && (
          <div className="mt-4 text-sm">
            <label className="block">
              <span className="text-ink-2">{t("startFrom")}</span>
              <select
                className="mt-1 w-full"
                value={basis}
                onChange={(e) => {
                  setBasis(e.target.value);
                  suggestEnd(
                    projects.find((p) => String(p.id) === e.target.value) ?? null,
                    startDate
                  );
                }}
              >
                <option value={BLANK}>{t("startBlank")}</option>
                <option value={STANDARD}>{t("startStandard")}</option>
                <optgroup label={t("startCopyOf")}>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            {basis === STANDARD && (
              <p className="mt-1 text-xs text-ink-2">
                {t("startStandardHint", { n: String(STANDARD_STAGES.length) })}{" "}
                {STANDARD_STAGES.map((s) => s[lang]).join(", ")}.
              </p>
            )}
            {source && (
              <>
                <p className="mt-1 text-xs text-ink-2">
                  {t("startCopyHint", {
                    tasks: String(source.tasks.length),
                    deliverables: String(source.milestones.length),
                  })}
                </p>
                <label className="mt-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={keepAssignees}
                    onChange={(e) => setKeepAssignees(e.target.checked)}
                  />
                  {t("keepAssignees")}
                </label>
              </>
            )}
          </div>
        )}

        <label className="mt-4 block text-sm">
          <span className="text-ink-2">{t("fieldName")}</span>
          <input
            className="mt-1 w-full"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </label>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-ink-2">{t("fieldStart")}</span>
            <input
              type="date"
              className="mt-1 w-full"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                suggestEnd(source, e.target.value);
              }}
            />
          </label>
          <label className="block text-sm">
            <span className="text-ink-2">{t("fieldEnd")}</span>
            <input
              type="date"
              className="mt-1 w-full"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setEndTouched(true);
              }}
            />
          </label>
        </div>

        <label className="mt-3 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={tentative}
            onChange={(e) => setTentative(e.target.checked)}
          />
          <span>
            <span className="text-ink">{t("fieldTentative")}</span>
            <span className="mt-0.5 block text-xs text-ink-2">
              {t("fieldTentativeHint")}
            </span>
          </span>
        </label>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-ink-2">{t("fieldStatus")}</span>
            <select
              className="mt-1 w-full"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
            >
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`status_${s}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-ink-2">{t("fieldResponsible")}</span>
            <input
              className="mt-1 w-full"
              value={responsible}
              onChange={(e) => setResponsible(e.target.value)}
              list="people-list"
            />
          </label>
        </div>

        <datalist id="people-list">
          {people.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>

        {error && (
          <p className="mt-3 text-sm text-[var(--status-critical)]">{error}</p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            {t("cancel")}
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? t("saving") : initial ? t("saveChanges") : t("createProject")}
          </button>
        </div>
      </form>
    </div>
  );
}
