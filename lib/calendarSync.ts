import { randomBytes } from "node:crypto";
import { splitAssignees } from "./assignees";
import { shiftDate } from "./dates";
import { query, queryOne } from "./db";
import {
  calendarAccessToken,
  CalendarAccessLost,
  revokeToken,
} from "./googleAuth";
import { taskOf } from "./linked";
import { linkTo } from "./linkState";
import { dashboardUrl } from "./notifications";
import { loadPeople, personFinder, type Person } from "./people";
import { getAllProjects } from "./queries";
import { isPm, pmEmails, seal, unseal } from "./session";
import type { Project } from "./types";

// Deadlines in the project managers' own Google calendars, and nobody else's. One
// manager's account holds a calendar the site made, and each open task there is an
// all-day event that its managers are invited to, which is what puts it in their
// calendars. It goes one way.
//
// As with the emails, what is owed is worked out by comparing the current state with
// what was last sent (`calendar_events`), never from individual edits, so bulk edits,
// undo, imports and retries all follow one rule.

const API = "https://www.googleapis.com/calendar/v3";
const CALENDAR_NAME = "STS პროექტების ვადები";
const LEASE_SECONDS = 120;

interface Connection {
  email: string;
  token: string;
  calendar_id: string | null;
  /** For all the managers, not only the connected one. */
  managers: boolean;
  synced_at: string | null;
  error: string | null;
}

type CalendarEvent = {
  summary: string;
  description: string;
  date: string;
  attendees: string[];
};

const connection = () =>
  queryOne<Connection>(
    "SELECT email, token, calendar_id, managers, synced_at, error FROM calendar_connection"
  );

/**
 * The events there should be, by item. A deliverable and its linked task are one
 * commitment, so they are one event, for the task's people and whoever is
 * responsible for the project. Projects on hold or with unconfirmed dates have none,
 * and nor does work with nobody in `invited` on it.
 */
export function wantedEvents(
  projects: Project[],
  people: Person[],
  invited: string[],
  site: string | null
) {
  const find = personFinder(people);
  const events = new Map<string, CalendarEvent>();
  const add = (
    item: string,
    project: Project,
    name: string,
    date: string,
    names: string[],
    deliverable: boolean,
    link: string
  ) => {
    const emails = new Set<string>();
    for (const who of names) {
      const email = find(who)?.email.toLowerCase();
      if (email && invited.includes(email)) emails.add(email);
    }
    const attendees = [...emails].sort();
    if (attendees.length === 0) return;
    events.set(item, {
      summary: `${deliverable ? "◆ " : ""}${name} · ${project.name}`,
      description: site ? `პორტალში ნახვა / Open in the portal: ${site}${link}` : "",
      date,
      attendees,
    });
  };
  for (const p of projects) {
    if (p.status === "done" || p.status === "on-hold" || p.tentative) continue;
    const responsible = splitAssignees(p.responsible);
    const linked = new Set(p.milestones.map((m) => m.task_id));
    for (const task of p.tasks) {
      if (task.status === "done" || !task.end_date) continue;
      const deliverable = linked.has(task.id);
      add(
        `t${task.id}`,
        p,
        task.name,
        task.end_date,
        [...splitAssignees(task.assignee), ...(deliverable ? responsible : [])],
        deliverable,
        linkTo({ task: task.id })
      );
    }
    for (const m of p.milestones) {
      if (m.done || taskOf(p, m)) continue;
      add(`m${m.id}`, p, m.name, m.due_date, responsible, true, linkTo({ project: p.id }));
    }
  }
  return events;
}

class GoogleError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string
  ) {
    super(`Google Calendar: ${status} ${reason}`);
  }
  /** Not about one event, so there is no use trying the others now. */
  get general() {
    return this.status === 401 || this.status === 403 || this.status === 429;
  }
}

function client(accessToken: string) {
  return async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.ok) return res.status === 204 ? null : res.json();
    const data = await res.json().catch(() => null);
    throw new GoogleError(
      res.status,
      data?.error?.errors?.[0]?.reason ?? res.statusText
    );
  };
}
type Client = ReturnType<typeof client>;

const failed = (error: unknown, ...statuses: number[]) =>
  error instanceof GoogleError && statuses.includes(error.status);

