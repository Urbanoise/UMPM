import type { StrKey } from "./i18n";
import {
  TASK_STATUSES,
  categoryIdOf,
  categoryStatus,
  type BuiltinTaskStatus,
  type TaskCategory,
  type TaskStatus,
} from "./types";

type T = (key: StrKey) => string;

/** Column and group order. Custom categories sit between the open work and done. */
export function statusOrder(categories: TaskCategory[]): TaskStatus[] {
  return [
    ...TASK_STATUSES.filter((s) => s !== "done"),
    ...categories.map((c) => categoryStatus(c.id)),
    "done",
  ];
}

/**
 * Whether work on a task has begun, which is what the Gantt's solid fill and the
 * overview's in-progress share mean. Being in a custom category counts.
 */
export function isStarted(status: TaskStatus) {
  return status !== "todo" && status !== "done";
}

/**
 * The server knows the custom names; the built-in ones are only translations,
 * so a clash with them is checked here, in the language on screen.
 */
export function isBuiltinStatusName(value: string, t: T) {
  return TASK_STATUSES.some(
    (s) => t(`tstatus_${s}`).toLowerCase() === value.toLowerCase()
  );
}

export function statusLabel(
  status: TaskStatus,
  categories: TaskCategory[],
  t: T
) {
  const id = categoryIdOf(status);
  if (id === null) return t(`tstatus_${status as BuiltinTaskStatus}`);
  return categories.find((c) => c.id === id)?.name ?? t("tstatus_todo");
}

/** A category is work in progress, so it has that colour. */
export function statusColor(status: TaskStatus) {
  return `var(--state-${isStarted(status) ? "progress" : status})`;
}
