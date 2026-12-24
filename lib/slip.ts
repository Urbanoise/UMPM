import { daysBetween } from "./dates";

// `planned_end` holds the end date a row was first given. The database sets it (a
// trigger in scripts/setup-db.mjs) and only "accept as plan" moves it, so the
// distance to the current date is how far the deadline has slipped.

/** Days the deadline moved: positive is later, 0 is on plan or not known. */
export function slipDays(
  planned: string | null | undefined,
  current: string | null
): number {
  return planned && current ? daysBetween(planned, current) : 0;
}