async function openClient(con: Connection): Promise<Client> {
  const refresh = unseal(con.token);
  if (!refresh) throw new CalendarAccessLost();
  return client(await calendarAccessToken(refresh));
}

// No emails: the event simply appears, and the portal has its own mails.
const QUIET = "sendUpdates=none";
const eventsPath = (calendarId: string) =>
  `/calendars/${encodeURIComponent(calendarId)}/events`;

const eventBody = (e: CalendarEvent) => ({
  summary: e.summary,
  description: e.description,
  start: { date: e.date },
  end: { date: shiftDate(e.date, 1) }, // the day after, as Google counts
  attendees: e.attendees.map((email) => ({ email })),
  transparency: "transparent", // doesn't mark anyone as busy
  guestsCanInviteOthers: false,
  guestsCanModify: false,
});

async function makeCalendar(google: Client): Promise<string> {
  const { id } = await google("POST", "/calendars", {
    summary: CALENDAR_NAME,
    timeZone: "Asia/Tbilisi",
  });
  // Every event belongs to this calendar, so the old ones went with the old calendar.
  await query("DELETE FROM calendar_events");
  await query("UPDATE calendar_connection SET calendar_id = $1", [id]);
  return id;
}

async function putEvent(
  google: Client,
  calendarId: string,
  item: string,
  event: CalendarEvent,
  content: string,
  known: boolean
) {
  // The id is ours and stored first, so a retry can't make a second event.
  const [{ event_id: id }] = await query<{ event_id: string }>(
    `INSERT INTO calendar_events (item, event_id) VALUES ($1, $2)
     ON CONFLICT (item) DO UPDATE SET item = EXCLUDED.item RETURNING event_id`,
    [item, randomBytes(16).toString("hex")]
  );
  const path = eventsPath(calendarId);
  const update = () => google("PUT", `${path}/${id}?${QUIET}`, eventBody(event));
  const create = () => google("POST", `${path}?${QUIET}`, { id, ...eventBody(event) });
  try {
    await (known ? update() : create());
  } catch (error) {
    // Removed by hand in Google, or made by a run that was cut short.
    if (known && failed(error, 404, 410)) await create();
    else if (!known && failed(error, 409)) await update();
    else throw error;
  }
  await query("UPDATE calendar_events SET content = $2 WHERE item = $1", [item, content]);
}

async function dropEvent(google: Client, calendarId: string, item: string, id: string) {
  try {
    await google("DELETE", `${eventsPath(calendarId)}/${id}?${QUIET}`);
  } catch (error) {
    if (!failed(error, 404, 410)) throw error; // already gone
  }
  await query("DELETE FROM calendar_events WHERE item = $1", [item]);
}

async function reconcile(con: Connection) {
  const google = await openClient(con);
  let calendarId = con.calendar_id;
  if (calendarId) {
    try {
      await google("GET", `/calendars/${encodeURIComponent(calendarId)}`);
    } catch (error) {
      if (!failed(error, 404, 410)) throw error;
      calendarId = null; // deleted by hand in Google
    }
  }
  calendarId ??= await makeCalendar(google);

  const [projects, people, rows] = await Promise.all([
    getAllProjects(),
    loadPeople(),
    query<{ item: string; event_id: string; content: string }>(
      "SELECT item, event_id, content FROM calendar_events"
    ),
  ]);
  const invited = con.managers ? pmEmails() : [con.email.toLowerCase()];
  const events = wantedEvents(projects, people, invited, dashboardUrl());
  const sent = new Map(rows.map((r) => [r.item, r.content]));

  let firstError: unknown = null;
  const attempt = async (job: () => Promise<void>) => {
    try {
      await job();
    } catch (error) {
      if (error instanceof GoogleError && error.general) throw error;
      firstError ??= error;
    }
  };
  for (const { item, event_id } of rows)
    if (!events.has(item))
      await attempt(() => dropEvent(google, calendarId, item, event_id));
  for (const [item, event] of events) {
    const content = JSON.stringify(event);
    if (sent.get(item) !== content)
      await attempt(() => putEvent(google, calendarId, item, event, content, !!sent.get(item)));
  }
  if (firstError) throw firstError;
}

