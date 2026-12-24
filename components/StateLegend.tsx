"use client";

import { useLang, type StrKey } from "@/lib/i18n";
import { stateVar, type WorkState } from "@/lib/workState";

const STATES: [WorkState, StrKey][] = [
  ["todo", "tstatus_todo"],
  ["progress", "tstatus_in-progress"],
  ["done", "tstatus_done"],
  ["overdue", "overdueWord"],
];

/** What the four colours mean, for the whole dashboard. */
export default function StateLegend() {
  const { t } = useLang();
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
      {STATES.map(([state, label]) => (
        <span key={state} className="flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-sm"
            style={{ background: stateVar(state) }}
            aria-hidden
          />
          {t(label)}
        </span>
      ))}
    </div>
  );
}