const takeLease = () =>
  query(
    `UPDATE calendar_connection
        SET locked_until = now() + interval '${LEASE_SECONDS} seconds'
      WHERE locked_until <= now() RETURNING id`
  );

/**
 * Brings the calendars up to date. One run at a time: an edit made meanwhile marks
 * the data as changed, and the run under way goes round again. Does nothing until an
 * account is connected, and leaves a failure in `error` for the next run to retry.
 */
export async function syncCalendar(): Promise<void> {
  const [found] = await query("UPDATE calendar_connection SET dirty = true RETURNING id");
  if (!found) return;
  if ((await takeLease()).length === 0) return;
  let error: string | null = null;
  try {
    for (;;) {
      await query(
        `UPDATE calendar_connection
            SET dirty = false, locked_until = now() + interval '${LEASE_SECONDS} seconds'`
      );
      const con = await connection();
      if (!con) return; // disconnected meanwhile
      await reconcile(con);
      const released = await query(
        `UPDATE calendar_connection
            SET locked_until = now(), synced_at = now(), error = NULL
          WHERE NOT dirty RETURNING id`
      );
      if (released.length > 0) return;
    }
  } catch (caught) {
    console.error("calendar sync failed", caught);
    error = caught instanceof CalendarAccessLost ? "access" : String(caught);
  }
  await query("UPDATE calendar_connection SET locked_until = now(), error = $1", [error]);
}

export interface CalendarStatus {
  connected: boolean;
  email?: string;
  managers?: boolean;
  synced_at?: string | null;
  error?: string | null;
  events?: number;
  /** The managers in the directory: who it is for once it is on for all of them. */
  names?: string[];
}

export async function calendarStatus(): Promise<CalendarStatus> {
  const con = await connection();
  if (!con) return { connected: false };
  const [people, [{ n }]] = await Promise.all([
    loadPeople(),
    query<{ n: number }>("SELECT count(*)::int AS n FROM calendar_events"),
  ]);
  return {
    connected: true,
    email: con.email,
    managers: con.managers,
    synced_at: con.synced_at,
    error: con.error,
    events: n,
    names: people.filter((p) => isPm(p.email)).map((p) => p.first_name),
  };
}

/**
 * Keeps a manager's permission. It begins with that manager's own calendar only.
 * Another account can't take over silently, since its calendar would double up
 * the managers' events: the first has to be disconnected.
 */
export async function connectCalendar(email: string, refresh: string) {
  const token = seal(refresh);
  if (!token) return false;
  const rows = await query(
    `INSERT INTO calendar_connection (email, token) VALUES ($1, $2)
     ON CONFLICT (id) DO UPDATE SET token = EXCLUDED.token, error = NULL
      WHERE lower(calendar_connection.email) = lower(EXCLUDED.email)
     RETURNING id`,
    [email, token]
  );
  return rows.length > 0;
}

export const setCalendarForManagers = (on: boolean) =>
  query("UPDATE calendar_connection SET managers = $1", [on]);

/**
 * Takes the events out of the managers' calendars, then the calendar and the permission.
 * If Google no longer lets the site in, only its own record can go; the return value
 * says whether the events went too. Null means a sync is running.
 */
export async function disconnectCalendar(): Promise<boolean | null> {
  if ((await takeLease()).length === 0) return (await connection()) ? null : true;
  const con = await connection();
  if (!con) return true;
  let clean = true;
  try {
    if (con.calendar_id) {
      const google = await openClient(con);
      const rows = await query<{ item: string; event_id: string }>(
        "SELECT item, event_id FROM calendar_events"
      );
      for (const { item, event_id } of rows)
        await dropEvent(google, con.calendar_id, item, event_id);
      await google("DELETE", `/calendars/${encodeURIComponent(con.calendar_id)}`).catch(
        (error) => {
          if (!failed(error, 404, 410)) throw error;
        }
      );
    }
    const refresh = unseal(con.token);
    if (refresh) await revokeToken(refresh);
  } catch (error) {
    if (!(error instanceof CalendarAccessLost)) {
      await query("UPDATE calendar_connection SET locked_until = now(), error = $1", [
        String(error),
      ]);
      throw error;
    }
    clean = false;
  }
  await query("DELETE FROM calendar_events");
  await query("DELETE FROM calendar_connection");
  return clean;
}
